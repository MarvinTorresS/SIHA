/**
 * Reglas de contraseña: una sola fuente de verdad para el registro y el
 * restablecimiento.
 */

export const PASSWORD_MIN_CHARS = 8;

/** bcrypt ignora todo lo que pase de 72 bytes: dos claves que solo difieren
 * después de ese punto serían la misma. Se mide en bytes UTF-8, no en
 * caracteres, porque una tilde ocupa 2 bytes y un emoji 4. */
export const PASSWORD_MAX_BYTES = 72;

/** null = válida; si no, el mensaje de error para mostrarle al estudiante. */
export function validatePassword(password: unknown): string | null {
  if (typeof password !== "string") {
    return "La contraseña es requerida";
  }
  // Por puntos de código, para que un emoji cuente como un carácter.
  if ([...password].length < PASSWORD_MIN_CHARS) {
    return `La contraseña debe tener al menos ${PASSWORD_MIN_CHARS} caracteres`;
  }
  if (Buffer.byteLength(password, "utf8") > PASSWORD_MAX_BYTES) {
    return `La contraseña es demasiado larga: el máximo es ${PASSWORD_MAX_BYTES} bytes (las letras con tilde y los emojis ocupan más de uno)`;
  }
  return null;
}
