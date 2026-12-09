/**
 * Reglas de formato de la identificación costarricense. Funciones puras:
 * las usan el registro, el login y (fase 2) la consulta de nombre por
 * cédula, para que las tres acepten exactamente lo mismo.
 */

/** Valores de usuario.tipo_identificacion que puede producir el registro. */
export type IdentificationType = "cedula" | "dimex";

const CEDULA = /^[1-9]\d{8}$/; // 9 dígitos, la provincia nunca es 0
const DIMEX = /^\d{11,12}$/; // documento de residente extranjero

/**
 * Quita espacios y guiones de una identificación NUMÉRICA ("6-0495-0989"
 * -> "604950989"), que es como la gente la escribe. Si trae letras (las
 * cuentas heredadas tipo "PRUEBA-ADM") solo se recorta: quitarle el guion
 * le cambiaría la identidad y no podría entrar.
 */
export function normalizeIdentification(raw: string): string {
  const trimmed = raw.trim();
  return /^[\d\s-]+$/.test(trimmed) ? trimmed.replace(/[\s-]/g, "") : trimmed;
}

/** "cedula" | "dimex" según el formato, o null si no es ninguno válido. */
export function classifyIdentification(id: string): IdentificationType | null {
  if (CEDULA.test(id)) return "cedula";
  if (DIMEX.test(id)) return "dimex";
  return null;
}
