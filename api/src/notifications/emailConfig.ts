import path from "node:path";
import { AllowlistEmailSender } from "./allowlistEmailSender";
import { FileEmailSender, type EmailSender } from "./emailSender";
import { GmailSmtpEmailSender } from "./gmailSmtpEmailSender";

export type EmailEnv = Readonly<Record<string, string | undefined>>;

export interface EmailSenderSetup {
  /** null = correo deshabilitado; la feature que lo use debe desactivarse. */
  sender: EmailSender | null;
  /** Por qué no se pudo armar el sender. Solo nombres de variables, nunca valores. */
  problems: string[];
}

/** api/output/emails (vale igual desde src/ con ts-node y desde dist/). */
export const DEFAULT_EMAIL_OUTPUT_DIR = path.resolve(__dirname, "..", "..", "output", "emails");

const REQUIRED_SMTP_VARS = ["GMAIL_USER", "GMAIL_APP_PASSWORD", "EMAIL_FROM"] as const;

/**
 * Arma el EmailSender según EMAIL_TRANSPORT. Función pura sobre `env`: no
 * lee process.env y nunca lanza. Si falta configuración devuelve
 * sender null + problems, para que la app arranque igual con el correo
 * deshabilitado y se pueda loguear el motivo.
 *
 *   ausente | "disabled" → null, sin problems
 *   "file"               → FileEmailSender (api/output/emails)
 *   "smtp"               → AllowlistEmailSender(GmailSmtpEmailSender)
 */
export function createEmailSender(
  env: EmailEnv,
  options: { outputDir?: string } = {}
): EmailSenderSetup {
  try {
    const transport = (env.EMAIL_TRANSPORT ?? "").trim().toLowerCase();

    if (transport === "" || transport === "disabled") {
      return { sender: null, problems: [] };
    }

    if (transport === "file") {
      return {
        sender: new FileEmailSender(options.outputDir ?? DEFAULT_EMAIL_OUTPUT_DIR, "correo"),
        problems: [],
      };
    }

    if (transport === "smtp") {
      const missing = REQUIRED_SMTP_VARS.filter((name) => (env[name] ?? "").trim() === "");
      if (missing.length > 0) {
        return {
          sender: null,
          problems: missing.map((name) => `EMAIL_TRANSPORT=smtp requiere ${name}, que no está definida`),
        };
      }
      const gmail = new GmailSmtpEmailSender({
        user: env.GMAIL_USER!.trim(),
        appPassword: env.GMAIL_APP_PASSWORD!.trim(),
        from: env.EMAIL_FROM!.trim(),
      });
      const allowlist = (env.EMAIL_ALLOWLIST ?? "").split(",");
      return { sender: new AllowlistEmailSender(gmail, allowlist), problems: [] };
    }

    // El valor de EMAIL_TRANSPORT no es secreto, pero igual no se repite.
    return {
      sender: null,
      problems: ['EMAIL_TRANSPORT tiene un valor no reconocido (usar "disabled", "file" o "smtp")'],
    };
  } catch {
    return { sender: null, problems: ["No se pudo inicializar el envío de correo"] };
  }
}
