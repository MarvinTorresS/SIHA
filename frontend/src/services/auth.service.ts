import { api } from "./api"
import type {
  RegistroRequest,
  LoginRequest,
  SesionResponse,
  MeResponse,
  ForgotPasswordRequest,
  ResetPasswordRequest,
  MessageResponse,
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
   * POST /api/auth/password/forgot -- 202 siempre que el correo venga (exista
   * o no); 429 por rate limit; 503 si la función no está disponible.
   */
  forgotPassword(correo: string) {
    const body: ForgotPasswordRequest = { correo }
    return api.post<MessageResponse>("/auth/password/forgot", body)
  },
  /**
   * POST /api/auth/password/reset -- 200 si se cambió; 400 con el mensaje de
   * validación o de enlace inválido/expirado; 429; 503. El backend revoca
   * todas las sesiones abiertas al cambiar la contraseña.
   */
  resetPassword(token: string, password: string) {
    const body: ResetPasswordRequest = { token, password }
    return api.post<MessageResponse>("/auth/password/reset", body)
  },
}
