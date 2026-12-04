# extractors/banner_connector.py
#
# Conector Banner — Student Registration SSB (UNA)
#
# Flujo por período (UNA sola sesión, ya no una por curso):
#   1. GET  term/termSelection        → token
#   2. POST term/search               → activar el período (ej. 202710)
#   3. GET  searchResults (txt_campus=BC), paginado
#                                     → TODAS las secciones del Campus Coto
#   4. POST getRestrictions por NRC   → HTML con los programas (carreras)
#                                       que pueden matricular esa sección
#
# Por qué se dejó de buscar curso por curso (diagnóstico del 3/dic/2026):
#   - La lista de códigos salía de la malla del Excel: un curso con otro
#     código en Banner (ej. Cálculo II = MAT003 en Banner, MAT007 en la
#     malla de Topografía) o una optativa sin fila en el Excel nunca se
#     buscaba. Buscando por campus, Banner nos dice qué hay; la malla solo
#     se usa después, para reportar lo que no calza.
#   - Un curso de servicio (MAT001, LIX410) se ofrece en todos los campus:
#     la búsqueda por código traía cientos de secciones nacionales que
#     había que paginar para quedarse con 2 o 3 de Coto. Con txt_campus=BC
#     Banner ya filtra.
#
# getClassDetails NO se usa: toda la info está en el JSON de searchResults.

import json
import logging
import re
import time
import unicodedata
from collections import defaultdict
from dataclasses import dataclass, field
from html import unescape
from pathlib import Path
from typing import Optional

import requests

import sys
sys.path.insert(0, str(Path(__file__).parent.parent))

from config import (
    REQUEST_TIMEOUT_SECONDS,
    MAX_RETRY_ATTEMPTS,
    RETRY_BACKOFF_FACTOR,
    OUTPUT_RAW_DIR,
    LOGS_DIR,
    BANNER_PROGRAM_TO_CARRERA,
    BANNER_CAMPUS_COTO_CODE,
    CAMPUS_COTO_FILTER_TEXT,
    CARRERAS_CAMPUS_COTO,
    GENERAL_SUBJECTS,
    OUTPUT_NORMALIZED_DIR,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[
        logging.StreamHandler(),
        logging.FileHandler(LOGS_DIR / "banner_connector.log", encoding="utf-8"),
    ],
)
log = logging.getLogger(__name__)

BANNER_BASE = "https://studentssb.una.ac.cr/StudentRegistrationSsb/ssb"
# No hay período global: cada BannerSession se abre para un período
# concreto (ver extractors/terms.py, que decide cuáles extraer).

# Tamaño de página pedido a searchResults. Banner puede devolver MENOS de
# lo pedido (tope del servidor): por eso el offset avanza con lo que
# realmente llegó, nunca con este número (ver BannerSession._search).
SEARCH_PAGE_SIZE = 100
# Freno de seguridad del paginado: ningún período de Coto se acerca a
# esto; si se alcanza, algo raro pasa con Banner y la extracción se marca
# incompleta en vez de quedarse en un bucle.
SEARCH_MAX_PAGES = 50
# Pausa entre llamadas a getRestrictions (cortesía con Banner).
RESTRICTIONS_PAUSE_SECONDS = 0.2

# Mapa de campo booleano en meetingTime → nombre del día
_DAY_MAP = {
    "monday":    "Lunes",
    "tuesday":   "Martes",
    "wednesday": "Miércoles",
    "thursday":  "Jueves",
    "friday":    "Viernes",
    "saturday":  "Sábado",
    "sunday":    "Domingo",
}

_syllabus_cache: dict[str, dict[str, str]] | None = None


# ──────────────────────────────────────────────────────────────────────────────
# Parsers sobre el JSON de searchResults
# ──────────────────────────────────────────────────────────────────────────────

def _format_time(t: str | None) -> str:
    """'0800' → '08:00'. Descarta valores no numéricos o longitud != 4."""
    if not t or len(t) != 4 or not t.isdigit():
        return t or ""
    return f"{t[:2]}:{t[2:]}"


def _parse_schedules(meetings: list[dict]) -> list[dict]:
    """
    Devuelve una lista de bloques de horario.
    Cada bloque incluye día, inicio, fin y aula.
    Si un curso tiene teoría en un aula y laboratorio en otra,
    cada uno aparece como un bloque separado con su propia aula.
    """
    schedules = []
    for block in meetings:
        mt = block.get("meetingTime") or {}
        start = _format_time(mt.get("beginTime"))
        end   = _format_time(mt.get("endTime"))
        if not start or not end:
            continue
        building = mt.get("building") or mt.get("buildingDescription") or ""
        room     = mt.get("room") or ""
        classroom = f"{building}-{room}".strip("-")
        for field_name, name in _DAY_MAP.items():
            if mt.get(field_name):
                schedules.append({
                    "day":       name,
                    "start":     start,
                    "end":       end,
                    "classroom": classroom,
                })
    return schedules


def _parse_instructor(faculty: list[dict]) -> tuple[str, str | None]:
    """
    (nombre, email) del instructor primario; si no hay primario, el primero.
    Blindado contra displayName/emailAddress ausentes o de tipo inesperado.
    Banner sí incluye "emailAddress" en el mismo objeto que "displayName"
    (confirmado con una llamada real a searchResults) -- antes se descartaba.
    """
    if not faculty:
        return "", None
    primary = next((f for f in faculty if f.get("primaryIndicator")), faculty[0])
    name = unescape(str(primary.get("displayName") or ""))
    email = str(primary.get("emailAddress") or "").strip() or None
    return name, email


def _parse_credits(sec: dict) -> int | float | str:
    """
    Extrae créditos del JSON.
    Si creditHourLow != creditHourHigh, devuelve string "low-high".
    """
    low = sec.get("creditHourLow")
    high = sec.get("creditHourHigh")
    if low is not None and high is not None and low != high:
        return f"{low}-{high}"
    return low or high or sec.get("creditHours") or sec.get("numberOfUnits") or 0


def _parse_dates(meetings: list[dict]) -> tuple[str, str]:
    """Extrae fecha_inicio y fecha_fin del primer bloque de reunión."""
    if not meetings:
        return "", ""
    mt = meetings[0].get("meetingTime") or {}
    return mt.get("startDate") or "", mt.get("endDate") or ""


def _is_general_subject(code: str) -> bool:
    """
    Verifica si un código de curso pertenece a Estudios Generales.
    Acepta tanto el código completo (EGF128) como solo el prefijo (EGF).
    """
    prefix = code[:3] if len(code) >= 3 else code
    return prefix in GENERAL_SUBJECTS


def _course_code(sec: dict) -> str:
    """'MAT' + '003' → 'MAT003'; '102O' conserva el sufijo ('ETA102O')."""
    return f"{sec.get('subject') or ''}{sec.get('courseNumber') or ''}".strip()


# ──────────────────────────────────────────────────────────────────────────────
# Parser de restricciones (getRestrictions)
# ──────────────────────────────────────────────────────────────────────────────

class RestrictionParseError(ValueError):
    """El HTML menciona programas pero no se pudo leer ningún código."""


@dataclass(frozen=True)
class ProgramRestriction:
    """
    Lo que getRestrictions dice sobre programas (carreras) y cohortes.

    included vacío NO significa "nadie puede": significa que Banner no
    limita la sección por programa (cualquiera puede matricularla, salvo
    los programas en excluded).
    """
    included: tuple[str, ...] = ()
    excluded: tuple[str, ...] = ()
    cohorts: tuple[str, ...] = ()


# Cada bloque del HTML empieza con un encabezado en negrita, ej.:
#   <span class="status-bold">Must be enrolled in one of the following Programs: </span><br/>
#       <span class="detail-popup-indentation">Bach. Administraci&oacute;n (BA-ADMINI)</span><br/>
# (ver diagnostics/investigacion_programa_banner_*.json, HTML real).
_HEADER_RE = re.compile(r'<span[^>]*class="status-bold"[^>]*>(.*?)</span>', re.I | re.S)
_ITEM_RE = re.compile(r'<span[^>]*class="detail-popup-indentation"[^>]*>(.*?)</span>', re.I | re.S)
# El código va entre paréntesis AL FINAL del texto del ítem: se toma el
# último paréntesis para no confundirse con paréntesis dentro del nombre.
_ITEM_CODE_RE = re.compile(r"\(([^()]+)\)\s*$")
_NEGATION_RE = re.compile(r"\b(cannot|not|no)\b", re.I)


def _parse_restrictions(html: str) -> ProgramRestriction:
    """
    Lee los bloques de programas (incluidos y excluidos) y de cohortes del
    HTML de getRestrictions, en inglés o español.

    Antes se tomaba con un solo regex todo lo que hubiera entre
    "siguientes programas:" y el siguiente <br/><br/>: no distinguía
    "Debe ingresarse en..." de "No puede ingresarse en..." (un programa
    EXCLUIDO se leía como admitido) y podía colar códigos de un bloque
    vecino (ej. la cohorte "(2027BA)").

    Lanza RestrictionParseError si el HTML menciona programas pero ningún
    bloque se pudo leer: es mejor fallar ruidosamente que asumir "sin
    restricción" y mostrarle la sección a todas las carreras.
    """
    if not html or not html.strip():
        return ProgramRestriction()

    headers = list(_HEADER_RE.finditer(html))
    included: list[str] = []
    excluded: list[str] = []
    cohorts: list[str] = []
    program_block_seen = False

    for i, header in enumerate(headers):
        title = unescape(header.group(1))
        body_end = headers[i + 1].start() if i + 1 < len(headers) else len(html)
        body = html[header.end():body_end]
        codes = []
        for item in _ITEM_RE.finditer(body):
            m = _ITEM_CODE_RE.search(unescape(item.group(1)).strip())
            if m:
                codes.append(m.group(1).strip())

        normalized = title.lower()
        if "program" in normalized:  # "Programs" / "programas"
            program_block_seen = True
            if not codes:
                raise RestrictionParseError(f"bloque de programas sin códigos: {title!r}")
            (excluded if _NEGATION_RE.search(normalized) else included).extend(codes)
        elif "cohort" in normalized and not _NEGATION_RE.search(normalized):
            cohorts.extend(codes)

    if not program_block_seen and re.search(r"program", html, re.I):
        raise RestrictionParseError("el HTML menciona programas pero no tiene el formato esperado")

    return ProgramRestriction(tuple(included), tuple(excluded), tuple(cohorts))


@dataclass(frozen=True)
class ProgramScope:
    """
    Carreras de SIHA que pueden matricular una sección.

    programs: siglas internas (ej. ("adm", "itecad", "topo")).
    restricted: True si Banner limita la sección por programa.
    unmapped: códigos de programa de Banner admitidos que no tienen
        carrera en SIHA (ej. BA-PLANIF): se reportan, no se cargan.
    """
    programs: tuple[str, ...]
    restricted: bool
    unmapped: tuple[str, ...] = ()
    cohorts: tuple[str, ...] = ()


def resolve_scope(
    restriction: ProgramRestriction,
    program_map: dict[str, str] = BANNER_PROGRAM_TO_CARRERA,
    careers: tuple[str, ...] = tuple(CARRERAS_CAMPUS_COTO),
) -> ProgramScope:
    """
    Traduce una restricción de Banner a carreras de SIHA.

    Antes solo se tomaba la PRIMERA carrera mapeada: LIX410 sección 91
    (BA-ADMINI, BA-PLANIF, BA-TECOMCD, BA-TOPOGR) quedaba solo para
    Administración y Topografía/Ciencia de Datos la perdían. Ahora la
    sección es de todas las carreras que admite.
    """
    excluded = {program_map[c] for c in restriction.excluded if c in program_map}

    if restriction.included:
        programs: list[str] = []
        unmapped: list[str] = []
        for code in restriction.included:
            sigla = program_map.get(code)
            if sigla is None:
                unmapped.append(code)
            elif sigla not in programs and sigla not in excluded:
                programs.append(sigla)
        return ProgramScope(tuple(sorted(programs)), True, tuple(unmapped), restriction.cohorts)

    # Sin bloque de programas admitidos: abierta a todas las carreras
    # (menos las excluidas explícitamente).
    return ProgramScope(
        tuple(sorted(c for c in careers if c not in excluded)), False, (), restriction.cohorts
    )


# ──────────────────────────────────────────────────────────────────────────────
# Ensamblado de sección (función extraída para testeo aislado)
# ──────────────────────────────────────────────────────────────────────────────

def _build_metadata(scope: ProgramScope | None, restrictions_error: bool = False) -> dict:
    """
    metadata (JSONB) de la sección.

    - banner_programs: TODAS las carreras de SIHA que pueden matricularla.
      Es lo que lee la API para decidir a quién mostrarla.
    - banner_program: la primera de esa lista. Se conserva solo por
      compatibilidad (el MERGE de populate_db y filas viejas en la BD lo
      usan); no decide visibilidad.
    - restrictions_error: getRestrictions falló para este NRC. populate_db
      conserva entonces la metadata que ya tenía la sección en la BD en vez
      de pisarla con una lista vacía.
    """
    if restrictions_error or scope is None:
        return {
            "banner_program": None,
            "banner_programs": [],
            "program_restricted": None,
            "restrictions_error": restrictions_error,
        }
    return {
        "banner_program": scope.programs[0] if scope.programs else None,
        "banner_programs": list(scope.programs),
        "program_restricted": scope.restricted,
        "unmapped_programs": list(scope.unmapped),
        "cohorts": list(scope.cohorts),
    }


def _build_section(sec: dict, code: str, scope: ProgramScope | None = None,
                   restrictions_error: bool = False) -> dict:
    """
    Convierte un dict de sección del JSON de Banner en el formato
    normalizado de salida del ETL.
    """
    crn       = sec.get("courseReferenceNumber", "")
    meetings  = sec.get("meetingsFaculty") or []
    faculty   = sec.get("faculty") or []
    start_date, end_date = _parse_dates(meetings)
    instructor_name, instructor_email = _parse_instructor(faculty)

    return {
        "crn":       crn,
        "course":    code,
        "title":     unescape(sec.get("courseTitle") or ""),
        "credits":   _parse_credits(sec),
        "campus":    unescape(sec.get("campusDescription") or ""),
        "type":      unescape(sec.get("scheduleTypeDescription") or ""),
        "section":   sec.get("sequenceNumber") or "",
        "capacity":     sec.get("maximumEnrollment") or 0,
        "enrolled":     sec.get("enrollment") or 0,
        "available":    sec.get("seatsAvailable") or 0,
        "instructor":       instructor_name,
        "instructor_email": instructor_email,
        "schedules":    _parse_schedules(meetings),
        "start_date":   start_date,
        "end_date":     end_date,
        "is_general":   _is_general_subject(code),
        "metadata":     _build_metadata(scope, restrictions_error),
    }


# ──────────────────────────────────────────────────────────────────────────────
# Decisión por sección: ¿se carga? ¿calza con la malla?
# ──────────────────────────────────────────────────────────────────────────────

# Motivos (códigos fijos, van al reporte)
INCLUDE_RESTRICTED = "restringida_a_carreras_siha"
INCLUDE_OPEN_IN_SYLLABUS = "abierta_y_en_malla"
INCLUDE_RESTRICTIONS_ERROR = "restricciones_con_error"
SKIP_FOREIGN_PROGRAMS = "solo_programas_ajenos"
SKIP_OPEN_OUT_OF_SYLLABUS = "abierta_y_fuera_de_malla"


@dataclass(frozen=True)
class SectionDecision:
    include: bool
    reason: str
    # Carreras para las que la sección es válida pero su código no está en
    # la malla (candidatas a optativa o a código distinto en el Excel).
    out_of_syllabus_for: tuple[str, ...] = ()


def decide_section(code: str, scope: ProgramScope | None,
                   syllabus: dict[str, dict[str, str]]) -> SectionDecision:
    """
    Regla única para decidir qué sección se carga (función pura, testeable).

    - Con error de restricciones: se carga igual. Así el NRC sigue
      "vigente" y no se marca 'agotada' por un fallo de red; su metadata
      vieja se conserva en populate_db.
    - Restringida a carreras de SIHA: se carga, esté o no en la malla. Si
      no está, se reporta (ahí aparecen las optativas de Administración e
      Inglés que el Excel todavía no lista, y los códigos que difieren).
    - Restringida solo a programas ajenos (ej. BA-PLANIF): no se carga.
    - Abierta (sin restricción de programa): se carga solo si el curso es
      de alguna malla o es de Estudios Generales; si no, sería un curso de
      otra carrera de Coto que nadie en SIHA puede planificar.
    """
    if scope is None:
        return SectionDecision(True, INCLUDE_RESTRICTIONS_ERROR)

    if not scope.programs:
        return SectionDecision(False, SKIP_FOREIGN_PROGRAMS)

    if scope.restricted:
        missing = tuple(
            p for p in scope.programs
            if code not in syllabus.get(p, {}) and not _is_general_subject(code)
        )
        return SectionDecision(True, INCLUDE_RESTRICTED, missing)

    in_any_syllabus = any(code in courses for courses in syllabus.values())
    if in_any_syllabus or _is_general_subject(code):
        return SectionDecision(True, INCLUDE_OPEN_IN_SYLLABUS)
    return SectionDecision(False, SKIP_OPEN_OUT_OF_SYLLABUS)


def _normalize_name(name: str) -> str:
    """'Catastro I (curso colegiado)' → 'catastro i'. Para comparar nombres."""
    text = unicodedata.normalize("NFKD", unescape(name or ""))
    text = "".join(ch for ch in text if not unicodedata.combining(ch)).lower()
    text = re.sub(r"\([^)]*\)", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def find_syllabus_match_by_name(title: str, courses: dict[str, str]) -> str | None:
    """
    Código de la malla cuyo nombre coincide con el título de Banner.
    Sirve para detectar códigos distintos entre Banner y el Excel (ej.
    Banner MAT003 "Cálculo II" ↔ malla de Topografía MAT007 "Cálculo II").
    """
    target = _normalize_name(title)
    if not target:
        return None
    return next((code for code, name in courses.items() if _normalize_name(name) == target), None)


# ──────────────────────────────────────────────────────────────────────────────
# BannerSession — una sesión por período
# ──────────────────────────────────────────────────────────────────────────────

class BannerSearchError(RuntimeError):
    """searchResults respondió con success=false o paginó de forma inconsistente."""


@dataclass
class SearchResult:
    rows: list[dict]
    total_count: int


def _generate_id() -> str:
    import random, string
    chars = string.ascii_lowercase + string.digits
    return f"{''.join(random.choices(chars, k=5))}{int(time.time() * 1000)}"


def _extract_token(html: str) -> str:
    patterns = [
        r'<meta\s+name="synchronizerToken"\s+content="([^"]+)"',
        r'<input[^>]+name="synchronizerToken"[^>]+value="([^"]+)"',
        r'"synchronizerToken"\s*:\s*"([^"]+)"',
        r"synchronizerToken['\"]?\s*[=:]\s*['\"]([^'\"]+)",
    ]
    for pat in patterns:
        m = re.search(pat, html, re.I)
        if m:
            return m.group(1)
    raise ValueError("synchronizerToken no encontrado en la respuesta de Banner")


class BannerSession:
    """Sesión de Banner atada a UN período (term/search lo activa)."""

    def __init__(self, term: str):
        self.term = term
        self.session = requests.Session()
        self.session.headers.update({
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        })
        self._token: Optional[str] = None
        self._uid:   Optional[str] = None

    @property
    def unique_id(self) -> str | None:
        return self._uid

    def ajax_headers(self) -> dict[str, str]:
        """Cabeceras de las llamadas XHR de searchResults (token incluido)."""
        return {
            "x-synchronizer-token": self._token or "",
            "x-requested-with":     "XMLHttpRequest",
            "accept": "application/json, text/javascript, */*; q=0.01",
            "referer": f"{BANNER_BASE}/courseSearch/courseSearch",
        }

    def _request(self, method: str, url: str, **kwargs) -> requests.Response:
        for attempt in range(1, MAX_RETRY_ATTEMPTS + 1):
            try:
                resp = self.session.request(
                    method, url, timeout=REQUEST_TIMEOUT_SECONDS, **kwargs
                )
                if resp.status_code in (429, 500, 502, 503):
                    if attempt == MAX_RETRY_ATTEMPTS:
                        resp.raise_for_status()
                    t = RETRY_BACKOFF_FACTOR ** attempt
                    log.debug(f"HTTP {resp.status_code} — retry {attempt} in {t:.1f}s")
                    time.sleep(t)
                    continue
                resp.raise_for_status()
                return resp
            except requests.RequestException:
                if attempt == MAX_RETRY_ATTEMPTS:
                    raise
                time.sleep(RETRY_BACKOFF_FACTOR ** attempt)
        # Antes, si los 3 intentos devolvían 429/5xx, el bucle terminaba y
        # la función devolvía None en silencio.
        raise requests.RequestException(f"{method} {url}: sin respuesta válida tras {MAX_RETRY_ATTEMPTS} intentos")

    def login(self) -> None:
        r = self._request("GET", f"{BANNER_BASE}/term/termSelection?mode=courseSearch")
        self._token = _extract_token(r.text)
        self._uid   = _generate_id()
        self._request(
            "POST", f"{BANNER_BASE}/term/search?mode=courseSearch",
            data={
                "term": self.term, "studyPath": "", "studyPathText": "",
                "startDatepicker": "", "endDatepicker": "",
                "uniqueSessionId": self._uid,
            },
            headers={
                "x-synchronizer-token": self._token,
                "x-requested-with":     "XMLHttpRequest",
                "accept":               "*/*",
                "content-type":         "application/x-www-form-urlencoded; charset=UTF-8",
                "referer": f"{BANNER_BASE}/term/termSelection?mode=courseSearch",
            },
        )

    def _search(self, criteria: dict[str, str]) -> SearchResult:
        """
        searchResults paginado hasta traer totalCount filas.

        Dos bugs del paginado anterior:
        - success=false cortaba el bucle y devolvía lo acumulado como si
          estuviera completo. Ahora es BannerSearchError.
        - El offset avanzaba con el tamaño PEDIDO: si Banner devolvía menos
          filas por página (tope del servidor), se saltaba las del medio.
          Ahora avanza con lo que realmente llegó.
        """
        rows: list[dict] = []
        total_count: int | None = None
        offset = 0
        for _ in range(SEARCH_MAX_PAGES):
            r = self._request(
                "GET", f"{BANNER_BASE}/searchResults/searchResults",
                params={
                    **criteria,
                    "txt_term":      self.term,
                    "pageOffset":    offset,
                    "pageMaxSize":   SEARCH_PAGE_SIZE,
                    "sortColumn":    "subjectDescription",
                    "sortDirection": "asc",
                    "uniqueSessionId": self._uid,
                    "_": int(time.time() * 1000),
                },
                headers=self.ajax_headers(),
            )
            data = r.json()
            if not data.get("success"):
                raise BannerSearchError(f"searchResults success=false (offset {offset}, criterios {criteria})")
            if total_count is None:
                total_count = int(data.get("totalCount") or 0)
            page = data.get("data") or []
            rows.extend(page)
            offset += len(page)
            if not page or offset >= total_count:
                return SearchResult(rows, total_count)
        raise BannerSearchError(f"más de {SEARCH_MAX_PAGES} páginas para {criteria}: paginado inconsistente")

    def search_campus(self, campus_code: str = BANNER_CAMPUS_COTO_CODE) -> SearchResult:
        """Todas las secciones de un campus en el período de la sesión."""
        return self._search({"txt_campus": campus_code})

    def search(self, code: str) -> list[dict]:
        """
        Secciones de UN curso (todos los campus). Ya no la usa el ETL; se
        conserva para los scripts de diagnostics/.
        """
        return self._search({"txt_subjectcoursecombo": code}).rows

    def get_restrictions(self, crn: str) -> str:
        """
        POST a searchResults/getRestrictions.
        Devuelve el HTML crudo con las restricciones de la sección
        (campus, programa, cohorte, etc.) para el CRN dado. Se parsea
        aparte con _parse_restrictions().

        Body confirmado por inspección de Network (04/jul/2026):
            term=<período de la sesión>
            courseReferenceNumber=<crn>
        """
        r = self._request(
            "POST", f"{BANNER_BASE}/searchResults/getRestrictions",
            data={
                "term": self.term,
                "courseReferenceNumber": crn,
            },
            headers={
                "x-synchronizer-token": self._token,
                "x-requested-with":     "XMLHttpRequest",
                "accept":               "*/*",
                "content-type":         "application/x-www-form-urlencoded; charset=UTF-8",
                "referer": f"{BANNER_BASE}/courseSearch/courseSearch",
            },
        )
        return r.text

    def close(self):
        self.session.close()


# ──────────────────────────────────────────────────────────────────────────────
# Malla (solo para clasificar y reportar, ya no decide qué se busca)
# ──────────────────────────────────────────────────────────────────────────────

def _load_syllabus(force_reload: bool = False) -> dict[str, dict[str, str]]:
    """
    {carrera: {codigo: nombre}} desde la malla normalizada
    (output/normalized/syllabi_normalized.json, la genera excel_loader.py,
    que run_etl.py corre primero).
    """
    global _syllabus_cache
    if _syllabus_cache is not None and not force_reload:
        return _syllabus_cache
    path = OUTPUT_NORMALIZED_DIR / "syllabi_normalized.json"
    with open(path, encoding="utf-8") as f:
        courses = json.load(f)
    syllabus: dict[str, dict[str, str]] = defaultdict(dict)
    for c in courses:
        syllabus[c["carrera_sigla"]][c["codigo"]] = c["nombre"]
    _syllabus_cache = dict(syllabus)
    return _syllabus_cache


# ──────────────────────────────────────────────────────────────────────────────
# Extracción de un período
# ──────────────────────────────────────────────────────────────────────────────

@dataclass
class _ReportBuilder:
    """Acumula lo que el ETL vio y decidió, para banner_report_{periodo}.json."""
    term: str
    syllabus: dict[str, dict[str, str]]
    out_of_syllabus: dict[str, dict[str, dict]] = field(default_factory=lambda: defaultdict(dict))
    unmapped_programs: dict[str, set[str]] = field(default_factory=lambda: defaultdict(set))
    skipped: list[dict] = field(default_factory=list)
    restriction_errors: list[dict] = field(default_factory=list)
    by_program: dict[str, set[str]] = field(default_factory=lambda: defaultdict(set))

    def add(self, code: str, title: str, crn: str, scope: ProgramScope | None, decision: SectionDecision):
        if scope is not None:
            for program_code in scope.unmapped:
                self.unmapped_programs[program_code].add(code)
        if not decision.include:
            self.skipped.append({"nrc": crn, "codigo": code, "titulo": title, "motivo": decision.reason,
                                 "programas_banner": list(scope.unmapped) if scope else []})
            return
        if scope is not None:
            for program in scope.programs:
                self.by_program[program].add(code)
        for program in decision.out_of_syllabus_for:
            entry = self.out_of_syllabus[program].setdefault(code, {
                "codigo": code, "titulo": title, "nrcs": [],
                "posible_codigo_en_malla": find_syllabus_match_by_name(title, self.syllabus.get(program, {})),
            })
            entry["nrcs"].append(crn)

    def to_dict(self, total_count: int, loaded: int, complete: bool, problems: list[str]) -> dict:
        return {
            "periodo": self.term,
            "secciones_coto_en_banner": total_count,
            "secciones_cargadas": loaded,
            "completa": complete,
            "problemas": problems,
            "cursos_por_carrera": {p: sorted(c) for p, c in sorted(self.by_program.items())},
            # Ofertados para la carrera pero sin fila en su malla del Excel:
            # optativas sin catálogo o códigos que difieren de Banner.
            "fuera_de_malla": {
                p: sorted(courses.values(), key=lambda e: e["codigo"])
                for p, courses in sorted(self.out_of_syllabus.items())
            },
            "programas_banner_sin_mapear": {
                code: sorted(courses) for code, courses in sorted(self.unmapped_programs.items())
            },
            "secciones_omitidas": sorted(self.skipped, key=lambda s: (s["codigo"], s["nrc"])),
            "errores_restricciones": self.restriction_errors,
        }


def _search_campus_with_retry(term: str, session_factory) -> tuple["BannerSession", SearchResult]:
    """
    Búsqueda por campus con UN reintento en sesión nueva si Banner devuelve
    0 secciones. Devuelve la sesión abierta (se reutiliza para
    getRestrictions) y el resultado; el llamador cierra la sesión.
    """
    sess = session_factory(term)
    try:
        sess.login()
        result = sess.search_campus()
    except Exception:
        sess.close()
        raise
    if result.total_count > 0:
        return sess, result

    log.warning(f"  ⚠ {term}: Banner devolvió 0 secciones de Coto; se reintenta con una sesión nueva")
    sess.close()
    sess = session_factory(term)
    try:
        sess.login()
        return sess, sess.search_campus()
    except Exception:
        sess.close()
        raise


def extract_term(term: str, session_factory=BannerSession) -> dict:
    """
    Extrae TODAS las secciones del Campus Coto de un período y decide a qué
    carreras pertenece cada una.

    Devuelve {"sections": [...], "complete": bool, "problems": [...]}:
    - complete=False si la búsqueda falló o trajo menos filas que
      totalCount. populate_db NO marca 'agotada' nada en ese caso (un
      resultado incompleto no prueba que una sección desapareció).
    - problems: textos para el log/resumen.

    Deja en output/raw/:
    - banner_{periodo}.json: las secciones cargables (lo que lee el modo
      standalone de populate_db). SIEMPRE se escribe, aunque venga vacío.
    - banner_report_{periodo}.json: qué se cargó, qué se omitió y por qué,
      qué cursos ofertados no calzan con la malla y qué códigos de
      programa de Banner no tienen carrera en SIHA.

    session_factory: inyectable para tests (un doble de BannerSession).
    """
    log.info("=" * 60)
    log.info(f"Banner Connector (Campus Coto) — período {term}")
    log.info("=" * 60)

    syllabus = _load_syllabus()
    report = _ReportBuilder(term, syllabus)
    problems: list[str] = []
    sections: list[dict] = []
    complete = True
    total_count = 0

    try:
        sess, result = _search_campus_with_retry(term, session_factory)
    except Exception as e:
        log.warning(f"  ⚠ {term}: búsqueda por campus falló: {e}")
        return _finish(term, [], False, [f"búsqueda por campus falló: {e}"], report, 0)

    try:
        total_count = result.total_count
        if total_count == 0:
            # Un período solo llega aquí si el descubrimiento ya contó
            # secciones de Coto (terms.count_coto_sections > 0). Un 0 ahora
            # es Banner fallando, no un campus vacío: visto el 3/dic/2026,
            # 0 a las 22:14 y 125 a las 22:21 con la misma consulta.
            complete = False
            problems.append("Banner devolvió 0 secciones de Coto dos veces seguidas")
        rows = [r for r in result.rows if CAMPUS_COTO_FILTER_TEXT in (r.get("campusDescription") or "")]
        unique: dict[str, dict] = {}
        for row in rows:
            crn = str(row.get("courseReferenceNumber") or "")
            if crn:
                unique.setdefault(crn, row)

        if len(result.rows) != total_count:
            complete = False
            problems.append(f"Banner anunció {total_count} secciones y llegaron {len(result.rows)}")
        if len(unique) != len(result.rows):
            # Filas de otro campus o NRC repetidos: no debería pasar con
            # txt_campus=BC; si pasa, el filtro de campus cambió de sentido.
            problems.append(f"{len(result.rows) - len(unique)} filas descartadas (otro campus o NRC repetido)")

        log.info(f"▶ {term}: {len(unique)} secciones de Coto (totalCount {total_count})")

        for crn, row in sorted(unique.items()):
            code = _course_code(row)
            title = unescape(row.get("courseTitle") or "")
            scope: ProgramScope | None
            try:
                scope = resolve_scope(_parse_restrictions(sess.get_restrictions(crn)))
            except Exception as e:
                scope = None
                report.restriction_errors.append({"nrc": crn, "codigo": code, "error": str(e)})
                log.warning(f"  ⚠ {code} NRC {crn}: getRestrictions falló ({e}); se conserva la metadata previa")
            time.sleep(RESTRICTIONS_PAUSE_SECONDS)

            decision = decide_section(code, scope, syllabus)
            report.add(code, title, crn, scope, decision)
            if decision.include:
                sections.append(_build_section(row, code, scope, restrictions_error=scope is None))
            log.debug(f"    {code} NRC {crn}: {decision.reason} {scope.programs if scope else ''}")

        if report.restriction_errors:
            problems.append(f"{len(report.restriction_errors)} NRC sin restricciones (getRestrictions falló)")
    finally:
        sess.close()

    return _finish(term, sections, complete, problems, report, total_count)


def _finish(term: str, sections: list[dict], complete: bool, problems: list[str],
            report: _ReportBuilder, total_count: int) -> dict:
    with open(OUTPUT_RAW_DIR / f"banner_{term}.json", "w", encoding="utf-8") as f:
        json.dump(sections, f, ensure_ascii=False, indent=2)
    report_data = report.to_dict(total_count, len(sections), complete, problems)
    with open(OUTPUT_RAW_DIR / f"banner_report_{term}.json", "w", encoding="utf-8") as f:
        json.dump(report_data, f, ensure_ascii=False, indent=2)

    for problem in problems:
        log.warning(f"  ⚠ {term}: {problem}")
    for program, courses in report_data["fuera_de_malla"].items():
        detail = ", ".join(
            c["codigo"] + (f" (≈ {c['posible_codigo_en_malla']} en la malla)" if c["posible_codigo_en_malla"] else "")
            for c in courses
        )
        log.info(f"  ℹ {term}/{program}: ofertados fuera de la malla: {detail}")
    if report_data["programas_banner_sin_mapear"]:
        log.info(f"  ℹ {term}: programas de Banner sin carrera en SIHA: "
                 f"{', '.join(report_data['programas_banner_sin_mapear'])}")
    log.info(f"✓ {term}: {len(sections)} secciones cargables "
             f"({'completa' if complete else 'INCOMPLETA'})")
    return {"sections": sections, "complete": complete, "problems": problems}


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Uso: python -m extractors.banner_connector <periodo>  (ej. 202710)")
    extract_term(sys.argv[1])
