import { useState } from "react"
import { Download, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { downloadScheduleImage, type ScheduleImageOptions } from "@/lib/schedule/scheduleImage"
import type { Seccion } from "@/types/seccion"

interface DownloadScheduleButtonProps extends ScheduleImageOptions {
  sections: Seccion[]
  fileName: string
  /** Texto corto ("PNG") para espacios angostos como la semana compacta. */
  compact?: boolean
  className?: string
}

/**
 * Botón reutilizable de "Descargar horario en PNG" (Mis Cursos y Mi
 * Horario). Solo maneja el estado del botón y los errores; el dibujo vive
 * en lib/schedule/scheduleImage.ts, que no sabe nada de React.
 */
export function DownloadScheduleButton({
  sections,
  fileName,
  title,
  subtitle,
  compact = false,
  className,
}: DownloadScheduleButtonProps) {
  const [isExporting, setIsExporting] = useState(false)

  async function handleClick() {
    setIsExporting(true)
    try {
      await downloadScheduleImage(sections, { title, subtitle, fileName })
    } catch (err) {
      console.error("Error al exportar el horario", err)
      toast.error("No se pudo generar la imagen del horario. Intenta de nuevo.")
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={handleClick}
      disabled={isExporting || sections.length === 0}
      aria-label="Descargar horario en PNG"
      className={`max-md:h-10 ${className ?? ""}`}
    >
      {isExporting ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
      {compact ? "PNG" : "Descargar PNG"}
    </Button>
  )
}
