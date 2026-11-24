import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { CircleAlert, MailCheck } from "lucide-react"
import { authService } from "@/services/auth.service"
import { ApiError } from "@/services/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

type Resultado = { tipo: "enviado"; mensaje: string } | { tipo: "error"; mensaje: string }

/**
 * Pide el enlace para restablecer la contraseña. El backend responde 202 con
 * el mismo mensaje exista o no el correo, así que la pantalla tampoco lo
 * distingue: siempre muestra el mensaje del servidor.
 */
export function ForgotPasswordPage() {
  const [correo, setCorreo] = useState("")
  const [enviando, setEnviando] = useState(false)
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const mensajeRef = useRef<HTMLDivElement>(null)

  // Lleva el foco al mensaje cuando aparece, para que lectores de pantalla y
  // teclado lo encuentren sin buscarlo.
  useEffect(() => {
    if (resultado) mensajeRef.current?.focus()
  }, [resultado])

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setResultado(null)
    setEnviando(true)
    try {
      const { message } = await authService.forgotPassword(correo)
      setResultado({ tipo: "enviado", mensaje: message })
    } catch (err) {
      setResultado({
        tipo: "error",
        mensaje:
          err instanceof ApiError
            ? err.message
            : "No se pudo conectar con la API. ¿Está corriendo en localhost:3000?",
      })
    } finally {
      setEnviando(false)
    }
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <p className="text-sm font-semibold mb-2">Sistema de Itinerarios y Horarios Académicos</p>
          <CardTitle>Restablecer contraseña</CardTitle>
        </CardHeader>
        <CardContent>
          {resultado?.tipo === "enviado" ? (
            <div className="space-y-4">
              <Alert variant="success" ref={mensajeRef} tabIndex={-1} className="outline-none">
                <MailCheck aria-hidden="true" />
                <AlertTitle>Revisá tu correo</AlertTitle>
                <AlertDescription>
                  <p>{resultado.mensaje}</p>
                  <p>
                    Si no lo ves en unos minutos, buscalo en la carpeta de spam o correo no
                    deseado. El enlace dura 30 minutos.
                  </p>
                </AlertDescription>
              </Alert>

              <Button asChild className="w-full">
                <Link to="/login">Volver a iniciar sesión</Link>
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => setResultado(null)}
              >
                Enviar otro enlace
              </Button>
            </div>
          ) : (
            <form onSubmit={onSubmit} className="space-y-4">
              {resultado?.tipo === "error" && (
                <Alert variant="destructive" ref={mensajeRef} tabIndex={-1} className="outline-none">
                  <CircleAlert aria-hidden="true" />
                  <AlertDescription>{resultado.mensaje}</AlertDescription>
                </Alert>
              )}

              <p className="text-sm text-muted-foreground">
                Escribí el correo con el que te registraste en SIHA y te enviamos un enlace para
                elegir una contraseña nueva.
              </p>

              <div className="space-y-1.5">
                <Label htmlFor="correo">Correo</Label>
                <Input
                  id="correo"
                  type="email"
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                  autoComplete="email"
                  required
                  autoFocus
                />
              </div>

              <Button type="submit" className="w-full" disabled={enviando}>
                {enviando ? "Enviando..." : "Enviar enlace"}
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
