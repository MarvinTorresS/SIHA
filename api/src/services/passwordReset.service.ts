import type { PrismaClient } from "@prisma/client";
import { maskEmail, RecipientNotAllowedError } from "../notifications/allowlistEmailSender";
import type { EmailSender } from "../notifications/emailSender";
import { EmailDeliveryError } from "../notifications/gmailSmtpEmailSender";
import {
  renderPasswordChangedEmail,
  renderPasswordResetEmail,
} from "../notifications/passwordResetEmail.template";
import { hashPassword } from "./passwordHashing";
import { validatePassword } from "./passwordPolicy";
import { generateResetToken, hashResetToken } from "./passwordResetToken";

export const RESET_TOKEN_TTL_MINUTES = 30;
/** Límite por cuenta: es la protección real contra el abuso del correo. */
export const MAX_RESET_REQUESTS_PER_HOUR = 3;
export const PURGE_TOKENS_OLDER_THAN_HOURS = 24;
/** Los tokens reales tienen 43 caracteres; esto solo corta basura enorme. */
export const MAX_RESET_TOKEN_LENGTH = 200;
/** RFC 5321: una dirección no puede pasar de 254 caracteres. */
const MAX_EMAIL_LENGTH = 254;

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

export const INVALID_RESET_TOKEN_MESSAGE = "El enlace no es válido o expiró. Solicitá uno nuevo.";

/** Un único error para "no existe", "ya se usó" y "expiró": no damos pistas. */
export class InvalidOrExpiredResetTokenError extends Error {
  constructor() {
    super(INVALID_RESET_TOKEN_MESSAGE);
    this.name = "InvalidOrExpiredResetTokenError";
  }
}

/** La contraseña nueva no cumple passwordPolicy; message es apto para el usuario. */
export class InvalidNewPasswordError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidNewPasswordError";
  }
}

export interface ServiceLogger {
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}

export interface PasswordResetServiceDeps {
  prisma: PrismaClient;
  emailSender: EmailSender;
  /** Origen del frontend, sin barra final (ej. https://siha.registrocr.com). */
  appBaseUrl: string;
  now?: () => Date;
  logger?: ServiceLogger;
}

export interface PasswordResetService {
  /** Nunca revela si el correo existe: en todos los casos resuelve sin valor. */
  requestPasswordReset(correo: string): Promise<void>;
  /** Lanza InvalidNewPasswordError o InvalidOrExpiredResetTokenError. */
  resetPassword(token: unknown, newPassword: unknown): Promise<void>;
}

/**
 * Describe un error de envío sin datos sensibles. Solo se confía en el
 * mensaje de nuestras propias clases (ya enmascarado / sin credenciales);
 * de cualquier otro error se loguea el tipo y el código, nunca el mensaje,
 * porque podría incluir el enlace o el destinatario.
 */
function describeSendError(err: unknown): string {
  if (err instanceof RecipientNotAllowedError || err instanceof EmailDeliveryError) {
    return err.message;
  }
  const name = err instanceof Error ? err.name : typeof err;
  const code =
    typeof err === "object" && err !== null && "code" in err ? ` (código ${String(err.code)})` : "";
  return `${name}${code}`;
}

export function createPasswordResetService(deps: PasswordResetServiceDeps): PasswordResetService {
  const { prisma, emailSender, appBaseUrl } = deps;
  const now = deps.now ?? (() => new Date());
  const logger = deps.logger ?? console;

  async function sendSafely(to: string, kind: string, email: ReturnType<typeof renderPasswordResetEmail>) {
    try {
      await emailSender.send({ to, ...email });
    } catch (err) {
      logger.error(`No se pudo enviar el correo de ${kind} a ${maskEmail(to)}: ${describeSendError(err)}`);
    }
  }

  return {
    async requestPasswordReset(correo) {
      const email = correo.trim();
      if (email === "" || email.length > MAX_EMAIL_LENGTH) return;

      // correo es UNIQUE pero sensible a mayúsculas: podría haber dos cuentas
      // que solo difieren en eso. Si pasa, solo vale la coincidencia exacta.
      const matches = await prisma.estudiante.findMany({
        where: { correo: { equals: email, mode: "insensitive" } },
        select: { id_estudiante: true, nombre: true, correo: true },
        take: 2,
      });
      const estudiante =
        matches.length === 1 ? matches[0] : matches.find((m) => m.correo === email);
      if (!estudiante) {
        if (matches.length > 1) {
          logger.warn(
            `Restablecimiento ignorado: hay más de una cuenta con ${maskEmail(email)} (difieren en mayúsculas)`
          );
        }
        return;
      }

      const at = now();
      const created = await prisma.$transaction(async (tx) => {
        // Serializa solicitudes simultáneas del mismo estudiante: sin esto,
        // dos requests a la vez podrían contar 2 y crear la 4.ª fila.
        await tx.$queryRaw`SELECT id_estudiante FROM estudiante WHERE id_estudiante = ${estudiante.id_estudiante} FOR UPDATE`;

        const recentCount = await tx.password_reset_token.count({
          where: {
            id_estudiante: estudiante.id_estudiante,
            creado_en: { gt: new Date(at.getTime() - HOUR_MS) },
          },
        });
        if (recentCount >= MAX_RESET_REQUESTS_PER_HOUR) return null;

        // Invalida (no borra) los anteriores: siguen contando para el límite.
        await tx.password_reset_token.updateMany({
          where: { id_estudiante: estudiante.id_estudiante, usado_en: null },
          data: { usado_en: at },
        });
        await tx.password_reset_token.deleteMany({
          where: {
            id_estudiante: estudiante.id_estudiante,
            creado_en: { lt: new Date(at.getTime() - PURGE_TOKENS_OLDER_THAN_HOURS * HOUR_MS) },
          },
        });

        const generated = generateResetToken();
        await tx.password_reset_token.create({
          data: {
            id_estudiante: estudiante.id_estudiante,
            token_hash: generated.tokenHash,
            creado_en: at,
            expira_en: new Date(at.getTime() + RESET_TOKEN_TTL_MINUTES * MINUTE_MS),
          },
        });
        return generated.token;
      });

      if (created === null) {
        logger.info(`Restablecimiento ignorado: ${maskEmail(email)} alcanzó el límite por hora`);
        return;
      }

      const resetUrl = `${appBaseUrl}/restablecer-contrasena#token=${created}`;
      await sendSafely(
        estudiante.correo,
        "restablecimiento",
        renderPasswordResetEmail({
          fullName: estudiante.nombre,
          resetUrl,
          expiresInMinutes: RESET_TOKEN_TTL_MINUTES,
        })
      );
    },

    async resetPassword(token, newPassword) {
      const passwordError = validatePassword(newPassword);
      if (passwordError) throw new InvalidNewPasswordError(passwordError);
      if (typeof token !== "string" || token === "" || token.length > MAX_RESET_TOKEN_LENGTH) {
        throw new InvalidOrExpiredResetTokenError();
      }

      const tokenHash = hashResetToken(token);
      // Fuera de la transacción para no tener la fila bloqueada mientras
      // corre bcrypt (~70 ms).
      const passwordHash = await hashPassword(newPassword as string);
      const at = now();
      // ISO con zona explícita: la comparación no depende del TimeZone de la sesión.
      const atIso = at.toISOString();

      const estudiante = await prisma.$transaction(async (tx) => {
        // Un solo statement: canjear y verificar a la vez. Dos requests con el
        // mismo token no pueden ganar los dos (el segundo ve usado_en ya puesto).
        const rows = await tx.$queryRaw<{ id_estudiante: number }[]>`
          UPDATE password_reset_token
          SET usado_en = ${atIso}::timestamptz
          WHERE token_hash = ${tokenHash}
            AND usado_en IS NULL
            AND expira_en > ${atIso}::timestamptz
          RETURNING id_estudiante`;
        if (rows.length !== 1) throw new InvalidOrExpiredResetTokenError();
        const idEstudiante = rows[0].id_estudiante;

        const updated = await tx.estudiante.update({
          where: { id_estudiante: idEstudiante },
          data: { password_hash: passwordHash, version_sesion: { increment: 1 } },
          select: { nombre: true, correo: true },
        });
        await tx.password_reset_token.updateMany({
          where: { id_estudiante: idEstudiante, usado_en: null },
          data: { usado_en: at },
        });
        return updated;
      });

      // El reset ya quedó hecho: si el aviso falla, solo se loguea.
      await sendSafely(
        estudiante.correo,
        "contraseña cambiada",
        renderPasswordChangedEmail({
          fullName: estudiante.nombre,
          forgotPasswordUrl: `${appBaseUrl}/olvide-mi-contrasena`,
        })
      );
    },
  };
}
