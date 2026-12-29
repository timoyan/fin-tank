/** Shared auth body fixtures for unit + parity tests. */
export const authLoginValid = {
  email: "user@example.com",
  password: "password123",
};

export const authLoginMissingPassword = {
  email: "user@example.com",
};

export const authLoginEmptyEmail = {
  email: "",
  password: "password123",
};

export const authLoginWrongTypes = {
  email: 1,
  password: true,
};

export const authRegisterValid = {
  email: "user@example.com",
  password: "password123",
  nickname: "Nick",
  invite_token: "optional-token",
};

export const authRegisterMinimal = {
  email: "user@example.com",
  password: "password123",
};

export const authRegisterMissingEmail = {
  password: "password123",
  nickname: "Nick",
};
