import { createTransport } from "nodemailer";
import type { SMTPTransportOptions } from "nodemailer";
import type { EmailMessage, EmailSender } from "./emailSender";

export interface GmailSmtpConfig {
  /** Cuenta de Gmail que autentica (ej. siha@gmail.com). */
  user: string;
  /** Contraseña de aplicación de Google (no la contraseña de la cuenta). */
  appPassword: string;
  /** Remitente visible; debe usar la misma dirección que `user`. */
  from: string;
}

/** Lo mínimo que usamos de un transporte de nodemailer (inyectable en tests). */
export interface MailTransport {
  sendMail(options: { from: string; to: string; subject: string; html: string; text: string }): Promise<unknown>;
  verify(): Promise<unknown>;
}

export type TransportFactory = (options: SMTPTransportOptions) => MailTransport;

/**
 * Timeouts explícitos: los defaults de nodemailer llegan a 2 min (conexión)
 * y 10 min (socket), y un SMTP colgado dejaría colgado al request que envía.
 */
export const SMTP_TIMEOUTS_MS = {
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 20_000,
  dnsTimeout: 10_000,
} as const;

/**
 * Error de envío con un mensaje propio. Nunca reenvía el mensaje crudo de
 * nodemailer/servidor para no arriesgar que salgan credenciales o datos del
 * destinatario en logs; solo conserva el código (EAUTH, ETIMEDOUT, ...).
 */
export class EmailDeliveryError extends Error {
  constructor(
    message: string,
    readonly code: string | undefined
  ) {
    super(message);
    this.name = "EmailDeliveryError";
  }
}

const defaultTransportFactory: TransportFactory = (options) => createTransport(options);

/** Envía por SMTP de Gmail (smtp.gmail.com:465, TLS directo). */
export class GmailSmtpEmailSender implements EmailSender {
  private readonly transport: MailTransport;
  private readonly from: string;

  constructor(config: GmailSmtpConfig, transportFactory: TransportFactory = defaultTransportFactory) {
    this.from = config.from;
    this.transport = transportFactory({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user: config.user, pass: config.appPassword },
      ...SMTP_TIMEOUTS_MS,
    });
  }

  async send(message: EmailMessage): Promise<void> {
    try {
      await this.transport.sendMail({
        from: this.from,
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text,
      });
    } catch (err) {
      throw toDeliveryError(err, "enviar el correo");
    }
  }

  /** Abre conexión y autentica sin enviar nada. Útil al arrancar. */
  async verifyConnection(): Promise<void> {
    try {
      await this.transport.verify();
    } catch (err) {
      throw toDeliveryError(err, "verificar la conexión SMTP");
    }
  }
}

function toDeliveryError(err: unknown, action: string): EmailDeliveryError {
  const code = typeof err === "object" && err !== null && "code" in err ? String(err.code) : undefined;
  switch (code) {
    case "EAUTH":
      return new EmailDeliveryError(
        `No se pudo ${action}: Gmail rechazó la autenticación. Revisá GMAIL_USER y que GMAIL_APP_PASSWORD sea una contraseña de aplicación válida.`,
        code
      );
    case "ETIMEDOUT":
      return new EmailDeliveryError(`No se pudo ${action}: el servidor SMTP no respondió a tiempo.`, code);
    case "ECONNECTION":
    case "ESOCKET":
    case "EDNS":
      return new EmailDeliveryError(`No se pudo ${action}: falló la conexión con el servidor SMTP.`, code);
    default:
      return new EmailDeliveryError(`No se pudo ${action} (código: ${code ?? "desconocido"}).`, code);
  }
}
