import { api } from "./api"
import type {
  IdentidadResponse,
  RegistroRequest,
  LoginRequest,
  SesionResponse,
  MeResponse,
} from "@/types/auth"

export const authService = {
  /** POST /api/auth/registro */
  registrar(datos: RegistroRequest) {
    return api.post<SesionResponse>("/auth/registro", datos)
  },
  /** POST /api/auth/login */
  login(datos: LoginRequest) {
    return api.post<SesionResponse>("/auth/login", datos)
  },
  /** GET /api/auth/me -- hidrata la sesión desde el token guardado. */
  me() {
    return api.get<MeResponse>("/auth/me")
  },
  /**
   * GET /api/identidad/:identificacion -- nombre de la persona para
   * autocompletar el registro ({ encontrado: false } si no existe). Los
   * errores (429/503/red) llegan como ApiError: el formulario sigue
   * funcionando con el nombre escrito a mano.
   */
  consultarIdentidad(identificacion: string) {
    return api.get<IdentidadResponse>(`/identidad/${encodeURIComponent(identificacion)}`)
  },
}
