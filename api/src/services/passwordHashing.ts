import bcrypt from "bcrypt";

/** Costo de bcrypt. Lo usan el registro, el login y el restablecimiento. */
export const SALT_ROUNDS = 10;

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}
