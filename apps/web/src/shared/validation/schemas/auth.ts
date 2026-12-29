import * as v from "valibot";

/** Mirror of `functions/lib/schemas/auth`. */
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
