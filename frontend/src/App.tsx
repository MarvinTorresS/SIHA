import { useEffect } from "react"
import { BrowserRouter, Routes, Route, Navigate, Outlet } from "react-router-dom"

import { AppShell } from "@/components/layout/AppShell"
import { DashboardPage } from "@/pages/DashboardPage"
import { HorarioPage } from "@/pages/HorarioPage"
import { MallaPage } from "@/pages/MallaPage"
import { MisCursosPage } from "@/pages/MisCursosPage"
import { LoginPage } from "@/pages/LoginPage"
import { RegistroPage } from "@/pages/RegistroPage"
import { UsuariosPage } from "@/pages/admin/UsuariosPage"
import { DocenciaPage } from "@/pages/DocenciaPage"
import { ACCESO, rutaInicial } from "@/components/layout/navigation"
import { puedeAcceder, type Acceso } from "@/lib/permisos"
import { useAuthStore } from "@/store/authStore"
import { Skeleton } from "@/components/ui/skeleton"
import { TooltipProvider } from "@/components/ui/tooltip"
import { Toaster } from "@/components/ui/sonner"

/**
 * Envuelve las rutas autenticadas: intenta hidratar la sesión desde el
 * token guardado (una sola vez, al montar) y redirige a /login si no
 * hay sesión después de intentarlo. Solo pregunta "¿quién sos?"; "¿podés
 * ver esto?" lo responde RequireAcceso, ruta por ruta.
 */
function RequireAuth() {
  const usuario = useAuthStore((s) => s.usuario)
  const isHydrating = useAuthStore((s) => s.isHydrating)
  const hidratar = useAuthStore((s) => s.hidratar)

  useEffect(() => {
    hidratar()
    // Se hidrata una sola vez al montar -- hidratar() es estable (viene de Zustand).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (isHydrating) {
    return (
      <main className="flex min-h-svh items-center justify-center">
        <Skeleton className="h-8 w-48" />
      </main>
    )
  }

  if (!usuario) return <Navigate to="/login" replace />

  return <Outlet />
}

/**
 * Guarda por permiso. Quien pide una pantalla que no le corresponde va a
 * SU primera pantalla (rutaInicial), no a un error: un profesor que abre
 * "/" cae en sus secciones y la cuenta SIHA-ADMIN, en Usuarios.
 *
 * Es comodidad, no seguridad: la API vuelve a revisar el permiso en cada
 * request (requirePermission). Sin esta guarda, la pantalla solo
 * mostraría errores 403.
 */
function RequireAcceso({ acceso }: { acceso: Acceso }) {
  const rol = useAuthStore((s) => s.usuario?.rol)
  const tieneEstudiante = useAuthStore((s) => s.estudiante !== null)

  if (!puedeAcceder(acceso, rol, tieneEstudiante)) {
    return <Navigate to={rutaInicial(rol, tieneEstudiante)} replace />
  }
  return <Outlet />
}

function App() {
  return (
    <TooltipProvider>
      <Toaster position="bottom-right" />
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/registro" element={<RegistroPage />} />

          <Route element={<RequireAuth />}>
            <Route element={<AppShell />}>
              <Route element={<RequireAcceso acceso={ACCESO.planificar} />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/horario" element={<HorarioPage />} />
                <Route path="/malla" element={<MallaPage />} />
                <Route path="/mis-cursos" element={<MisCursosPage />} />
              </Route>
              <Route element={<RequireAcceso acceso={ACCESO.docencia} />}>
                <Route path="/docencia" element={<DocenciaPage />} />
              </Route>
              <Route element={<RequireAcceso acceso={ACCESO.administrar} />}>
                <Route path="/admin/usuarios" element={<UsuariosPage />} />
              </Route>
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  )
}

export default App
