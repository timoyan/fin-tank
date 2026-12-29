/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import {
  AuthLoginBodySchema as BeAuthLogin,
  AuthRegisterBodySchema as BeAuthRegister,
} from "#fn/schemas/auth";
import { MoneySplitsArraySchema as BeSplits } from "#fn/schemas/ledgerSplits";
import { safeParseSchema as beParse } from "#fn/schemas/parse";
import {
  SyncChangeRowBaseSchema as BeSyncRow,
  filterValidChangeRows as beFilter,
} from "#fn/schemas/syncChangeRow";
import * as authFixtures from "@/shared/validation/fixtures/auth";
import * as splitFixtures from "@/shared/validation/fixtures/ledgerSplits";
import * as syncFixtures from "@/shared/validation/fixtures/syncChangeRow";
import {
  AuthLoginBodySchema as FeAuthLogin,
  AuthRegisterBodySchema as FeAuthRegister,
} from "@/shared/validation/schemas/auth";
import { MoneySplitsArraySchema as FeSplits } from "@/shared/validation/schemas/ledgerSplits";
import { safeParseSchema as feParse } from "@/shared/validation/schemas/parse";
import {
  SyncChangeRowBaseSchema as FeSyncRow,
  filterValidChangeRows as feFilter,
} from "@/shared/validation/schemas/syncChangeRow";

function sameOk(be: { ok: boolean }, fe: { ok: boolean }): void {
  expect(fe.ok).toBe(be.ok);
}

describe("schema parity (functions ↔ src)", () => {
  it("auth login/register fixtures agree", () => {
    sameOk(
      beParse(BeAuthLogin, authFixtures.authLoginValid),
      feParse(FeAuthLogin, authFixtures.authLoginValid),
    );
    sameOk(
      beParse(BeAuthLogin, authFixtures.authLoginMissingPassword),
      feParse(FeAuthLogin, authFixtures.authLoginMissingPassword),
    );
    sameOk(
      beParse(BeAuthRegister, authFixtures.authRegisterValid),
      feParse(FeAuthRegister, authFixtures.authRegisterValid),
    );
    sameOk(
      beParse(BeAuthRegister, authFixtures.authRegisterMissingEmail),
      feParse(FeAuthRegister, authFixtures.authRegisterMissingEmail),
    );
  });

  it("money splits fixtures agree", () => {
    sameOk(
      beParse(BeSplits, splitFixtures.moneySplitsValid),
      feParse(FeSplits, splitFixtures.moneySplitsValid),
    );
    sameOk(
      beParse(BeSplits, splitFixtures.moneySplitsMissingUserId),
      feParse(FeSplits, splitFixtures.moneySplitsMissingUserId),
    );
    sameOk(
      beParse(BeSplits, splitFixtures.moneySplitsWrongAmountType),
      feParse(FeSplits, splitFixtures.moneySplitsWrongAmountType),
    );
  });

  it("sync row + filter fixtures agree", () => {
    sameOk(
      beParse(BeSyncRow, syncFixtures.syncRowValid),
      feParse(FeSyncRow, syncFixtures.syncRowValid),
    );
    sameOk(
      beParse(BeSyncRow, syncFixtures.syncRowBadUpdatedAt),
      feParse(FeSyncRow, syncFixtures.syncRowBadUpdatedAt),
    );
    expect(beFilter(syncFixtures.syncBatchMixed)).toEqual(
      feFilter(syncFixtures.syncBatchMixed),
    );
  });
});
