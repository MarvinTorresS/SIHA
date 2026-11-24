import { describe, it, expect } from "vitest";
import type { EmailMessage, EmailSender } from "../src/notifications/emailSender";
import {
  AllowlistEmailSender,
  RecipientNotAllowedError,
  maskEmail,
} from "../src/notifications/allowlistEmailSender";

class SpySender implements EmailSender {
  readonly sent: EmailMessage[] = [];
  async send(message: EmailMessage): Promise<void> {
    this.sent.push(message);
  }
}

const msg = (to: string): EmailMessage => ({ to, subject: "s", html: "<p>h</p>", text: "t" });

describe("AllowlistEmailSender", () => {
  it("permite un destinatario de la lista", async () => {
    const inner = new SpySender();
    await new AllowlistEmailSender(inner, ["maria@est.una.ac.cr"]).send(msg("maria@est.una.ac.cr"));
    expect(inner.sent).toHaveLength(1);
  });

  it("rechaza uno que no está, sin llamar al sender interno", async () => {
    const inner = new SpySender();
    const sender = new AllowlistEmailSender(inner, ["maria@est.una.ac.cr"]);
    await expect(sender.send(msg("otro@est.una.ac.cr"))).rejects.toBeInstanceOf(RecipientNotAllowedError);
    expect(inner.sent).toHaveLength(0);
  });

  it("lista vacía (o solo blancos) rechaza todo", async () => {
    for (const list of [[], ["", "   "]]) {
      const inner = new SpySender();
      await expect(new AllowlistEmailSender(inner, list).send(msg("maria@est.una.ac.cr"))).rejects.toBeInstanceOf(
        RecipientNotAllowedError
      );
      expect(inner.sent).toHaveLength(0);
    }
  });

  it("ignora mayúsculas y espacios en la lista y en el destinatario", async () => {
    const inner = new SpySender();
    const sender = new AllowlistEmailSender(inner, ["  Maria@EST.una.ac.cr "]);
    await sender.send(msg(" MARIA@est.UNA.ac.cr"));
    expect(inner.sent).toHaveLength(1);
  });

  it("el error enmascara el correo", async () => {
    const err = await new AllowlistEmailSender(new SpySender(), [])
      .send(msg("maria@est.una.ac.cr"))
      .then(
        () => { throw new Error("debía rechazar"); },
        (e: unknown) => e as RecipientNotAllowedError
      );
    expect(err.message).toContain("m***@est.una.ac.cr");
    expect(err.message).not.toContain("maria");
    expect(err.maskedRecipient).toBe("m***@est.una.ac.cr");
  });
});

describe("maskEmail", () => {
  it("deja la primera letra y el dominio", () => {
    expect(maskEmail("Maria@est.una.ac.cr")).toBe("m***@est.una.ac.cr");
  });
  it("sin arroba o sin parte local devuelve ***", () => {
    expect(maskEmail("no-es-correo")).toBe("***");
    expect(maskEmail("@dominio.com")).toBe("***");
  });
});
