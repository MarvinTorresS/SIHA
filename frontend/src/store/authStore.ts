import { create } from "zustand"
import { toast } from "sonner"
import type { Estudiante } from "@/types/academico"
import type { LoginRequest, RegistroRequest, Sesion, Usuario } from "@/types/auth"
import { authService } from "@/services/auth.service"
import { TOKEN_STORAGE_KEY, setOnUnauthorized } from "@/services/api"
import { useCarreraStore } from "@/store/carreraStore"

interface AuthState {
  /** Quién inició sesión (con su rol). */
  usuario: Usuario | null
  /** Perfil académico; null si la cuenta no tiene (ej. un profesor). */
  estudiante: Estudiante | null
  isAuthenticated: boolean
  /** true mientras se intenta hidratar la sesión desde el token guardado al arrancar la app. */
  isHydrating: boolean
  login: (datos: LoginRequest) => Promise<void>
  registrar: (datos: RegistroRequest) => Promise<void>
  logout: () => void
  /** Intenta restaurar la sesión desde localStorage -- se llama una vez al montar RequireAuth. */
  hidratar: () => Promise<void>
}

const SIN_SESION = { usuario: null, estudiante: null, isAuthenticated: false } as const

/** Un solo lugar que traduce una sesión de la API al estado del store
 * (antes se repetía en login, registro e hidratación). */
function aplicarSesion(sesion: Sesion) {
  if (sesion.estudiante) {
    useCarreraStore.getState().setCarreraSeleccionada(sesion.estudiante.carrera.sigla)
  }
  return { usuario: sesion.usuario, estudiante: sesion.estudiante, isAuthenticated: true }
}

export const useAuthStore = create<AuthState>((set) => ({
  ...SIN_SESION,
  isHydrating: true,

  login: async (datos) => {
    const sesion = await authService.login(datos)
    localStorage.setItem(TOKEN_STORAGE_KEY, sesion.token)
    set(aplicarSesion(sesion))
  },

  registrar: async (datos) => {
    const sesion = await authService.registrar(datos)
    localStorage.setItem(TOKEN_STORAGE_KEY, sesion.token)
    set(aplicarSesion(sesion))
  },

  logout: () => {
    localStorage.removeItem(TOKEN_STORAGE_KEY)
    set(SIN_SESION)
  },

  hidratar: async () => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) {
      set({ isHydrating: false })
      return
    }
    try {
      set({ ...aplicarSesion(await authService.me()), isHydrating: false })
    } catch {
      // Token vencido, inválido o con el formato anterior a V12: se limpia
      // y la persona vuelve a iniciar sesión (una sola vez).
      localStorage.removeItem(TOKEN_STORAGE_KEY)
      set({ ...SIN_SESION, isHydrating: false })
    }
  },
}))

/**
 * Sesión revocada en pleno uso (401 con token): se cierra la sesión y se
 * explica por qué. Sin esto la persona quedaba en una pantalla que fallaba
 * sin decir nada hasta recargar. El toast solo sale si había sesión
 * abierta: durante la hidratación inicial el catch de hidratar() ya limpia.
 */
setOnUnauthorized(() => {
  const { isAuthenticated, logout } = useAuthStore.getState()
  if (!isAuthenticated) return
  logout()
  toast.info("Tu sesión venció", { description: "Volvé a iniciar sesión para continuar." })
})
