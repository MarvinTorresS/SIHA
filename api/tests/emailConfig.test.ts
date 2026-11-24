import { describe, it, expect } from "vitest";
import { AllowlistEmailSender } from "../src/notifications/allowlistEmailSender";
import { createEmailSender } from "../src/notifications/emailConfig";
import { FileEmailSender } from "../src/notifications/emailSender";

// Construir los senders no abre conexiones: nodemailer solo conecta al
// enviar o al verificar, y acá no se hace ninguna de las dos cosas.
const SECRET = "clave-de-prueba-no-real";
const smtpEnv = {
  EMAIL_TRANSPORT: "smtp",
  GMAIL_USER: "siha@example.com",
  GMAIL_APP_PASSWORD: SECRET,
  EMAIL_FROM: "SIHA <siha@example.com>",
  EMAIL_ALLOWLIST: "a@example.com, b@example.com",
};

describe("createEmailSender", () => {
  it("EMAIL_TRANSPORT ausente → deshabilitado, sin problems", () => {
    expect(createEmailSender({})).toEqual({ sender: null, problems: [] });
  });

  it('"disabled" (con mayúsculas/espacios) → deshabilitado, sin problems', () => {
    expect(createEmailSender({ EMAIL_TRANSPORT: " Disabled " })).toEqual({ sender: null, problems: [] });
  });

  it('"file" → FileEmailSender', () => {
    const { sender, problems } = createEmailSender({ EMAIL_TRANSPORT: "file" });
    expect(sender).toBeInstanceOf(FileEmailSender);
    expect(problems).toEqual([]);
  });

  it('"smtp" completo → envuelto en AllowlistEmailSender', () => {
    const { sender, problems } = createEmailSender(smtpEnv);
    expect(sender).toBeInstanceOf(AllowlistEmailSender);
    expect(problems).toEqual([]);
  });

  it('"smtp" con allowlist ausente igual arma el sender (falla cerrado al enviar)', () => {
    const { EMAIL_ALLOWLIST: _omit, ...env } = smtpEnv;
    expect(createEmailSender(env).sender).toBeInstanceOf(AllowlistEmailSender);
  });

  it('"smtp" con variables faltantes o vacías → null y el nombre de cada una', () => {
    const { sender, problems } = createEmailSender({
      EMAIL_TRANSPORT: "smtp",
      GMAIL_USER: "siha@example.com",
      GMAIL_APP_PASSWORD: "   ",
    });
    expect(sender).toBeNull();
    expect(problems).toHaveLength(2);
    expect(problems.join("\n")).toContain("GMAIL_APP_PASSWORD");
    expect(problems.join("\n")).toContain("EMAIL_FROM");
    expect(problems.join("\n")).not.toContain("GMAIL_USER");
  });

  it("problems nunca contiene valores de las variables", () => {
    const { EMAIL_FROM: _omit, ...env } = smtpEnv;
    const { problems } = createEmailSender(env);
    const all = problems.join("\n");
    expect(all).not.toContain(SECRET);
    expect(all).not.toContain("siha@example.com");
  });

  it("valor desconocido → null + problem sin repetir el valor", () => {
    const { sender, problems } = createEmailSender({ EMAIL_TRANSPORT: "sendgrid-xyz" });
    expect(sender).toBeNull();
    expect(problems).toHaveLength(1);
    expect(problems[0]).not.toContain("sendgrid-xyz");
  });

  it("nunca lanza, aunque env traiga cosas raras", () => {
    const weird = [
      {},
      { EMAIL_TRANSPORT: "" },
      { EMAIL_TRANSPORT: "smtp" },
      { EMAIL_TRANSPORT: 123 as unknown as string },
      { ...smtpEnv, EMAIL_ALLOWLIST: 5 as unknown as string },
    ];
    for (const env of weird) {
      expect(() => createEmailSender(env)).not.toThrow();
    }
  });
});
