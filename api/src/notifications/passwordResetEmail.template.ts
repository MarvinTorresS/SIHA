import type { EmailMessage } from "./emailSender";

/**
 * Plantillas de los correos de restablecimiento de contraseña. Funciones
 * puras: reciben los datos y devuelven asunto, HTML y texto plano.
 *
 * Mismo estilo que el aviso de oferta: HTML para clientes de correo (tablas
 * y estilos en línea, sin <style> ni fuentes externas; Sora no se puede
 * cargar en correo) y Rojo UNA solo en el encabezado y el botón.
 * Todo valor dinámico pasa por escapeHtml.
 */

export type RenderedEmail = Omit<EmailMessage, "to">;

// Colores tomados de DESIGN.md.
const UNA_ROJO = "#EA0029";
const FOREGROUND = "#0A0A0A";
const MUTED_FG = "#71717A";
const MUTED_BG = "#F4F4F5";
const BORDER = "#E4E4E7";
const FONT = "Arial, Helvetica, sans-serif";

/** Escapa texto para insertarlo en HTML (contenido y atributos). */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Primer nombre para el saludo; si no hay, un saludo genérico. */
export function firstNameOf(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? "";
}

function greeting(fullName: string): string {
  const first = firstNameOf(fullName);
  return first ? `Hola, ${first}:` : "Hola:";
}

interface Layout {
  title: string;
  greeting: string;
  paragraphs: string[];
  button?: { label: string; url: string };
  /** Texto bajo el botón con el enlace en claro, por si el botón no funciona. */
  afterButton?: string;
  notice: string;
  footer: string;
}

function renderHtml(layout: Layout): string {
  const paragraphs = layout.paragraphs
    .map((p) => `<p style="margin:0 0 16px 0;">${escapeHtml(p)}</p>`)
    .join("\n");

  const button = layout.button
    ? `<tr><td align="center" style="padding:8px 28px 16px 28px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0">
<tr><td align="center" style="background-color:${UNA_ROJO};border-radius:6px;">
<a href="${escapeHtml(layout.button.url)}" style="display:inline-block;padding:14px 28px;font-family:${FONT};font-size:16px;line-height:20px;font-weight:bold;color:#FFFFFF;text-decoration:none;">${escapeHtml(layout.button.label)}</a>
</td></tr>
</table>
</td></tr>
<tr><td style="padding:0 28px 20px 28px;font-family:${FONT};font-size:13px;line-height:19px;color:${MUTED_FG};">
<p style="margin:0 0 4px 0;">${escapeHtml(layout.afterButton ?? "")}</p>
<p style="margin:0;word-break:break-all;"><a href="${escapeHtml(layout.button.url)}" style="color:${MUTED_FG};">${escapeHtml(layout.button.url)}</a></p>
</td></tr>`
    : "";

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(layout.title)}</title>
</head>
<body style="margin:0;padding:0;background-color:${MUTED_BG};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${MUTED_BG};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:#FFFFFF;border-radius:8px;">
<tr><td style="background-color:${UNA_ROJO};padding:18px 28px;border-radius:8px 8px 0 0;font-family:${FONT};font-size:20px;line-height:24px;font-weight:bold;letter-spacing:1px;color:#FFFFFF;">SIHA</td></tr>
<tr><td style="padding:28px 28px 4px 28px;font-family:${FONT};font-size:16px;line-height:24px;color:${FOREGROUND};">
<p style="margin:0 0 12px 0;">${escapeHtml(layout.greeting)}</p>
${paragraphs}
</td></tr>
${button}
<tr><td style="padding:0 28px 24px 28px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${MUTED_BG};border-radius:6px;">
<tr><td style="padding:14px 16px;font-family:${FONT};font-size:14px;line-height:20px;color:${FOREGROUND};">${escapeHtml(layout.notice)}</td></tr>
</table>
</td></tr>
<tr><td style="padding:20px 28px 28px 28px;border-top:1px solid ${BORDER};font-family:${FONT};font-size:12px;line-height:18px;color:${MUTED_FG};">
<p style="margin:0;">${escapeHtml(layout.footer)}</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;
}

function renderText(layout: Layout): string {
  const parts = [layout.greeting, ...layout.paragraphs];
  if (layout.button) parts.push(`${layout.button.label}: ${layout.button.url}`);
  parts.push(layout.notice, "--", layout.footer);
  return parts.join("\n\n") + "\n";
}

const FOOTER =
  "Recibís este correo porque se usó tu dirección en SIHA. Es un mensaje automático: no respondas a esta dirección.";

// -----------------------------------------------------------------------
// Enlace para restablecer
// -----------------------------------------------------------------------

export interface PasswordResetEmailData {
  fullName: string;
  /** Enlace con el token. Contiene un secreto: no loguear. */
  resetUrl: string;
  expiresInMinutes: number;
}

export function renderPasswordResetEmail(data: PasswordResetEmailData): RenderedEmail {
  const subject = "Restablecé tu contraseña de SIHA";
  const layout: Layout = {
    title: subject,
    greeting: greeting(data.fullName),
    paragraphs: [
      "Recibimos una solicitud para restablecer la contraseña de tu cuenta de SIHA.",
      `Usá el botón para elegir una contraseña nueva. El enlace dura ${data.expiresInMinutes} minutos y sirve una sola vez.`,
    ],
    button: { label: "Elegir contraseña nueva", url: data.resetUrl },
    afterButton: "Si el botón no funciona, copiá y pegá este enlace en tu navegador:",
    notice:
      "Si no lo pediste, ignorá este correo: tu contraseña no cambia mientras nadie use el enlace.",
    footer: FOOTER,
  };
  return { subject, html: renderHtml(layout), text: renderText(layout) };
}

// -----------------------------------------------------------------------
// Aviso de contraseña cambiada
// -----------------------------------------------------------------------

export interface PasswordChangedEmailData {
  fullName: string;
  /** Página para pedir un enlace nuevo (sin secretos). */
  forgotPasswordUrl: string;
}

export function renderPasswordChangedEmail(data: PasswordChangedEmailData): RenderedEmail {
  const subject = "Tu contraseña de SIHA fue cambiada";
  const layout: Layout = {
    title: subject,
    greeting: greeting(data.fullName),
    paragraphs: [
      "La contraseña de tu cuenta de SIHA se acaba de cambiar y se cerraron todas las sesiones abiertas.",
      "Si fuiste vos, no tenés que hacer nada más: iniciá sesión con la contraseña nueva.",
    ],
    button: { label: "Pedir un enlace nuevo", url: data.forgotPasswordUrl },
    afterButton: "Si no fuiste vos, pedí un enlace nuevo cuanto antes para recuperar tu cuenta:",
    notice:
      "Si no reconocés este cambio, alguien pudo haber entrado a tu correo. Cambiá también la contraseña de tu correo.",
    footer: FOOTER,
  };
  return { subject, html: renderHtml(layout), text: renderText(layout) };
}
