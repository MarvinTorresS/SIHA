import { useQuery } from "@tanstack/react-query"
import { authService } from "@/services/auth.service"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { normalizarIdentificacion, tipoIdentificacion } from "@/lib/identificacion"
import type { IdentidadEncontrada } from "@/types/auth"

/**
 * Lo que el formulario necesita saber de la consulta, sin detalles HTTP:
 * - "inactiva": todavía no hay una identificación completa que consultar.
 * - "buscando" / "encontrada" / "no_encontrada".
 * - "no_disponible": cualquier error (GoMeta caído, límite de consultas,
 *   servidor mal configurado): el formulario pide escribir el nombre.
 */
export type EstadoConsultaIdentidad =
  | { estado: "inactiva" }
  | { estado: "buscando" }
  | { estado: "encontrada"; persona: IdentidadEncontrada }
  | { estado: "no_encontrada" }
  | { estado: "no_disponible" }

/** Espera tras la última tecla. Evita consultar una cédula "de paso" mientras
 * se escribe un DIMEX (sus primeros 9 dígitos ya parecen una cédula). */
const ESPERA_MS = 500

export function useConsultaIdentidad(identificacionEscrita: string): EstadoConsultaIdentidad {
  const identificacion = normalizarIdentificacion(useDebouncedValue(identificacionEscrita, ESPERA_MS))
  const valida = tipoIdentificacion(identificacion) !== null

  const consulta = useQuery({
    queryKey: ["identidad", identificacion],
    queryFn: () => authService.consultarIdentidad(identificacion),
    enabled: valida,
    // Un nombre no cambia mientras se llena el formulario: una consulta por
    // identificación alcanza (también ahorra la cuota compartida de GoMeta).
    staleTime: Infinity,
    retry: false,
  })

  // Mientras corre la espera, lo escrito ya cambió pero lo consultado no:
  // sin esto se seguiría mostrando el nombre de la identificación ANTERIOR.
  const escrita = normalizarIdentificacion(identificacionEscrita)
  if (escrita !== identificacion) {
    return tipoIdentificacion(escrita) ? { estado: "buscando" } : { estado: "inactiva" }
  }

  if (!valida) return { estado: "inactiva" }
  if (consulta.isPending) return { estado: "buscando" }
  if (consulta.data) {
    return consulta.data.encontrado
      ? { estado: "encontrada", persona: consulta.data }
      : { estado: "no_encontrada" }
  }
  // Ya no hace falta mirar el código HTTP: "no está" llega como dato (200),
  // así que cualquier error es "no se pudo consultar".
  return { estado: "no_disponible" }
}
