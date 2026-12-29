import * as v from "valibot";

/** Structural gate only; normalizeEmail / password policy stay in handlers. */
export const AuthLoginBodySchema = v.object({
  email: v.pipe(v.string(), v.minLength(1)),
  password: v.pipe(v.string(), v.minLength(1)),
});

export const AuthRegisterBodySchema = v.object({
  email: v.pipe(v.string(), v.minLength(1)),
  password: v.pipe(v.string(), v.minLength(1)),
  nickname: v.optional(v.string()),
  invite_token: v.optional(v.string()),
});

export const AuthForgotPasswordBodySchema = v.object({
  email: v.pipe(v.string(), v.minLength(1)),
});

export const AuthResetPasswordBodySchema = v.object({
  token: v.pipe(v.string(), v.minLength(1)),
  password: v.pipe(v.string(), v.minLength(1)),
});

export const AuthChangePasswordBodySchema = v.object({
  current_password: v.pipe(v.string(), v.minLength(1)),
  new_password: v.pipe(v.string(), v.minLength(1)),
});

export const AuthVerifyEmailBodySchema = v.object({
  token: v.pipe(v.string(), v.minLength(1)),
});

export const AuthResendVerificationBodySchema = v.object({
  email: v.pipe(v.string(), v.minLength(1)),
});

export const PasskeyRegisterVerifyBodySchema = v.object({
  challengeId: v.pipe(v.string(), v.minLength(1)),
  name: v.optional(v.string()),
  response: v.record(v.string(), v.unknown()),
});

export const PasskeyLoginVerifyBodySchema = v.object({
  challengeId: v.pipe(v.string(), v.minLength(1)),
  response: v.record(v.string(), v.unknown()),
});

export const AuthStepUpPasswordBodySchema = v.object({
  password: v.pipe(v.string(), v.minLength(1)),
});

export const PasskeyStepUpVerifyBodySchema = v.object({
  challengeId: v.pipe(v.string(), v.minLength(1)),
  response: v.record(v.string(), v.unknown()),
});

export const AuthAddPasswordBodySchema = v.object({
  new_password: v.pipe(v.string(), v.minLength(1)),
});

export const AuthEmailChangeRequestBodySchema = v.object({
  new_email: v.pipe(v.string(), v.minLength(1)),
});

export const AuthEmailChangeConfirmBodySchema = v.object({
  token: v.pipe(v.string(), v.minLength(1)),
});

export type AuthLoginBody = v.InferOutput<typeof AuthLoginBodySchema>;
export type AuthRegisterBody = v.InferOutput<typeof AuthRegisterBodySchema>;
export type AuthForgotPasswordBody = v.InferOutput<
  typeof AuthForgotPasswordBodySchema
>;
export type AuthResetPasswordBody = v.InferOutput<
  typeof AuthResetPasswordBodySchema
>;
export type AuthChangePasswordBody = v.InferOutput<
  typeof AuthChangePasswordBodySchema
>;
export type AuthVerifyEmailBody = v.InferOutput<
  typeof AuthVerifyEmailBodySchema
>;
export type AuthResendVerificationBody = v.InferOutput<
  typeof AuthResendVerificationBodySchema
>;
export type PasskeyRegisterVerifyBody = v.InferOutput<
  typeof PasskeyRegisterVerifyBodySchema
>;
export type PasskeyLoginVerifyBody = v.InferOutput<
  typeof PasskeyLoginVerifyBodySchema
>;
export type AuthStepUpPasswordBody = v.InferOutput<
  typeof AuthStepUpPasswordBodySchema
>;
export type PasskeyStepUpVerifyBody = v.InferOutput<
  typeof PasskeyStepUpVerifyBodySchema
>;
