import { useAuthStore } from "@/store/authStore"
import { navegacionPara, type NavItem } from "@/components/layout/navigation"

/** Destinos del menú para quien inició sesión (sidebar y barra inferior). */
export function useNavegacion(): NavItem[] {
  const rol = useAuthStore((s) => s.usuario?.rol)
  const tieneEstudiante = useAuthStore((s) => s.estudiante !== null)
  return navegacionPara(rol, tieneEstudiante)
}
