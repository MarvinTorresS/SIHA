# SIHA — Sistema de Itinerarios y Horarios Académicos

**Planificador de carrera y horario para estudiantes de la Universidad Nacional (UNA), Campus Coto.**
Detecta choques de horario y prerrequisitos pendientes **antes** de la matrícula y muestra el avance real en la malla curricular.

🌐 **En producción:** [siha.registrocr.com](https://siha.registrocr.com)

> Proyecto personal, independiente de cualquier curso. Lo diseñé, lo construí y lo opero de punta a punta: requisitos, arquitectura, datos, backend, frontend, despliegue y monitoreo.

<!--
## Capturas

Agrega 2 o 3 imágenes en docs/screenshots/ y quita este comentario:

| Malla curricular | Horario sin choques |
|---|---|
| ![Malla](docs/screenshots/malla.png) | ![Horario](docs/screenshots/horario.png) |
-->

---

## El problema

El sistema institucional de matrícula no le avisa al estudiante, por adelantado, si su horario tiene choques o si le falta un prerrequisito. Tampoco le muestra con claridad dónde está parado en su carrera. Un error ahí cuesta un cupo o un ciclo perdido.

SIHA resuelve las dos cosas en un solo lugar, para **5 carreras** del Campus Coto: Ingeniería en Sistemas, Ciencia de Datos, Topografía, Enseñanza del Inglés y Administración.

## Funcionalidades

**Para estudiantes**
- **Malla curricular interactiva:** cursos aprobados, en curso y pendientes, con resaltado de prerrequisitos.
- **Armado de horario con validación automática de choques** contra la oferta real de secciones.
- **Elegibilidad por prerrequisitos:** solo un curso *aprobado* cumple un prerrequisito; *cursando* nunca.
- **Multi-período:** varios ciclos activos a la vez (I, II y verano).
- **PWA instalable**, con modo claro y oscuro, adaptada a celular, tablet y escritorio.

**Para docentes y administración**
- Módulo de docencia: agenda y planificación de evaluaciones por sección.
- Gestión de usuarios y roles, con bitácora de auditoría de cambios de rol.

## Arquitectura

```mermaid
flowchart LR
    subgraph Fuentes
        B[API de Banner SSB]
        X[Excel de planes de estudio]
    end
    subgraph ETL["ETL en Python (GitHub Actions, diario)"]
        E[run_etl.py]
    end
    DB[(PostgreSQL)]
    API[API REST<br/>Node.js + Express + Prisma]
    FE[Frontend React PWA]
    T[Bot de Telegram]

    B --> E
    X --> E
    E --> DB
    E -. avisos .-> T
    DB <--> API
    API <--> FE
```

- **ETL:** consume Banner y el plan de estudios, normaliza los datos y los carga en PostgreSQL. Cada período se procesa en su propia transacción.
- **API:** arquitectura en capas (`routes → services → Prisma`), autenticación JWT, autorización por rol y errores de dominio traducidos a códigos HTTP.
- **Frontend:** funciones puras en `lib/`, hooks como fachada, estado del servidor con TanStack Query y estado de UI con Zustand.

## Stack

| Capa | Tecnologías |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, shadcn/ui (Radix), TanStack Query, Zustand, React Router, PWA |
| Backend | Node.js, Express 5, TypeScript, Prisma 6, JWT, bcrypt, Nodemailer |
| Base de datos | PostgreSQL, migraciones SQL versionadas |
| Datos e integración | Python, API de Banner SSB, openpyxl, pytest |
| Infraestructura | GitHub Actions (cron diario), Docker, despliegue continuo desde `main` |
| Calidad | Vitest, Supertest (integración contra BD real), pytest, oxlint |

## Decisiones técnicas destacadas

- **Marcar secciones como "agotada" en vez de borrarlas.** Al abrir la matrícula, Banner deja de mostrar las secciones llenas, y el ETL las estaba eliminando sin dar ningún error. Ahora se marcan, y una regla de "0 secciones" evita que un Banner vacío apague un período.
- **Migraciones SQL versionadas en vez de Prisma Migrate,** con Prisma 6 para evitar los Driver Adapters obligatorios de Prisma 7. Las migraciones se aplican en producción antes de desplegar el código que las usa.
- **Inscripción por lote con transacciones:** si un curso del lote falla, no se confirma ninguno.
- **Recuperación de contraseña segura:** tokens de un solo uso y versión de sesión para invalidar sesiones anteriores.
- **Operación responsable:** monitoreo del ETL por Telegram (sin datos de estudiantes), rate limiting en la API y secretos separados por entorno.

## Estructura del repositorio

```
SIHA/
├── api/              # API REST (Express + Prisma + TypeScript)
├── frontend/         # Aplicación React (PWA)
├── data-extractor/   # ETL en Python: Banner + plan de estudios → PostgreSQL
├── database/         # Migraciones SQL versionadas y correcciones de datos
└── .github/workflows # ETL automatizado (cron diario)
```

## Ejecutar en local

**Requisitos:** Node.js 20+, Python 3.11+, Docker.

```bash
# 1. Base de datos (PostgreSQL en Docker)
cd data-extractor
docker compose up -d
# Luego aplica en orden los scripts de database/migrations/

# 2. API
cd api
cp .env.example .env          # completa DATABASE_URL y JWT_SECRET
npm install
npx prisma generate
npm run dev                   # http://localhost:3000/api

# 3. Frontend
cd frontend
npm install
npm run dev                   # http://localhost:5173

# 4. ETL (opcional)
cd data-extractor
pip install -r requirements.txt
python run_etl.py --check-db  # verifica la conexión sin escribir datos
```

## Pruebas

```bash
cd api && npm test               # unitarias + integración (requiere la BD local)
cd data-extractor && pytest      # pruebas del ETL
```

Las pruebas de integración corren contra una base de datos PostgreSQL real, no contra mocks.

## Autor

**Marvin Torres** — Estudiante de Ingeniería en Sistemas, UNA Sede Regional Brunca (Costa Rica).

Desarrollado con asistentes de IA (Claude y Claude Code) como apoyo en diseño, diagnóstico e implementación. La arquitectura, las reglas de negocio y las decisiones de despliegue son mías.
