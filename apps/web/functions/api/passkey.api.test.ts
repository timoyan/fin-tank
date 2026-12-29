/** @vitest-environment node */
import { isoBase64URL } from "@simplewebauthn/server/helpers";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  AUTH_PASSKEY_LOGIN_IP_MAX,
  authRateBucketKey,
} from "#fn/authRateLimit";
import { CHALLENGE_TTL_MS, type PasskeyEnv } from "#fn/passkeys";
import {
  bareRequest,
  callOnRequest,
  cookieFromSetCookie,
  disposeWorkersTestPlatform,
  jsonRequest,
  readJson,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../test/harness";
import { onRequestGet as me } from "./auth/me";
import { onRequestPost as passkeyLoginOptions } from "./auth/passkey/login/options";
import { onRequestPost as passkeyLoginVerify } from "./auth/passkey/login/verify";
import { onRequestPost as passkeyRegisterOptions } from "./auth/passkey/register/options";
import { onRequestPost as passkeyRegisterVerify } from "./auth/passkey/register/verify";
import { onRequestGet as passkeysList } from "./auth/passkeys";
import { onRequestDelete as passkeyDelete } from "./auth/passkeys/[id]";
import { onRequestPost as register } from "./auth/register";

type TestPasskeyEnv = WorkersTestEnv & PasskeyEnv;

type VirtualKey = {
  credentialId: string;
  credIdBytes: Uint8Array;
  keyPair: CryptoKeyPair;
  cosePublicKey: Uint8Array;
};

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function uint32BE(n: number): Uint8Array {
  const buf = new Uint8Array(4);
  new DataView(buf.buffer).setUint32(0, n, false);
  return buf;
}

function uint16BE(n: number): Uint8Array {
  const buf = new Uint8Array(2);
  new DataView(buf.buffer).setUint16(0, n, false);
  return buf;
}

function cborBstrHeader(len: number): Uint8Array {
  if (len < 24) return new Uint8Array([0x40 | len]);
  if (len < 256) return new Uint8Array([0x58, len]);
  return new Uint8Array([0x59, (len >> 8) & 0xff, len & 0xff]);
}

function encodeCoseEs256Key(x: Uint8Array, y: Uint8Array): Uint8Array {
  // CBOR map(5): {1: 2 (EC2), 3: -7 (ES256), -1: 1 (P-256), -2: x, -3: y}
  return concatBytes(
    new Uint8Array([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21]),
    cborBstrHeader(x.length),
    x,
    new Uint8Array([0x22]),
    cborBstrHeader(y.length),
    y,
  );
}

function encodeNoneAttestationObject(authData: Uint8Array): Uint8Array {
  const enc = new TextEncoder();
  const fmtKey = enc.encode("fmt");
  const fmtVal = enc.encode("none");
  const attStmtKey = enc.encode("attStmt");
  const authDataKey = enc.encode("authData");
  return concatBytes(
    new Uint8Array([0xa3]),
    new Uint8Array([0x60 | fmtKey.length]),
    fmtKey,
    new Uint8Array([0x60 | fmtVal.length]),
    fmtVal,
    new Uint8Array([0x60 | attStmtKey.length]),
    attStmtKey,
    new Uint8Array([0xa0]),
    new Uint8Array([0x60 | authDataKey.length]),
    authDataKey,
    cborBstrHeader(authData.length),
    authData,
  );
}

function p1363ToDer(sig: Uint8Array): Uint8Array {
  const encodeInt = (bytes: Uint8Array): Uint8Array => {
    let i = 0;
    while (i < bytes.length - 1 && bytes[i] === 0) i++;
    let slice = bytes.subarray(i);
    if (slice[0] >= 0x80) {
      slice = concatBytes(new Uint8Array([0x00]), slice);
    }
    return concatBytes(new Uint8Array([0x02, slice.length]), slice);
  };
  const r = encodeInt(sig.subarray(0, 32));
  const s = encodeInt(sig.subarray(32, 64));
  return concatBytes(new Uint8Array([0x30, r.length + s.length]), r, s);
}

function toB64U(bytes: Uint8Array): string {
  return isoBase64URL.fromBuffer(Uint8Array.from(bytes));
}

async function createVirtualKey(): Promise<VirtualKey> {
  const keyPair = (await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const jwk = (await crypto.subtle.exportKey(
    "jwk",
    keyPair.publicKey,
  )) as JsonWebKey;
  if (!jwk.x || !jwk.y) throw new Error("Missing EC JWK coordinates");
  const x = isoBase64URL.toBuffer(jwk.x);
  const y = isoBase64URL.toBuffer(jwk.y);
  const cosePublicKey = encodeCoseEs256Key(x, y);
  const credIdBytes = crypto.getRandomValues(new Uint8Array(16));
  const credentialId = toB64U(credIdBytes);
  return { credentialId, credIdBytes, keyPair, cosePublicKey };
}

async function buildRegistrationResponse(
  key: VirtualKey,
  opts: {
    challenge: string;
    origin: string;
    rpId: string;
    userVerified?: boolean;
    counter?: number;
    backedUp?: boolean;
  },
) {
  const uv = opts.userVerified ?? true;
  const backedUp = opts.backedUp ?? true;
  const flags =
    0x01 | // UP
    (uv ? 0x04 : 0) | // UV
    (backedUp ? 0x08 | 0x10 : 0) | // BE + BS
    0x40; // AT

  const rpIdHash = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(opts.rpId)),
  );
  const aaguid = new Uint8Array(16);
  const authData = concatBytes(
    rpIdHash,
    new Uint8Array([flags]),
    uint32BE(opts.counter ?? 0),
    aaguid,
    uint16BE(key.credIdBytes.length),
    key.credIdBytes,
    key.cosePublicKey,
  );
  const attestationObject = encodeNoneAttestationObject(authData);
  const clientDataJSON = new TextEncoder().encode(
    JSON.stringify({
      type: "webauthn.create",
      challenge: opts.challenge,
      origin: opts.origin,
      crossOrigin: false,
    }),
  );

  return {
    id: key.credentialId,
    rawId: key.credentialId,
    type: "public-key",
    clientExtensionResults: {},
    authenticatorAttachment: "platform",
    response: {
      clientDataJSON: toB64U(clientDataJSON),
      attestationObject: toB64U(attestationObject),
      transports: ["internal", "hybrid"],
    },
  };
}

async function buildAuthenticationResponse(
  key: VirtualKey,
  opts: {
    challenge: string;
    origin: string;
    rpId: string;
    userVerified?: boolean;
    counter?: number;
    backedUp?: boolean;
    userHandle?: string;
  },
) {
  const uv = opts.userVerified ?? true;
  const backedUp = opts.backedUp ?? true;
  const flags =
    0x01 | // UP
    (uv ? 0x04 : 0) | // UV
    (backedUp ? 0x08 | 0x10 : 0); // BE + BS

  const rpIdHash = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(opts.rpId)),
  );
  const authData = concatBytes(
    rpIdHash,
    new Uint8Array([flags]),
    uint32BE(opts.counter ?? 0),
  );
  const clientDataJSON = new TextEncoder().encode(
    JSON.stringify({
      type: "webauthn.get",
      challenge: opts.challenge,
      origin: opts.origin,
      crossOrigin: false,
    }),
  );
  const clientDataHash = new Uint8Array(
    await crypto.subtle.digest("SHA-256", clientDataJSON),
  );
  const signedPayload = concatBytes(authData, clientDataHash);
  const rawSig = new Uint8Array(
    await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      key.keyPair.privateKey,
      signedPayload as BufferSource,
    ),
  );
  const derSig = p1363ToDer(rawSig);

  return {
    id: key.credentialId,
    rawId: key.credentialId,
    type: "public-key",
    clientExtensionResults: {},
    authenticatorAttachment: "platform",
    response: {
      clientDataJSON: toB64U(clientDataJSON),
      authenticatorData: toB64U(authData),
      signature: toB64U(derSig),
      userHandle: opts.userHandle
        ? toB64U(new TextEncoder().encode(opts.userHandle))
        : undefined,
    },
  };
}

async function registerUser(
  env: TestPasskeyEnv,
  email: string,
  nickname = "Tester",
): Promise<{ userId: string; cookie: string }> {
  const res = await callOnRequest(
    register,
    jsonRequest("http://localhost/api/auth/register", "POST", {
      email,
      password: "password123",
      nickname,
    }),
    env,
  );
  expect(res.status).toBe(200);
  const body = await readJson<{ user: { id: string } }>(res);
  const cookie = cookieFromSetCookie(res.headers.get("Set-Cookie"));
  if (!cookie) throw new Error("Missing session cookie");
  return { userId: body.user.id, cookie };
}

async function registerPasskeyForUser(
  env: TestPasskeyEnv,
  cookie: string,
  key: VirtualKey,
  name = "MacBook Touch ID",
  counter = 0,
) {
  const optRes = await callOnRequest(
    passkeyRegisterOptions,
    jsonRequest(
      "http://localhost/api/auth/passkey/register/options",
      "POST",
      {},
      cookie,
    ),
    env,
  );
  expect(optRes.status).toBe(200);
  const optBody = await readJson<{
    challengeId: string;
    options: { challenge: string; rp: { id: string } };
  }>(optRes);

  const attestation = await buildRegistrationResponse(key, {
    challenge: optBody.options.challenge,
    origin: "http://localhost",
    rpId: optBody.options.rp.id,
    counter,
  });

  const verRes = await callOnRequest(
    passkeyRegisterVerify,
    jsonRequest(
      "http://localhost/api/auth/passkey/register/verify",
      "POST",
      {
        challengeId: optBody.challengeId,
        name,
        response: attestation,
      },
      cookie,
    ),
    env,
  );
  expect(verRes.status).toBe(200);
  return readJson<{
    passkey: {
      id: string;
      name: string;
      device_type: string;
      backed_up: boolean;
      created_at: number;
      last_used_at: number | null;
    };
  }>(verRes);
}

describe("Workers API Passkey / WebAuthn", () => {
  let env: TestPasskeyEnv;

  beforeAll(async () => {
    env = (await startWorkersTestPlatform()) as TestPasskeyEnv;
  }, 60_000);

  afterAll(async () => {
    await disposeWorkersTestPlatform();
  });

  beforeEach(async () => {
    await resetWorkersTestDb(env);
  });

  it("1. happy path: register -> list -> login -> /api/auth/me -> last_used_at updated -> delete -> login rejected", async () => {
    const { userId, cookie } = await registerUser(env, "passkey1@example.com");
    const key = await createVirtualKey();

    const { passkey } = await registerPasskeyForUser(
      env,
      cookie,
      key,
      "  MacBook   Touch ID  ",
    );
    expect(passkey.name).toBe("MacBook Touch ID");
    expect(passkey.last_used_at).toBeNull();
    expect(passkey.backed_up).toBe(true);

    // List Passkeys (never exposes public_key or counter)
    const listRes = await callOnRequest(
      passkeysList,
      bareRequest("http://localhost/api/auth/passkeys", "GET", cookie),
      env,
    );
    expect(listRes.status).toBe(200);
    const listBody = await readJson<{
      passkeys: Array<Record<string, unknown>>;
    }>(listRes);
    expect(listBody.passkeys).toHaveLength(1);
    expect(listBody.passkeys[0]?.public_key).toBeUndefined();
    expect(listBody.passkeys[0]?.counter).toBeUndefined();

    // Login options (unauthenticated)
    const loginOptRes = await callOnRequest(
      passkeyLoginOptions,
      jsonRequest(
        "http://localhost/api/auth/passkey/login/options",
        "POST",
        {},
      ),
      env,
    );
    expect(loginOptRes.status).toBe(200);
    const loginOptBody = await readJson<{
      challengeId: string;
      options: {
        challenge: string;
        rpId: string;
        allowCredentials?: unknown[];
      };
    }>(loginOptRes);
    expect(loginOptBody.options.allowCredentials).toEqual([]);

    const assertion = await buildAuthenticationResponse(key, {
      challenge: loginOptBody.options.challenge,
      origin: "http://localhost",
      rpId: loginOptBody.options.rpId,
      userHandle: userId,
    });

    const loginVerRes = await callOnRequest(
      passkeyLoginVerify,
      jsonRequest("http://localhost/api/auth/passkey/login/verify", "POST", {
        challengeId: loginOptBody.challengeId,
        response: assertion,
      }),
      env,
    );
    expect(loginVerRes.status).toBe(200);
    const loginVerBody = await readJson<{
      user: { id: string; email: string; nickname: string };
    }>(loginVerRes);
    expect(loginVerBody.user.id).toBe(userId);
    const loginCookie = cookieFromSetCookie(
      loginVerRes.headers.get("Set-Cookie"),
    );
    expect(loginCookie).toMatch(/^fin_tank_session=/);

    // Session cookie works on /api/auth/me
    const meRes = await callOnRequest(
      me,
      bareRequest("http://localhost/api/auth/me", "GET", loginCookie),
      env,
    );
    expect(meRes.status).toBe(200);

    // last_used_at is updated
    const listRes2 = await callOnRequest(
      passkeysList,
      bareRequest("http://localhost/api/auth/passkeys", "GET", loginCookie),
      env,
    );
    const listBody2 = await readJson<{
      passkeys: Array<{ last_used_at: number | null }>;
    }>(listRes2);
    expect(typeof listBody2.passkeys[0]?.last_used_at).toBe("number");

    // Delete Passkey
    const delRes = await callOnRequest(
      passkeyDelete,
      bareRequest(
        `http://localhost/api/auth/passkeys/${passkey.id}`,
        "DELETE",
        loginCookie,
      ),
      env,
      { id: passkey.id },
    );
    expect(delRes.status).toBe(200);

    // Deleted Passkey can no longer log in
    const loginOptRes2 = await callOnRequest(
      passkeyLoginOptions,
      jsonRequest(
        "http://localhost/api/auth/passkey/login/options",
        "POST",
        {},
      ),
      env,
    );
    const loginOptBody2 = await readJson<{
      challengeId: string;
      options: { challenge: string; rpId: string };
    }>(loginOptRes2);
    const assertion2 = await buildAuthenticationResponse(key, {
      challenge: loginOptBody2.options.challenge,
      origin: "http://localhost",
      rpId: loginOptBody2.options.rpId,
    });
    const loginVerRes2 = await callOnRequest(
      passkeyLoginVerify,
      jsonRequest("http://localhost/api/auth/passkey/login/verify", "POST", {
        challengeId: loginOptBody2.challengeId,
        response: assertion2,
      }),
      env,
    );
    expect(loginVerRes2.status).toBe(401);
  });

  it("2. RP/origin whitelist: unconfigured non-localhost returns 503; wrong origin or RP ID rejected", async () => {
    const { cookie } = await registerUser(env, "rp@example.com");
    const key = await createVirtualKey();

    // Unconfigured non-localhost host -> 503
    const prodOptRes = await callOnRequest(
      passkeyLoginOptions,
      jsonRequest(
        "https://fin-tank.pages.dev/api/auth/passkey/login/options",
        "POST",
        {},
      ),
      env,
    );
    expect(prodOptRes.status).toBe(503);

    const ipOptRes = await callOnRequest(
      passkeyLoginOptions,
      jsonRequest(
        "http://127.0.0.1:8788/api/auth/passkey/login/options",
        "POST",
        {},
      ),
      env,
    );
    expect(ipOptRes.status).toBe(503);

    const prodRegRes = await callOnRequest(
      passkeyRegisterOptions,
      jsonRequest(
        "https://fin-tank.pages.dev/api/auth/passkey/register/options",
        "POST",
        {},
        cookie,
      ),
      env,
    );
    expect(prodRegRes.status).toBe(503);

    // Wrong origin on register verify -> 400
    const optRes = await callOnRequest(
      passkeyRegisterOptions,
      jsonRequest(
        "http://localhost/api/auth/passkey/register/options",
        "POST",
        {},
        cookie,
      ),
      env,
    );
    const optBody = await readJson<{
      challengeId: string;
      options: { challenge: string; rp: { id: string } };
    }>(optRes);
    const badOriginAttestation = await buildRegistrationResponse(key, {
      challenge: optBody.options.challenge,
      origin: "https://evil.example.com",
      rpId: optBody.options.rp.id,
    });
    const badOriginRes = await callOnRequest(
      passkeyRegisterVerify,
      jsonRequest(
        "http://localhost/api/auth/passkey/register/verify",
        "POST",
        { challengeId: optBody.challengeId, response: badOriginAttestation },
        cookie,
      ),
      env,
    );
    expect(badOriginRes.status).toBe(400);

    // Wrong RP ID on login verify -> 401
    await registerPasskeyForUser(env, cookie, key);
    const loginOptRes = await callOnRequest(
      passkeyLoginOptions,
      jsonRequest(
        "http://localhost/api/auth/passkey/login/options",
        "POST",
        {},
      ),
      env,
    );
    const loginOptBody = await readJson<{
      challengeId: string;
      options: { challenge: string };
    }>(loginOptRes);
    const badRpAssertion = await buildAuthenticationResponse(key, {
      challenge: loginOptBody.options.challenge,
      origin: "http://localhost",
      rpId: "evil.example.com",
    });
    const badRpRes = await callOnRequest(
      passkeyLoginVerify,
      jsonRequest("http://localhost/api/auth/passkey/login/verify", "POST", {
        challengeId: loginOptBody.challengeId,
        response: badRpAssertion,
      }),
      env,
    );
    expect(badRpRes.status).toBe(401);
  });

  it("3. challenge lifecycle: expired, replayed, cross-kind, and cross-user challenges rejected", async () => {
    const userA = await registerUser(env, "usera@example.com");
    const userB = await registerUser(env, "userb@example.com");
    const key = await createVirtualKey();

    // Cross-user register challenge rejected
    const regOptA = await callOnRequest(
      passkeyRegisterOptions,
      jsonRequest(
        "http://localhost/api/auth/passkey/register/options",
        "POST",
        {},
        userA.cookie,
      ),
      env,
    );
    const regBodyA = await readJson<{
      challengeId: string;
      options: { challenge: string; rp: { id: string } };
    }>(regOptA);
    const attA = await buildRegistrationResponse(key, {
      challenge: regBodyA.options.challenge,
      origin: "http://localhost",
      rpId: regBodyA.options.rp.id,
    });
    const crossUserRes = await callOnRequest(
      passkeyRegisterVerify,
      jsonRequest(
        "http://localhost/api/auth/passkey/register/verify",
        "POST",
        { challengeId: regBodyA.challengeId, response: attA },
        userB.cookie,
      ),
      env,
    );
    expect(crossUserRes.status).toBe(400);

    // Cross-kind: register challenge submitted to login verify -> 401
    const crossKindRes = await callOnRequest(
      passkeyLoginVerify,
      jsonRequest("http://localhost/api/auth/passkey/login/verify", "POST", {
        challengeId: regBodyA.challengeId,
        response: attA,
      }),
      env,
    );
    expect(crossKindRes.status).toBe(401);

    // Register legitimately, then test replay & expiration on login
    await registerPasskeyForUser(env, userA.cookie, key);

    const loginOpt1 = await callOnRequest(
      passkeyLoginOptions,
      jsonRequest(
        "http://localhost/api/auth/passkey/login/options",
        "POST",
        {},
      ),
      env,
    );
    const loginBody1 = await readJson<{
      challengeId: string;
      options: { challenge: string; rpId: string };
    }>(loginOpt1);
    const assertion1 = await buildAuthenticationResponse(key, {
      challenge: loginBody1.options.challenge,
      origin: "http://localhost",
      rpId: loginBody1.options.rpId,
    });

    const firstVerify = await callOnRequest(
      passkeyLoginVerify,
      jsonRequest("http://localhost/api/auth/passkey/login/verify", "POST", {
        challengeId: loginBody1.challengeId,
        response: assertion1,
      }),
      env,
    );
    expect(firstVerify.status).toBe(200);

    // Replay same challengeId -> 401
    const replayVerify = await callOnRequest(
      passkeyLoginVerify,
      jsonRequest("http://localhost/api/auth/passkey/login/verify", "POST", {
        challengeId: loginBody1.challengeId,
        response: assertion1,
      }),
      env,
    );
    expect(replayVerify.status).toBe(401);

    // Expired challenge -> 401
    const loginOpt2 = await callOnRequest(
      passkeyLoginOptions,
      jsonRequest(
        "http://localhost/api/auth/passkey/login/options",
        "POST",
        {},
      ),
      env,
    );
    const loginBody2 = await readJson<{
      challengeId: string;
      options: { challenge: string; rpId: string };
    }>(loginOpt2);
    await env.DB.prepare(
      "UPDATE webauthn_challenges SET expires_at = ? WHERE id = ?",
    )
      .bind(Date.now() - CHALLENGE_TTL_MS, loginBody2.challengeId)
      .run();
    const assertion2 = await buildAuthenticationResponse(key, {
      challenge: loginBody2.options.challenge,
      origin: "http://localhost",
      rpId: loginBody2.options.rpId,
    });
    const expiredVerify = await callOnRequest(
      passkeyLoginVerify,
      jsonRequest("http://localhost/api/auth/passkey/login/verify", "POST", {
        challengeId: loginBody2.challengeId,
        response: assertion2,
      }),
      env,
    );
    expect(expiredVerify.status).toBe(401);
  });

  it("4. userVerified = false rejected on both register and login", async () => {
    const { cookie } = await registerUser(env, "uv@example.com");
    const key = await createVirtualKey();

    // Register with UV = false -> 400
    const regOpt = await callOnRequest(
      passkeyRegisterOptions,
      jsonRequest(
        "http://localhost/api/auth/passkey/register/options",
        "POST",
        {},
        cookie,
      ),
      env,
    );
    const regBody = await readJson<{
      challengeId: string;
      options: { challenge: string; rp: { id: string } };
    }>(regOpt);
    const noUvAttestation = await buildRegistrationResponse(key, {
      challenge: regBody.options.challenge,
      origin: "http://localhost",
      rpId: regBody.options.rp.id,
      userVerified: false,
    });
    const regVerifyRes = await callOnRequest(
      passkeyRegisterVerify,
      jsonRequest(
        "http://localhost/api/auth/passkey/register/verify",
        "POST",
        { challengeId: regBody.challengeId, response: noUvAttestation },
        cookie,
      ),
      env,
    );
    expect(regVerifyRes.status).toBe(400);

    // Register with UV = true, then login with UV = false -> 401
    await registerPasskeyForUser(env, cookie, key);
    const loginOpt = await callOnRequest(
      passkeyLoginOptions,
      jsonRequest(
        "http://localhost/api/auth/passkey/login/options",
        "POST",
        {},
      ),
      env,
    );
    const loginBody = await readJson<{
      challengeId: string;
      options: { challenge: string; rpId: string };
    }>(loginOpt);
    const noUvAssertion = await buildAuthenticationResponse(key, {
      challenge: loginBody.options.challenge,
      origin: "http://localhost",
      rpId: loginBody.options.rpId,
      userVerified: false,
    });
    const loginVerifyRes = await callOnRequest(
      passkeyLoginVerify,
      jsonRequest("http://localhost/api/auth/passkey/login/verify", "POST", {
        challengeId: loginBody.challengeId,
        response: noUvAssertion,
      }),
      env,
    );
    expect(loginVerifyRes.status).toBe(401);
  });

  it("5. unverified email account (email_verified = 0) rejected with generic 401", async () => {
    const { userId, cookie } = await registerUser(
      env,
      "unverified@example.com",
    );
    const key = await createVirtualKey();
    await registerPasskeyForUser(env, cookie, key);

    await env.DB.prepare("UPDATE users SET email_verified = 0 WHERE id = ?")
      .bind(userId)
      .run();

    const loginOpt = await callOnRequest(
      passkeyLoginOptions,
      jsonRequest(
        "http://localhost/api/auth/passkey/login/options",
        "POST",
        {},
      ),
      env,
    );
    const loginBody = await readJson<{
      challengeId: string;
      options: { challenge: string; rpId: string };
    }>(loginOpt);
    const assertion = await buildAuthenticationResponse(key, {
      challenge: loginBody.options.challenge,
      origin: "http://localhost",
      rpId: loginBody.options.rpId,
    });
    const res = await callOnRequest(
      passkeyLoginVerify,
      jsonRequest("http://localhost/api/auth/passkey/login/verify", "POST", {
        challengeId: loginBody.challengeId,
        response: assertion,
      }),
      env,
    );
    expect(res.status).toBe(401);
    const body = await readJson<{ error: string }>(res);
    expect(body.error).toBe("Passkey authentication failed");
  });

  it("6. counter handling: 0->0 accepted; 1->2 accepted & updated; 5->5 and 5->3 rejected", async () => {
    const { cookie } = await registerUser(env, "counter@example.com");
    const syncedKey = await createVirtualKey();
    await registerPasskeyForUser(env, cookie, syncedKey, "Synced", 0);

    // 0 -> 0 accepted
    const opt0 = await callOnRequest(
      passkeyLoginOptions,
      jsonRequest(
        "http://localhost/api/auth/passkey/login/options",
        "POST",
        {},
      ),
      env,
    );
    const body0 = await readJson<{
      challengeId: string;
      options: { challenge: string; rpId: string };
    }>(opt0);
    const ver0 = await callOnRequest(
      passkeyLoginVerify,
      jsonRequest("http://localhost/api/auth/passkey/login/verify", "POST", {
        challengeId: body0.challengeId,
        response: await buildAuthenticationResponse(syncedKey, {
          challenge: body0.options.challenge,
          origin: "http://localhost",
          rpId: body0.options.rpId,
          counter: 0,
        }),
      }),
      env,
    );
    expect(ver0.status).toBe(200);

    // Hardware key: 1 -> 2 accepted
    const hwKey = await createVirtualKey();
    const { passkey: hwPasskey } = await registerPasskeyForUser(
      env,
      cookie,
      hwKey,
      "YubiKey",
      1,
    );
    const opt1 = await callOnRequest(
      passkeyLoginOptions,
      jsonRequest(
        "http://localhost/api/auth/passkey/login/options",
        "POST",
        {},
      ),
      env,
    );
    const body1 = await readJson<{
      challengeId: string;
      options: { challenge: string; rpId: string };
    }>(opt1);
    const ver1 = await callOnRequest(
      passkeyLoginVerify,
      jsonRequest("http://localhost/api/auth/passkey/login/verify", "POST", {
        challengeId: body1.challengeId,
        response: await buildAuthenticationResponse(hwKey, {
          challenge: body1.options.challenge,
          origin: "http://localhost",
          rpId: body1.options.rpId,
          counter: 2,
        }),
      }),
      env,
    );
    expect(ver1.status).toBe(200);

    // Set stored counter to 5, test 5 -> 5 and 5 -> 3 rejected
    await env.DB.prepare("UPDATE user_passkeys SET counter = 5 WHERE id = ?")
      .bind(hwPasskey.id)
      .run();

    for (const badCounter of [5, 3]) {
      const optBad = await callOnRequest(
        passkeyLoginOptions,
        jsonRequest(
          "http://localhost/api/auth/passkey/login/options",
          "POST",
          {},
        ),
        env,
      );
      const bodyBad = await readJson<{
        challengeId: string;
        options: { challenge: string; rpId: string };
      }>(optBad);
      const verBad = await callOnRequest(
        passkeyLoginVerify,
        jsonRequest("http://localhost/api/auth/passkey/login/verify", "POST", {
          challengeId: bodyBad.challengeId,
          response: await buildAuthenticationResponse(hwKey, {
            challenge: bodyBad.options.challenge,
            origin: "http://localhost",
            rpId: bodyBad.options.rpId,
            counter: badCounter,
          }),
        }),
        env,
      );
      expect(verBad.status).toBe(401);
    }
  });

  it("7. IP rate limit 429, cross-user DELETE 404 (IDOR), and duplicate credential_id 409", async () => {
    const userA = await registerUser(env, "owner@example.com");
    const userB = await registerUser(env, "attacker@example.com");
    const key = await createVirtualKey();

    const { passkey } = await registerPasskeyForUser(env, userA.cookie, key);

    // Cross-user DELETE returns 404 and preserves owner's Passkey
    const idorRes = await callOnRequest(
      passkeyDelete,
      bareRequest(
        `http://localhost/api/auth/passkeys/${passkey.id}`,
        "DELETE",
        userB.cookie,
      ),
      env,
      { id: passkey.id },
    );
    expect(idorRes.status).toBe(404);

    const ownerList = await callOnRequest(
      passkeysList,
      bareRequest("http://localhost/api/auth/passkeys", "GET", userA.cookie),
      env,
    );
    const ownerBody = await readJson<{ passkeys: unknown[] }>(ownerList);
    expect(ownerBody.passkeys).toHaveLength(1);

    // Duplicate credential_id returns 409
    const dupOpt = await callOnRequest(
      passkeyRegisterOptions,
      jsonRequest(
        "http://localhost/api/auth/passkey/register/options",
        "POST",
        {},
        userB.cookie,
      ),
      env,
    );
    const dupOptBody = await readJson<{
      challengeId: string;
      options: { challenge: string; rp: { id: string } };
    }>(dupOpt);
    const dupAtt = await buildRegistrationResponse(key, {
      challenge: dupOptBody.options.challenge,
      origin: "http://localhost",
      rpId: dupOptBody.options.rp.id,
    });
    const dupRes = await callOnRequest(
      passkeyRegisterVerify,
      jsonRequest(
        "http://localhost/api/auth/passkey/register/verify",
        "POST",
        { challengeId: dupOptBody.challengeId, response: dupAtt },
        userB.cookie,
      ),
      env,
    );
    expect(dupRes.status).toBe(409);

    // IP rate limit triggers 429
    const bucketKey = await authRateBucketKey("passkey_login", "ip", "unknown");
    await env.DB.prepare(
      `INSERT INTO auth_rate_buckets (bucket_key, window_start, hit_count)
       VALUES (?, ?, ?)
       ON CONFLICT(bucket_key) DO UPDATE SET
         window_start = excluded.window_start,
         hit_count = excluded.hit_count`,
    )
      .bind(bucketKey, Date.now(), AUTH_PASSKEY_LOGIN_IP_MAX)
      .run();

    const rateOptRes = await callOnRequest(
      passkeyLoginOptions,
      jsonRequest(
        "http://localhost/api/auth/passkey/login/options",
        "POST",
        {},
      ),
      env,
    );
    expect(rateOptRes.status).toBe(429);

    const rateVerRes = await callOnRequest(
      passkeyLoginVerify,
      jsonRequest("http://localhost/api/auth/passkey/login/verify", "POST", {
        challengeId: "wac_000",
        response: { id: "abc" },
      }),
      env,
    );
    expect(rateVerRes.status).toBe(429);
  });
});
