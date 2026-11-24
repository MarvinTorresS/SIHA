import { describe, it, expect } from "vitest";
import type { SMTPTransportOptions } from "nodemailer";
import {
  EmailDeliveryError,
  GmailSmtpEmailSender,
  type MailTransport,
} from "../src/notifications/gmailSmtpEmailSender";

// Sin red: el transporte de nodemailer se reemplaza por uno falso.
const SECRET = "clave-de-prueba-no-real";
const config = { user: "siha@example.com", appPassword: SECRET, from: "SIHA <siha@example.com>" };
const message = { to: "dest@example.com", subject: "Asunto", html: "<p>x</p>", text: "x" };

function fakeTransport(behavior: { fail?: object } = {}) {
  const sent: unknown[] = [];
  let options: SMTPTransportOptions | undefined;
  const factory = (opts: SMTPTransportOptions): MailTransport => {
    options = opts;
    return {
      sendMail: async (m) => {
        if (behavior.fail) throw behavior.fail;
        sent.push(m);
      },
      verify: async () => {
        if (behavior.fail) throw behavior.fail;
        return true;
      },
    };
  };
  return { factory, sent, getOptions: () => options };
}

describe("GmailSmtpEmailSender", () => {
  it("configura smtp.gmail.com:465 con TLS y timeouts explícitos", () => {
    const t = fakeTransport();
    new GmailSmtpEmailSender(config, t.factory);
    const opts = t.getOptions()!;
    expect(opts.host).toBe("smtp.gmail.com");
    expect(opts.port).toBe(465);
    expect(opts.secure).toBe(true);
    expect(opts.connectionTimeout).toBeGreaterThan(0);
    expect(opts.greetingTimeout).toBeGreaterThan(0);
    expect(opts.socketTimeout).toBeGreaterThan(0);
  });

  it("envía con el remitente configurado", async () => {
    const t = fakeTransport();
    await new GmailSmtpEmailSender(config, t.factory).send(message);
    expect(t.sent).toEqual([{ from: config.from, ...message }]);
  });

  it("error de autenticación: mensaje claro, sin la clave ni el mensaje crudo", async () => {
    const raw = Object.assign(new Error(`Invalid login for ${config.user} pass=${SECRET}`), { code: "EAUTH" });
    const sender = new GmailSmtpEmailSender(config, fakeTransport({ fail: raw }).factory);

    const err = await sender.verifyConnection().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(EmailDeliveryError);
    expect((err as EmailDeliveryError).code).toBe("EAUTH");
    expect((err as Error).message).toMatch(/autenticación/);
    expect((err as Error).message).not.toContain(SECRET);
    expect((err as Error).message).not.toContain("Invalid login");
  });

  it("timeout en el envío se reporta como EmailDeliveryError", async () => {
    const raw = Object.assign(new Error("timeout"), { code: "ETIMEDOUT" });
    const sender = new GmailSmtpEmailSender(config, fakeTransport({ fail: raw }).factory);
    await expect(sender.send(message)).rejects.toThrow(/no respondió a tiempo/);
  });
});
