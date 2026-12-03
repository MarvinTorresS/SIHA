import { CheckCircle2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { MisCursosViewModel } from "@/hooks/useMisCursos"

/** Botón "Confirmar matrícula (N)": el mismo en el header (celular) y al
 * final del panel del horario (escritorio). */
export function ConfirmarMatriculaButton({
  vm,
  className,
  size = "sm",
}: {
  vm: MisCursosViewModel
  className?: string
  size?: "sm" | "default"
}) {
  const { pendientes, puedeConfirmar, confirmando, confirmar } = vm.matricula
  return (
    <Button
      size={size}
      className={`gap-1.5 ${className ?? ""}`}
      disabled={!puedeConfirmar}
      onClick={confirmar}
      // Un botón deshabilitado sin explicación obliga a adivinar por qué.
      title={pendientes === 0 ? "Agregá al menos un curso a tu horario" : undefined}
    >
      <CheckCircle2 className="size-4" />
      {confirmando ? "Confirmando..." : `Confirmar matrícula${pendientes > 0 ? ` (${pendientes})` : ""}`}
    </Button>
  )
}
