import { codigoVisible, resolverArea } from "@/lib/curso-area"
import { formatearProfesor } from "@/lib/oferta"
import { formatearTitulo } from "@/lib/texto"
import { conflictingNrcs, toMinutes } from "./conflicts"
import { assignLanes } from "./lanes"
import type { BloqueHorario, Seccion } from "@/types/seccion"

/**
 * Exportación del horario a PNG, dibujado a mano en un <canvas>.
 *
 * ¿Por qué canvas y no una "captura" del DOM (html2canvas, html-to-image)?
 *  1. Independiente de la pantalla: en el celular la semana es compacta;
 *     la imagen tiene que ser la versión GRANDE y detallada.
 *  2. Sin dependencias nuevas: la Canvas API viene en el navegador.
 *  3. Resultado predecible: no depende del scroll, del zoom ni del breakpoint.
 *
 * Estructura de la imagen (cada parte es una función propia, de arriba
 * hacia abajo):
 *   drawHeader  → marca, título, carrera + tarjetas de métricas
 *   drawGrid    → la semana (solo días con clases + Lun–Vie siempre)
 *   drawBlock   → cada clase: barra de área, hora, curso, profesor, aula
 *   drawTable   → detalle de cursos con NRC (lo que se copia en Banner)
 *   drawFooter  → aviso honesto + fecha
 *
 * Los colores se leen de las custom properties CSS del tema activo, así la
 * imagen sale en claro u oscuro con los mismos tokens que la app.
 */

export interface ScheduleImageOptions {
  /** Título grande, ej. "Mi horario · Ciclo I 2027". */
  title: string
  /** Línea secundaria, ej. "Ingeniería en Sistemas · 5 cursos · 17 créditos". */
  subtitle?: string
}

// ---------------------------------------------------------------------------
// Medidas (en px CSS; se dibuja a SCALE× para que se vea nítido)
// ---------------------------------------------------------------------------
const SCALE = 2
const PAD = 40
const HEADER_H = 88
const GAP = 24
const TIME_COL_W = 56
const DAY_W = 220
const DAY_HEADER_H = 52
const PX_PER_HOUR = 64
const MIN_HOURS = 6
const TABLE_TITLE_H = 40
const TABLE_HEAD_H = 34
const TABLE_ROW_H = 40
const FOOTER_H = 44
const FONT_SANS = "Sora, 'Segoe UI', system-ui, sans-serif"
const FONT_MONO = "'Fira Code', ui-monospace, monospace"

const WEEKDAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes"]
const WEEKEND = ["Sábado", "Domingo"]
const DIA_CORTO: Record<string, string> = {
  Lunes: "Lun", Martes: "Mar", Miércoles: "Mié", Jueves: "Jue", Viernes: "Vie", Sábado: "Sáb", Domingo: "Dom",
}

// ---------------------------------------------------------------------------
// Paleta y utilidades de dibujo
// ---------------------------------------------------------------------------
interface Palette {
  background: string
  card: string
  muted: string
  foreground: string
  mutedForeground: string
  border: string
  warning: string
  warningBg: string
  success: string
  primary: string
  primaryForeground: string
}

function readCssVar(name: string, fallback: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback
}

function readPalette(): Palette {
  return {
    background: readCssVar("--background", "#ffffff"),
    card: readCssVar("--card", "#ffffff"),
    muted: readCssVar("--muted", "#f4f4f5"),
    foreground: readCssVar("--foreground", "#0a0a0a"),
    mutedForeground: readCssVar("--muted-foreground", "#71717a"),
    border: readCssVar("--border", "#e4e4e7"),
    warning: readCssVar("--warning", "#d97706"),
    warningBg: readCssVar("--warning-bg", "#fef3c7"),
    success: readCssVar("--success", "#15803d"),
    primary: readCssVar("--primary", "#ea0029"),
    primaryForeground: readCssVar("--primary-foreground", "#ffffff"),
  }
}

/** Las fuentes web se descargan bajo demanda: se piden y se espera, para
 * que el canvas no dibuje con la de respaldo. Sin red, se sigue igual. */
async function loadFonts(): Promise<void> {
  try {
    await Promise.all([
      document.fonts.load(`700 26px ${FONT_SANS}`),
      document.fonts.load(`600 14px ${FONT_SANS}`),
      document.fonts.load(`400 12px ${FONT_SANS}`),
      document.fonts.load(`600 12px ${FONT_MONO}`),
    ])
  } catch {
    // Seguir con la fuente de respaldo.
  }
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

/** Recorta `text` con "…" hasta que entre en `maxWidth`. */
function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let cut = text
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1)
  return `${cut.trimEnd()}…`
}

/** Parte `text` en líneas que entren en `maxWidth`, con "…" si sobra. */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let current = ""
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (!current || ctx.measureText(candidate).width <= maxWidth) current = candidate
    else {
      lines.push(current)
      current = word
    }
  }
  if (current) lines.push(current)
  if (lines.length <= maxLines) return lines.map((l) => ellipsize(ctx, l, maxWidth))
  const kept = lines.slice(0, maxLines)
  kept[maxLines - 1] = ellipsize(ctx, lines.slice(maxLines - 1).join(" "), maxWidth)
  return kept
}

function text(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  font: string,
  color: string,
  align: CanvasTextAlign = "left"
) {
  ctx.font = font
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = "top"
  ctx.fillText(value, x, y)
  ctx.textAlign = "left"
}

/** "4 h", "1 h 40 min", "50 min". */
function duracion(minutos: number): string {
  const h = Math.floor(minutos / 60)
  const m = minutos % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

// ---------------------------------------------------------------------------
// Modelo de la imagen (todo lo calculado, separado del dibujo)
// ---------------------------------------------------------------------------
interface Block {
  section: Seccion
  horario: BloqueHorario
  dia: string
  start: number
  end: number
}

interface Layout {
  days: string[]
  startHour: number
  endHour: number
  blocks: Block[]
  conflicts: Set<string>
  creditos: number
  minutosSemana: number
  width: number
  gridTop: number
  gridH: number
  tableTop: number
  height: number
  sections: Seccion[]
}

function buildLayout(sections: Seccion[]): Layout {
  const blocks: Block[] = sections.flatMap((section) =>
    section.horarios.map((h) => ({
      section,
      horario: h,
      dia: h.dia,
      start: toMinutes(h.horaInicio),
      end: toMinutes(h.horaFin),
    }))
  )
  // Lun–Vie siempre (es la semana que el estudiante reconoce); sábado y
  // domingo solo si hay clases: una columna vacía no comunica nada.
  const days = [...WEEKDAYS, ...WEEKEND.filter((d) => blocks.some((b) => b.dia === d))]

  // Rango de horas recortado a las clases reales (con un mínimo para que
  // un horario de 1 sola clase no quede como una tira).
  let startHour = blocks.length ? Math.min(...blocks.map((b) => Math.floor(b.start / 60))) : 7
  let endHour = blocks.length ? Math.max(...blocks.map((b) => Math.ceil(b.end / 60))) : 13
  if (endHour - startHour < MIN_HOURS) endHour = startHour + MIN_HOURS
  startHour = Math.max(0, startHour)
  endHour = Math.min(24, endHour)

  const width = PAD * 2 + TIME_COL_W + days.length * DAY_W
  const gridTop = PAD + HEADER_H + GAP
  const gridH = DAY_HEADER_H + (endHour - startHour) * PX_PER_HOUR
  const tableTop = gridTop + gridH + GAP
  const tableH = TABLE_TITLE_H + TABLE_HEAD_H + sections.length * TABLE_ROW_H + TABLE_ROW_H // + fila de total
  const height = tableTop + tableH + FOOTER_H + PAD / 2

  return {
    days,
    startHour,
    endHour,
    blocks,
    conflicts: conflictingNrcs(sections.filter((s) => s.horarios.length > 0)),
    creditos: sections.reduce((t, s) => t + s.creditos, 0),
    minutosSemana: blocks.reduce((t, b) => t + (b.end - b.start), 0),
    width,
    gridTop,
    gridH,
    tableTop,
    height,
    sections,
  }
}

// ---------------------------------------------------------------------------
// Partes de la imagen
// ---------------------------------------------------------------------------

function drawHeader(ctx: CanvasRenderingContext2D, p: Palette, L: Layout, options: ScheduleImageOptions) {
  // Marca
  roundedRect(ctx, PAD, PAD + 8, 52, 52, 12)
  ctx.fillStyle = p.primary
  ctx.fill()
  text(ctx, "SIHA", PAD + 26, PAD + 27, `700 13px ${FONT_SANS}`, p.primaryForeground, "center")

  // Título + subtítulo
  text(ctx, options.title, PAD + 68, PAD + 8, `700 26px ${FONT_SANS}`, p.foreground)
  if (options.subtitle) text(ctx, options.subtitle, PAD + 68, PAD + 44, `400 14px ${FONT_SANS}`, p.mutedForeground)

  // Métricas, alineadas a la derecha (de derecha a izquierda)
  const choques = L.conflicts.size
  const metricas = [
    { valor: String(L.sections.length), etiqueta: L.sections.length === 1 ? "curso" : "cursos" },
    { valor: String(L.creditos), etiqueta: "créditos" },
    { valor: duracion(L.minutosSemana).replace(" min", "m"), etiqueta: "por semana" },
    { valor: String(choques), etiqueta: choques === 1 ? "choque" : "choques", alerta: choques > 0 },
  ]
  const tileW = 112
  const tileH = 64
  let x = L.width - PAD - tileW
  for (const m of [...metricas].reverse()) {
    roundedRect(ctx, x, PAD + 2, tileW, tileH, 12)
    ctx.fillStyle = m.alerta ? p.warningBg : p.card
    ctx.fill()
    ctx.lineWidth = 1
    ctx.strokeStyle = m.alerta ? p.warning : p.border
    ctx.stroke()
    text(ctx, m.valor, x + 16, PAD + 13, `700 22px ${FONT_SANS}`, m.alerta ? p.warning : p.foreground)
    text(ctx, m.etiqueta, x + 16, PAD + 42, `400 12px ${FONT_SANS}`, m.alerta ? p.warning : p.mutedForeground)
    x -= tileW + 10
  }
}

function drawGrid(ctx: CanvasRenderingContext2D, p: Palette, L: Layout) {
  const frameX = PAD
  const frameW = L.width - PAD * 2
  const gridLeft = PAD + TIME_COL_W
  const hoursTop = L.gridTop + DAY_HEADER_H
  const bottom = L.gridTop + L.gridH

  // Marco
  roundedRect(ctx, frameX, L.gridTop, frameW, L.gridH, 16)
  ctx.fillStyle = p.card
  ctx.fill()
  ctx.lineWidth = 1
  ctx.strokeStyle = p.border
  ctx.stroke()

  ctx.save()
  roundedRect(ctx, frameX, L.gridTop, frameW, L.gridH, 16)
  ctx.clip()

  // Franja de encabezado de días
  ctx.fillStyle = p.muted
  ctx.globalAlpha = 0.5
  ctx.fillRect(frameX, L.gridTop, frameW, DAY_HEADER_H)
  ctx.globalAlpha = 1

  // Encabezados de día: nombre + cuántas clases ("Libre" si ninguna)
  L.days.forEach((dia, i) => {
    const x = gridLeft + i * DAY_W
    const clases = L.blocks.filter((b) => b.dia === dia).length
    text(ctx, dia, x + DAY_W / 2, L.gridTop + 10, `600 14px ${FONT_SANS}`, p.foreground, "center")
    text(
      ctx,
      clases === 0 ? "Libre" : `${clases} ${clases === 1 ? "clase" : "clases"}`,
      x + DAY_W / 2,
      L.gridTop + 30,
      `400 11px ${FONT_SANS}`,
      p.mutedForeground,
      "center"
    )
    // Separador vertical
    ctx.strokeStyle = p.border
    ctx.beginPath()
    ctx.moveTo(x + 0.5, L.gridTop)
    ctx.lineTo(x + 0.5, bottom)
    ctx.stroke()
  })
  ctx.beginPath()
  ctx.moveTo(frameX, hoursTop + 0.5)
  ctx.lineTo(frameX + frameW, hoursTop + 0.5)
  ctx.stroke()

  // Líneas de hora (sólidas) y de media hora (punteadas, más tenues)
  for (let h = L.startHour; h <= L.endHour; h++) {
    const y = hoursTop + (h - L.startHour) * PX_PER_HOUR
    if (h < L.endHour) {
      text(ctx, `${h}:00`, gridLeft - 10, y + 6, `500 11px ${FONT_SANS}`, p.mutedForeground, "right")
      ctx.save()
      ctx.globalAlpha = 0.35
      ctx.setLineDash([3, 4])
      ctx.strokeStyle = p.border
      ctx.beginPath()
      ctx.moveTo(gridLeft, y + PX_PER_HOUR / 2 + 0.5)
      ctx.lineTo(frameX + frameW, y + PX_PER_HOUR / 2 + 0.5)
      ctx.stroke()
      ctx.restore()
    }
    if (h > L.startHour && h < L.endHour) {
      ctx.save()
      ctx.globalAlpha = 0.7
      ctx.strokeStyle = p.border
      ctx.beginPath()
      ctx.moveTo(gridLeft, y + 0.5)
      ctx.lineTo(frameX + frameW, y + 0.5)
      ctx.stroke()
      ctx.restore()
    }
  }

  // Bloques (con carriles si dos clases se solapan)
  L.days.forEach((dia, dayIndex) => {
    const { placed, laneCount } = assignLanes(L.blocks.filter((b) => b.dia === dia))
    const laneW = DAY_W / laneCount
    for (const b of placed) {
      drawBlock(
        ctx,
        p,
        {
          x: gridLeft + dayIndex * DAY_W + b.lane * laneW + 6,
          y: hoursTop + ((b.start - L.startHour * 60) / 60) * PX_PER_HOUR + 3,
          w: laneW - 12,
          h: ((b.end - b.start) / 60) * PX_PER_HOUR - 6,
        },
        b,
        L.conflicts.has(b.section.nrc)
      )
    }
  })
  ctx.restore()
}

interface BlockLine {
  /** Orden de aparición (arriba → abajo). */
  order: number
  /** Prioridad: si no cabe todo, se dibujan primero las de menor número. */
  priority: number
  height: number
  draw: (x: number, y: number, w: number) => void
}

/**
 * Un bloque de clase. Contenido por PRIORIDAD (Tesler: el sistema decide
 * qué mostrar cuando el espacio no alcanza):
 *   1. hora      2. nombre (1ª línea)      3. código + duración
 *   4. aula      5. profesor                6. nombre (2ª y 3ª línea)
 * Todo fluye de arriba hacia abajo, en un solo grupo: código → nombre →
 * hora → profesor → aula. (Antes la hora y el aula iban ancladas al pie:
 * en clases largas eso dejaba un hueco grande en medio del bloque y la
 * información quedaba partida en dos — ley de proximidad.)
 */
function drawBlock(
  ctx: CanvasRenderingContext2D,
  p: Palette,
  box: { x: number; y: number; w: number; h: number },
  b: Block,
  inConflict: boolean
) {
  const area = resolverArea(b.section.codigoCurso)
  const accent = inConflict ? p.warning : readCssVar(area.colorVar, "#10b981")
  const tint = inConflict ? p.warningBg : readCssVar(`${area.colorVar}-bg`, "#ecfdf5")
  const radius = 10
  const padX = 14
  const padY = 9

  // Fondo + borde sutil + barra de acento a la izquierda
  roundedRect(ctx, box.x, box.y, box.w, box.h, radius)
  ctx.fillStyle = tint
  ctx.fill()
  ctx.save()
  ctx.globalAlpha = 0.45
  ctx.lineWidth = 1
  ctx.strokeStyle = accent
  ctx.stroke()
  ctx.restore()

  ctx.save()
  roundedRect(ctx, box.x, box.y, box.w, box.h, radius)
  ctx.clip()
  ctx.fillStyle = accent
  ctx.fillRect(box.x, box.y, 4, box.h)

  const textX = box.x + padX
  const textW = box.w - padX - 10
  const fontTitle = `700 14px ${FONT_SANS}`
  ctx.font = fontTitle
  const titleLines = wrapText(ctx, formatearTitulo(b.section.titulo), textW, 3)
  const profesor = formatearProfesor(b.section.profesor)

  const lines: BlockLine[] = [
    {
      order: 0,
      priority: 3,
      height: 20,
      draw: (x, y, w) => {
        const code = codigoVisible(b.section.codigoCurso)
        ctx.font = `600 11px ${FONT_MONO}`
        const cw = ctx.measureText(code).width + 12
        roundedRect(ctx, x, y, cw, 17, 5)
        ctx.save()
        ctx.globalAlpha = 0.16
        ctx.fillStyle = accent
        ctx.fill()
        ctx.restore()
        text(ctx, code, x + 6, y + 3, `600 11px ${FONT_MONO}`, p.foreground)
        const right = inConflict ? "Choque" : duracion(b.end - b.start)
        text(ctx, right, x + w, y + 3, `600 11px ${FONT_SANS}`, inConflict ? p.warning : p.mutedForeground, "right")
      },
    },
    ...titleLines.map((line, i) => ({
      order: 1 + i,
      priority: i === 0 ? 2 : 6,
      height: 18,
      draw: (x: number, y: number) => text(ctx, line, x, y, fontTitle, p.foreground),
    })),
    {
      order: 6,
      priority: 5,
      height: 17,
      draw: (x: number, y: number, w: number) => {
        ctx.font = `400 12px ${FONT_SANS}`
        text(ctx, ellipsize(ctx, profesor, w), x, y + 1, `400 12px ${FONT_SANS}`, p.mutedForeground)
      },
    },
    {
      order: 7,
      priority: 4,
      height: 16,
      draw: (x: number, y: number, w: number) => {
        const detalle = [b.horario.aula ? `Aula ${b.horario.aula}` : null, `NRC ${b.section.nrc}`]
          .filter(Boolean)
          .join(" · ")
        ctx.font = `400 11px ${FONT_SANS}`
        text(ctx, ellipsize(ctx, detalle, w), x, y, `400 11px ${FONT_SANS}`, p.mutedForeground)
      },
    },
    {
      // Un poco de aire arriba (4px) separa "qué curso" de "cuándo".
      order: 5,
      priority: 1,
      height: 22,
      draw: (x: number, y: number) =>
        text(ctx, `${b.horario.horaInicio} – ${b.horario.horaFin}`, x, y + 4, `600 13px ${FONT_MONO}`, p.foreground),
    },
  ]

  // Se eligen las líneas por prioridad mientras quepan…
  const available = box.h - padY * 2
  const chosen: BlockLine[] = []
  let used = 0
  for (const line of [...lines].sort((a, z) => a.priority - z.priority)) {
    if (used + line.height <= available) {
      chosen.push(line)
      used += line.height
    }
  }
  // …y se dibujan en su orden visual, de arriba hacia abajo.
  let y = box.y + padY
  for (const line of chosen.sort((a, z) => a.order - z.order)) {
    line.draw(textX, y, textW)
    y += line.height
  }
  ctx.restore()
}

/** Resumen "Jue 08:00–12:00 · Mar 13:00–15:00" de una sección. */
function horarioCorto(s: Seccion): string {
  if (s.horarios.length === 0) return "Horario sin publicar"
  return s.horarios.map((h) => `${DIA_CORTO[h.dia] ?? h.dia} ${h.horaInicio}–${h.horaFin}`).join(" · ")
}

function primerBloque(s: Seccion): number {
  const orden = [...WEEKDAYS, ...WEEKEND]
  if (s.horarios.length === 0) return Number.MAX_SAFE_INTEGER
  return Math.min(...s.horarios.map((h) => orden.indexOf(h.dia) * 24 * 60 + toMinutes(h.horaInicio)))
}

/**
 * Tabla de detalle: la semana responde "¿cuándo?"; la tabla responde
 * "¿qué matriculo?" — con el NRC a la vista, que es lo que se escribe en
 * Banner. Ordenada por día y hora, igual que se lee la semana.
 */
function drawTable(ctx: CanvasRenderingContext2D, p: Palette, L: Layout) {
  const x0 = PAD
  const w = L.width - PAD * 2
  text(ctx, "Detalle de cursos", x0, L.tableTop + 8, `700 16px ${FONT_SANS}`, p.foreground)

  const cols = [
    { titulo: "Curso", w: 0.31 },
    { titulo: "Profesor", w: 0.21 },
    { titulo: "Horario", w: 0.24 },
    { titulo: "Aula", w: 0.08 },
    { titulo: "NRC", w: 0.09 },
    { titulo: "Cr", w: 0.07, right: true },
  ]
  const colX: number[] = []
  let acc = x0 + 16
  for (const c of cols) {
    colX.push(acc)
    acc += c.w * (w - 32)
  }

  const headTop = L.tableTop + TABLE_TITLE_H
  const filas = [...L.sections].sort((a, z) => primerBloque(a) - primerBloque(z))
  const bodyH = TABLE_HEAD_H + (filas.length + 1) * TABLE_ROW_H

  roundedRect(ctx, x0, headTop, w, bodyH, 14)
  ctx.fillStyle = p.card
  ctx.fill()
  ctx.lineWidth = 1
  ctx.strokeStyle = p.border
  ctx.stroke()

  ctx.save()
  roundedRect(ctx, x0, headTop, w, bodyH, 14)
  ctx.clip()
  ctx.fillStyle = p.muted
  ctx.globalAlpha = 0.5
  ctx.fillRect(x0, headTop, w, TABLE_HEAD_H)
  ctx.globalAlpha = 1

  cols.forEach((c, i) => {
    const right = c.right ? colX[i] + c.w * (w - 32) - 8 : colX[i]
    text(ctx, c.titulo.toUpperCase(), right, headTop + 11, `600 11px ${FONT_SANS}`, p.mutedForeground, c.right ? "right" : "left")
  })

  filas.forEach((s, r) => {
    const y = headTop + TABLE_HEAD_H + r * TABLE_ROW_H
    const area = resolverArea(s.codigoCurso)
    const choca = L.conflicts.has(s.nrc)
    if (r > 0) {
      ctx.strokeStyle = p.border
      ctx.beginPath()
      ctx.moveTo(x0, y + 0.5)
      ctx.lineTo(x0 + w, y + 0.5)
      ctx.stroke()
    }
    const cy = y + 13
    const cw = (i: number) => cols[i].w * (w - 32) - 12

    // Curso: punto de área + código + nombre
    ctx.beginPath()
    ctx.arc(colX[0] + 4, cy + 7, 4, 0, Math.PI * 2)
    ctx.fillStyle = readCssVar(area.colorVar, "#10b981")
    ctx.fill()
    const codigo = codigoVisible(s.codigoCurso)
    ctx.font = `600 12px ${FONT_MONO}`
    const codigoW = ctx.measureText(codigo).width
    text(ctx, codigo, colX[0] + 16, cy, `600 12px ${FONT_MONO}`, p.mutedForeground)
    ctx.font = `600 13px ${FONT_SANS}`
    text(
      ctx,
      ellipsize(ctx, formatearTitulo(s.titulo), cw(0) - codigoW - 26),
      colX[0] + 26 + codigoW,
      cy - 1,
      `600 13px ${FONT_SANS}`,
      p.foreground
    )

    ctx.font = `400 12px ${FONT_SANS}`
    text(ctx, ellipsize(ctx, formatearProfesor(s.profesor), cw(1)), colX[1], cy, `400 12px ${FONT_SANS}`, p.foreground)
    ctx.font = `400 12px ${FONT_SANS}`
    text(
      ctx,
      ellipsize(ctx, horarioCorto(s), cw(2)),
      colX[2],
      cy,
      `400 12px ${FONT_SANS}`,
      choca ? p.warning : s.horarios.length === 0 ? p.mutedForeground : p.foreground
    )
    const aulas = [...new Set(s.horarios.map((h) => h.aula).filter(Boolean))].join(", ") || "—"
    ctx.font = `400 12px ${FONT_SANS}`
    text(ctx, ellipsize(ctx, aulas, cw(3)), colX[3], cy, `400 12px ${FONT_SANS}`, p.foreground)
    text(ctx, s.nrc, colX[4], cy, `600 12px ${FONT_MONO}`, p.foreground)
    text(ctx, String(s.creditos), colX[5] + cols[5].w * (w - 32) - 8, cy, `600 12px ${FONT_SANS}`, p.foreground, "right")
  })

  // Fila de total
  const ty = headTop + TABLE_HEAD_H + filas.length * TABLE_ROW_H
  ctx.fillStyle = p.muted
  ctx.globalAlpha = 0.5
  ctx.fillRect(x0, ty, w, TABLE_ROW_H)
  ctx.globalAlpha = 1
  text(
    ctx,
    `Total · ${duracion(L.minutosSemana)} de clase por semana`,
    colX[0],
    ty + 13,
    `600 12px ${FONT_SANS}`,
    p.foreground
  )
  text(
    ctx,
    `${L.creditos} créditos`,
    colX[5] + cols[5].w * (w - 32) - 8,
    ty + 13,
    `700 12px ${FONT_SANS}`,
    p.foreground,
    "right"
  )
  ctx.restore()
}

function drawFooter(ctx: CanvasRenderingContext2D, p: Palette, L: Layout) {
  const y = L.height - PAD / 2 - FOOTER_H + 16
  const fecha = new Intl.DateTimeFormat("es-CR", { dateStyle: "long" }).format(new Date())
  // Aviso honesto (PRODUCT.md): no insinuar que esto es la matrícula oficial.
  text(
    ctx,
    "Es una planificación: no reemplaza la matrícula oficial de la UNA.",
    PAD,
    y,
    `400 12px ${FONT_SANS}`,
    p.mutedForeground
  )
  text(ctx, `Generado con SIHA · ${fecha}`, L.width - PAD, y, `500 12px ${FONT_SANS}`, p.mutedForeground, "right")
}

// ---------------------------------------------------------------------------
// API pública
// ---------------------------------------------------------------------------

/** Dibuja el horario completo y devuelve el canvas (sin descargarlo). */
export async function renderScheduleImage(sections: Seccion[], options: ScheduleImageOptions): Promise<HTMLCanvasElement> {
  await loadFonts()
  const palette = readPalette()
  const layout = buildLayout(sections)

  const canvas = document.createElement("canvas")
  canvas.width = layout.width * SCALE
  canvas.height = layout.height * SCALE
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("El navegador no permite dibujar en canvas")
  ctx.scale(SCALE, SCALE)

  ctx.fillStyle = palette.background
  ctx.fillRect(0, 0, layout.width, layout.height)

  drawHeader(ctx, palette, layout, options)
  drawGrid(ctx, palette, layout)
  drawTable(ctx, palette, layout)
  drawFooter(ctx, palette, layout)
  return canvas
}

/** Dibuja el horario y lo descarga como archivo PNG. */
export async function downloadScheduleImage(
  sections: Seccion[],
  options: ScheduleImageOptions & { fileName: string }
): Promise<void> {
  const canvas = await renderScheduleImage(sections, options)
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("No se pudo generar la imagen"))), "image/png")
  )
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = options.fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Se libera después: algunos navegadores leen la URL de forma diferida.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
