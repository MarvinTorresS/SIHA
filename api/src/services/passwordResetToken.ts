import { createHash, randomBytes } from "node:crypto";

/** 32 bytes aleatorios = 256 bits: imposible de adivinar por fuerza bruta. */
const TOKEN_BYTES = 32;

export interface GeneratedResetToken {
  /** Va SOLO en el enlace del correo. Nunca se guarda ni se loguea. */
  token: string;
  /** Lo único que se guarda en la BD (password_reset_token.token_hash). */
  tokenHash: string;
}

/** SHA-256 en hex (64 caracteres). Determinístico: mismo token → mismo hash. */
export function hashResetToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** Token base64url (43 caracteres, apto para URL sin escapar) y su hash. */
export function generateResetToken(): GeneratedResetToken {
  const token = randomBytes(TOKEN_BYTES).toString("base64url");
  return { token, tokenHash: hashResetToken(token) };
}
