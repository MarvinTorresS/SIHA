import { describe, it, expect } from "vitest";
import {
  escapeHtml,
  renderPasswordChangedEmail,
  renderPasswordResetEmail,
} from "../src/notifications/passwordResetEmail.template";

const URL_CON_TOKEN = "http://localhost:5173/restablecer-contrasena#token=AbC_dEf-123";

describe("renderPasswordResetEmail", () => {
  const email = renderPasswordResetEmail({
    fullName: "María José Pérez",
    resetUrl: URL_CON_TOKEN,
    expiresInMinutes: 30,
  });

  it("asunto, saludo con el primer nombre, enlace y duración", () => {
    expect(email.subject).toBe("Restablecé tu contraseña de SIHA");
    for (const body of [email.html, email.text]) {
      expect(body).toContain("Hola, María:");
      expect(body).toContain(URL_CON_TOKEN);
      expect(body).toContain("30 minutos");
      expect(body).toMatch(/Si no lo pediste, ignorá este correo/);
    }
  });

  it("escapa HTML del nombre", () => {
    const hostile = renderPasswordResetEmail({
      fullName: `<script>alert("x")</script> Ana`,
      resetUrl: URL_CON_TOKEN,
      expiresInMinutes: 30,
    });
    expect(hostile.html).not.toContain("<script>");
    expect(hostile.html).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
  });

  it("escapa el enlace dentro del atributo href", () => {
    const tricky = renderPasswordResetEmail({
      fullName: "Ana",
      resetUrl: `http://x/"><img src=y>`,
      expiresInMinutes: 30,
    });
    expect(tricky.html).not.toContain(`"><img`);
    expect(tricky.html).toContain("&quot;&gt;&lt;img src=y&gt;");
  });

  it("sin nombre usa un saludo genérico", () => {
    expect(
      renderPasswordResetEmail({ fullName: "  ", resetUrl: URL_CON_TOKEN, expiresInMinutes: 30 }).text
    ).toMatch(/^Hola:/);
  });
});

describe("renderPasswordChangedEmail", () => {
  const email = renderPasswordChangedEmail({
    fullName: "<b>Luis</b> Mora",
    forgotPasswordUrl: "http://localhost:5173/olvide-mi-contrasena",
  });

  it("asunto y enlace para pedir uno nuevo, sin token", () => {
    expect(email.subject).toBe("Tu contraseña de SIHA fue cambiada");
    expect(email.text).toContain("http://localhost:5173/olvide-mi-contrasena");
    expect(email.html).not.toContain("#token=");
    expect(email.text).not.toContain("#token=");
  });

  it("escapa HTML del nombre", () => {
    expect(email.html).not.toContain("<b>");
    expect(email.html).toContain("Hola, &lt;b&gt;Luis&lt;/b&gt;:");
  });
});

describe("escapeHtml", () => {
  it("escapa los cinco caracteres especiales", () => {
    expect(escapeHtml(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;&#39;");
  });
});
