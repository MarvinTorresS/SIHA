import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/** Punto de envío intercambiable: hoy archivos, mañana un proveedor real. */
export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}

/**
 * "Envía" escribiendo el correo a disco para revisarlo:
 * <baseName>-<timestamp>-<sufijo>.html y .txt (con el asunto como primera
 * línea). Cada envío genera un nombre nuevo, así dos correos seguidos no se
 * pisan. No sale nada a la red. El destinatario no se escribe en los
 * archivos.
 *
 * OJO: los archivos pueden contener enlaces con tokens; la carpeta de
 * salida (api/output/) está en .gitignore y no debe versionarse.
 */
export class FileEmailSender implements EmailSender {
  private lastFileStem: string | null = null;

  constructor(
    private readonly outputDir: string,
    private readonly baseName: string
  ) {}

  /** Ruta del .html escrito por el último send(). */
  get htmlPath(): string {
    return path.join(this.outputDir, `${this.requireLastStem()}.html`);
  }

  /** Ruta del .txt escrito por el último send(). */
  get textPath(): string {
    return path.join(this.outputDir, `${this.requireLastStem()}.txt`);
  }

  async send(message: EmailMessage): Promise<void> {
    const stem = buildUniqueFileStem(this.baseName);
    await mkdir(this.outputDir, { recursive: true });
    await writeFile(path.join(this.outputDir, `${stem}.html`), message.html, "utf8");
    await writeFile(
      path.join(this.outputDir, `${stem}.txt`),
      `${message.subject}\n\n${message.text}`,
      "utf8"
    );
    this.lastFileStem = stem;
  }

  private requireLastStem(): string {
    if (this.lastFileStem === null) {
      throw new Error("FileEmailSender: todavía no se envió ningún correo");
    }
    return this.lastFileStem;
  }
}

/** `${baseName}-${timestamp}-${sufijo}`; el timestamp es apto para nombres de archivo. */
export function buildUniqueFileStem(baseName: string, now: Date = new Date()): string {
  const timestamp = now.toISOString().replace(/[:.]/g, "-");
  const suffix = randomBytes(3).toString("hex");
  return `${baseName}-${timestamp}-${suffix}`;
}
