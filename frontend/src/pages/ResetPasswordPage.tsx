import { useEffect, useRef, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { CircleAlert } from "lucide-react"
import { authService } from "@/services/auth.service"
import { ApiError } from "@/services/api"
import { useAuthStore } from "@/store/authStore"
import { Button } from "@/components/ui/button"
import { PasswordInput } from "@/components/ui/password-input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

const MIN_CARACTERES = 8
/** Mensaje del backend para token inexistente, usado o expirado (400). */
const MENSAJE_ENLACE_INVALIDO = "El enlace no es válido o expiró"

/**
 * Lee el token del fragmento (#token=...). El fragmento nunca viaja al
 * servidor ni queda en logs de acceso; por eso el correo lo pone ahí y no en
 * la query string. Lectura pura: apta para el inicializador de useState.
 */
function leerTokenDelFragmento(): string | null {
  const params = new URLSearchParams(window.location.hash.slice(1))
  const token = params.get("token")
  return token && token.trim() !== "" ? token : null
}

/**
 * Elige la contraseña nueva con el token del enlace. El token vive SOLO en el
 * estado de este componente: no se loguea ni se guarda en ningún lado.
 */
export function ResetPasswordPage() {
  const navigate = useNavigate()
  const haySesion = useAuthStore((s) => s.estudiante !== null)
  const logout = useAuthStore((s) => s.logout)

  const [token] = useState(leerTokenDelFragmento)
  const [password, setPassword] = useState("")
  const [confirmacion, setConfirmacion] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [enlaceInvalido, setEnlaceInvalido] = useState(token === null)
  const [enviando, setEnviando] = useState(false)
  const mensajeRef = useRef<HTMLDivElement>(null)

  // Saca el token de la barra de direcciones y del historial. Idempotente:
  // en StrictMode el efecto corre dos veces y la segunda no encuentra hash.
  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search
      )
    }
  }, [])

  useEffect(() => {
    if (error || enlaceInvalido) mensajeRef.current?.focus()
  }, [error, enlaceInvalido])

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    // Validación mínima en el cliente; las demás reglas (ej. el máximo en
    // bytes) las decide el servidor y se muestra su mensaje.
    if (password === "" || confirmacion === "") {
      setError("Completá los dos campos.")
      return
    }
    if ([...password].length < MIN_CARACTERES) {
      setError(`La contraseña debe tener al menos ${MIN_CARACTERES} caracteres.`)
      return
    }
    if (password !== confirmacion) {
      setError("Las contraseñas no coinciden.")
      return
    }
    if (!token) return

    setEnviando(true)
    try {
      await authService.resetPassword(token, password)
      // El backend ya revocó todas las sesiones: se limpia la local si había.
      if (haySesion) logout()
      toast.success("Contraseña actualizada. Iniciá sesión con la nueva.")
      navigate("/login", { replace: true })
    } catch (err) {
      if (err instanceof ApiError && err.status === 400 && err.message.startsWith(MENSAJE_ENLACE_INVALIDO)) {
        setEnlaceInvalido(true)
      } else {
        setError(
          err instanceof ApiError
            ? err.message
            : "No se pudo conectar con la API. ¿Está corriendo en localhost:3000?"
        )
      }
    } finally {
      setEnviando(false)
    }
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <p className="text-sm font-semibold mb-2">Sistema de Itinerarios y Horarios Académicos</p>
          <CardTitle>{enlaceInvalido ? "Enlace no válido" : "Elegí una contraseña nueva"}</CardTitle>
        </CardHeader>
        <CardContent>
          {enlaceInvalido ? (
            <div className="space-y-4">
              <Alert variant="destructive" ref={mensajeRef} tabIndex={-1} className="outline-none">
                <CircleAlert aria-hidden="true" />
                <AlertTitle>No pudimos usar este enlace</AlertTitle>
                <AlertDescription>
                  <p>
                    {token === null
                      ? "El enlace está incompleto. Abrilo directamente desde el correo o pedí uno nuevo."
                      : "El enlace no es válido o expiró. Los enlaces duran 30 minutos y sirven una sola vez."}
                  </p>
                </AlertDescription>
              </Alert>
              <Button asChild className="w-full">
                <Link to="/olvide-mi-contrasena">Pedir un enlace nuevo</Link>
              </Button>
              <p className="text-center text-sm text-muted-foreground">
                <Link to="/login" className="font-medium text-primary hover:underline">
                  Volver a iniciar sesión
                </Link>
              </p>
            </div>
          ) : (
            <form onSubmit={onSubmit} className="space-y-4" noValidate>
              {error && (
                <Alert variant="destructive" ref={mensajeRef} tabIndex={-1} className="outline-none">
                  <CircleAlert aria-hidden="true" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="password">Contraseña nueva</Label>
                <PasswordInput
                  id="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  aria-describedby="password-ayuda"
                  required
                  autoFocus
                />
                <p id="password-ayuda" className="text-xs text-muted-foreground">
                  Al menos {MIN_CARACTERES} caracteres. Al cambiarla se cierran todas tus sesiones
                  abiertas.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirmacion">Repetí la contraseña</Label>
                <PasswordInput
                  id="confirmacion"
                  value={confirmacion}
                  onChange={(e) => setConfirmacion(e.target.value)}
                  autoComplete="new-password"
                  required
                />
              </div>

              <Button type="submit" className="w-full" disabled={enviando}>
                {enviando ? "Guardando..." : "Guardar contraseña"}
              </Button>

              <p className="text-center text-sm text-muted-foreground">
                <Link to="/login" className="font-medium text-primary hover:underline">
                  Volver a iniciar sesión
                </Link>
              </p>
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  )
}
