import type { EmailMessage, EmailSender } from "./emailSender";

/** El destinatario no está en la lista de permitidos; no se envió nada. */
export class RecipientNotAllowedError extends Error {
  constructor(readonly maskedRecipient: string) {
    super(`Destinatario no permitido por EMAIL_ALLOWLIST: ${maskedRecipient}`);
    this.name = "RecipientNotAllowedError";
  }
}

function normalize(email: string): string {
  return email.trim().toLowerCase();
}

/** "maria@est.una.ac.cr" → "m***@est.una.ac.cr". Sin "@" → "***". */
export function maskEmail(email: string): string {
  const normalized = normalize(email);
  const at = normalized.lastIndexOf("@");
  if (at <= 0) return "***";
  return `${normalized[0]}***${normalized.slice(at)}`;
}

/**
 * Decorator: solo deja pasar al sender interno los destinatarios de la
 * lista. Falla cerrado: lista vacía = no se envía a nadie. Un destinatario
 * no permitido lanza RecipientNotAllowedError (no se descarta en silencio),
 * así quien llama sabe que el correo no salió.
 */
export class AllowlistEmailSender implements EmailSender {
  private readonly allowed: ReadonlySet<string>;

  constructor(
    private readonly inner: EmailSender,
    allowlist: readonly string[]
  ) {
    this.allowed = new Set(allowlist.map(normalize).filter((e) => e.length > 0));
  }

  async send(message: EmailMessage): Promise<void> {
    if (!this.allowed.has(normalize(message.to))) {
      throw new RecipientNotAllowedError(maskEmail(message.to));
    }
    await this.inner.send(message);
  }
}
