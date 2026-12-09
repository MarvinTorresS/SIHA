import { useState } from "react"
import { CheckCircle2, Loader2 } from "lucide-react"
import { Link, Navigate, useNavigate } from "react-router-dom"
import { useAuthStore } from "@/store/authStore"
import { useConsultaIdentidad, type EstadoConsultaIdentidad } from "@/hooks/useConsultaIdentidad"
import { ApiError } from "@/services/api"
import { CARRERAS } from "@/types/academico"
import type { CarreraSigla } from "@/types/academico"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PasswordInput } from "@/components/ui/password-input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

export function RegistroPage() {
  const usuario = useAuthStore((s) => s.usuario)
  const registrar = useAuthStore((s) => s.registrar)
  const navigate = useNavigate()

  const [identificacion, setIdentificacion] = useState("")
  // null = la persona no tocó el nombre: se usa el que trajo la consulta.
  const [nombreManual, setNombreManual] = useState<string | null>(null)
  const [correo, setCorreo] = useState("")
  const [password, setPassword] = useState("")
  const [carreraSigla, setCarreraSigla] = useState<CarreraSigla>("isi")
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  // El nombre se DERIVA (no se copia con un efecto): mientras no se edite,
  // es el encontrado por la cédula; al editarlo, manda lo escrito.
  const consulta = useConsultaIdentidad(identificacion)
  const nombreEncontrado = consulta.estado === "encontrada" ? consulta.persona.nombre : null
  const nombre = nombreManual ?? nombreEncontrado ?? ""

  // "/" redirige a la primera pantalla que corresponda al rol (App.tsx).
  if (usuario) return <Navigate to="/" replace />

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    if (password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres")
      return
    }

    setEnviando(true)
    try {
      await registrar({ identificacion, nombre, correo, password, carreraSigla })
      navigate("/", { replace: true })
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "No se pudo conectar con la API. ¿Está corriendo en localhost:3000?"
      )
    } finally {
      setEnviando(false)
    }
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <p className="text-sm font-semibold mb-2">Sistema de Itinerarios y Horarios Académicos</p>
          <CardTitle>Crear cuenta</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="identificacion">Identificación</Label>
              <Input
                id="identificacion"
                value={identificacion}
                onChange={(e) => setIdentificacion(e.target.value)}
                autoComplete="username"
                inputMode="numeric"
                placeholder="Cédula (9 dígitos) o DIMEX"
                required
              />
              <EstadoIdentidad consulta={consulta} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="nombre">Nombre completo</Label>
              <Input
                id="nombre"
                value={nombre}
                onChange={(e) => setNombreManual(e.target.value)}
                autoComplete="name"
                required
              />
              {/* Si editó el nombre y difiere del registro, se le ofrece
                  volver al encontrado con un toque (reconocer > recordar). */}
              {nombreManual !== null && nombreEncontrado && nombreManual !== nombreEncontrado && (
                <button
                  type="button"
                  onClick={() => setNombreManual(null)}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Usar «{nombreEncontrado}»
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="correo">Correo institucional</Label>
              <Input
                id="correo"
                type="email"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                autoComplete="email"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="carrera">Carrera</Label>
              <Select
                value={carreraSigla}
                onValueChange={(v) => setCarreraSigla(v as CarreraSigla)}
              >
                <SelectTrigger id="carrera" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CARRERAS.map((carrera) => (
                    <SelectItem key={carrera.sigla} value={carrera.sigla}>
                      {carrera.nombre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Contraseña</Label>
              <PasswordInput
                id="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                required
              />
              <p className="text-xs text-muted-foreground">Mínimo 8 caracteres.</p>
            </div>

            <Button type="submit" className="w-full" disabled={enviando}>
              {enviando ? "Creando cuenta..." : "Crear cuenta"}
            </Button>

            <p className="text-center text-sm text-muted-foreground">
              ¿Ya tenés cuenta?{" "}
              <Link to="/login" className="font-medium text-primary hover:underline">
                Iniciá sesión
              </Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </main>
  )
}

/**
 * Mensaje bajo la identificación según la consulta del nombre. aria-live:
 * quien usa lector de pantalla también se entera de que el nombre se llenó.
 */
function EstadoIdentidad({ consulta }: { consulta: EstadoConsultaIdentidad }) {
  const base = "flex items-center gap-1.5 text-xs"
  return (
    <p aria-live="polite" className={consulta.estado === "encontrada" ? `${base} text-success` : `${base} text-muted-foreground`}>
      {consulta.estado === "buscando" && (
        <>
          <Loader2 className="size-3.5 animate-spin" />
          Buscando tu nombre…
        </>
      )}
      {consulta.estado === "encontrada" && (
        <>
          <CheckCircle2 className="size-3.5" />
          Encontramos tu nombre. Revisá que esté correcto.
        </>
      )}
      {consulta.estado === "no_encontrada" && "No encontramos esa identificación: escribí tu nombre."}
      {consulta.estado === "no_disponible" && "No pudimos consultar tu nombre en este momento: escribilo."}
      {consulta.estado === "inactiva" &&
        "Tu identificación y contraseña de SIHA son independientes de tus credenciales de Banner."}
    </p>
  )
}
