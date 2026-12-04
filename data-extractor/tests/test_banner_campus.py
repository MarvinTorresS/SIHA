# tests/test_banner_campus.py
"""
Extracción por campus (fix del 3/dic/2026).

Cada prueba reproduce un caso real reportado al revisar la oferta de
202710 (Ciclo I 2027) contra Banner:

- LIX410 sec. 91 (NRC 41663) admite BA-ADMINI, BA-PLANIF, BA-TECOMCD y
  BA-TOPOGR: antes quedaba solo para Administración.
- MAT005 sec. 99 (NRC 41792) admite BA-INFORM y BA-TOPOGR: antes solo ISI.
- MAT003 "Cálculo II" (NRC 41767) admite BA-TOPOGR y LI-TOPOGR: la malla
  de Topografía lo tiene como MAT007, así que nunca se buscaba.
- MAT001 sec. 98 (NRC 41774): cohorte 2027BA + BA-TECOMCD.
"""

import json
from pathlib import Path

import pytest

from extractors import banner_connector as bc
from extractors.banner_connector import (
    BannerSearchError,
    BannerSession,
    ProgramRestriction,
    ProgramScope,
    RestrictionParseError,
    SearchResult,
    decide_section,
    find_syllabus_match_by_name,
    resolve_scope,
    _parse_restrictions,
)

DIAGNOSTICS = Path(__file__).parent.parent / "diagnostics"


def _html(blocks: list[tuple[str, list[str]]]) -> str:
    """HTML con la misma estructura que devuelve getRestrictions (ver diagnostics/)."""
    parts = ['<div aria-live="assertive">',
             '<div class="infoicon"><span class="status-bold">No todas las restricciones son aplicables.</span></div> <br/>']
    for title, items in blocks:
        parts.append(f'<span class="status-bold">{title} </span><br/>')
        parts.extend(f'<span class="detail-popup-indentation">{item}</span><br/>' for item in items)
        parts.append("<br/>")
    parts.append("</div>")
    return "\n".join(parts)


CAMPUS = ("Debe ingresarse en uno de los siguientes campus:", ["SRB: Campus Coto (BC)"])

SYLLABUS = {
    "topo":   {"MAT001": "Matemática General", "MAT005": "Álgebra Lineal", "MAT007": "Cálculo II",
               "LIX410": "Inglés Integrado I", "TGF410": "Catastro I (curso colegiado)"},
    "itecad": {"MAT001": "Matemática General", "LIX410": "Inglés integrado para otras carreras I"},
    "adm":    {"MAT001": "Matemática General", "LIX410": "Idioma Integrado I"},
    "isi":    {"MAT005": "Álgebra lineal"},
    "ingles": {"DEX330": "Desarrollo docente y escenarios para la vida profesional"},
}


# ──────────────────────────────────────────────────────────────────────────────
# _parse_restrictions
# ──────────────────────────────────────────────────────────────────────────────

class TestParseRestrictions:
    def test_html_real_ingles(self):
        data = json.loads((DIAGNOSTICS / "investigacion_programa_banner_ingles.json").read_text(encoding="utf-8"))
        assert _parse_restrictions(data["html_crudo"]) == ProgramRestriction(("BA-INGLES",))

    def test_html_real_admin_con_cohorte_y_aprobaciones_especiales(self):
        data = json.loads((DIAGNOSTICS / "investigacion_programa_banner_admin.json").read_text(encoding="utf-8"))
        restriction = _parse_restrictions(data["html_crudo"])
        assert restriction.included == ("BA-ADMINI",)
        assert restriction.cohorts == ("2026BA",)

    def test_varios_programas_se_leen_todos(self):
        html = _html([CAMPUS, ("Debe ingresarse en uno de los siguientes programas:", [
            "Bach. Administración (BA-ADMINI)", "Bach Planific Econom y Social(BA-PLANIF)",
            "Ba. Ing Tec Comp Ciencia Datos(BA-TECOMCD)", "Bach Topografía y Catastro(BA-TOPOGR)",
        ])])
        assert _parse_restrictions(html).included == ("BA-ADMINI", "BA-PLANIF", "BA-TECOMCD", "BA-TOPOGR")

    def test_cohorte_antes_de_programas_no_se_cuela_como_programa(self):
        html = _html([CAMPUS,
                      ("Debe ingresarse en una de las siguientes cohortes:", ["Bachillerato (2027BA)"]),
                      ("Debe ingresarse en uno de los siguientes programas:", ["Ba. Ing Tec Comp Ciencia Datos (BA-TECOMCD)"])])
        assert _parse_restrictions(html) == ProgramRestriction(("BA-TECOMCD",), (), ("2027BA",))

    def test_programa_excluido_no_se_lee_como_admitido(self):
        html = _html([CAMPUS, ("Cannot be enrolled in one of the following Programs:", ["Bach Ing. Sistemas Información (BA-INFORM)"])])
        assert _parse_restrictions(html) == ProgramRestriction((), ("BA-INFORM",))

    def test_sin_bloque_de_programas_es_sin_restriccion(self):
        assert _parse_restrictions(_html([CAMPUS])) == ProgramRestriction()

    def test_html_vacio_es_sin_restriccion(self):
        assert _parse_restrictions("") == ProgramRestriction()

    def test_bloque_de_programas_ilegible_falla_ruidosamente(self):
        html = _html([CAMPUS, ("Debe ingresarse en uno de los siguientes programas:", ["Formato nuevo sin código"])])
        with pytest.raises(RestrictionParseError):
            _parse_restrictions(html)


# ──────────────────────────────────────────────────────────────────────────────
# resolve_scope
# ──────────────────────────────────────────────────────────────────────────────

class TestResolveScope:
    def test_lix410_queda_para_todas_las_carreras_que_admite(self):
        scope = resolve_scope(ProgramRestriction(("BA-ADMINI", "BA-PLANIF", "BA-TECOMCD", "BA-TOPOGR")))
        assert scope == ProgramScope(("adm", "itecad", "topo"), True, ("BA-PLANIF",))

    def test_mat005_ya_no_es_solo_de_isi(self):
        assert resolve_scope(ProgramRestriction(("BA-INFORM", "BA-TOPOGR"))).programs == ("isi", "topo")

    def test_licenciatura_no_es_carrera_de_siha_pero_el_ba_si(self):
        # MAT003 NRC 41767 admite BA-TOPOGR y LI-TOPOGR: queda para topo por el BA-*.
        scope = resolve_scope(ProgramRestriction(("BA-TOPOGR", "LI-TOPOGR")))
        assert scope.programs == ("topo",) and scope.unmapped == ("LI-TOPOGR",)

    def test_solo_programas_ajenos_no_tiene_carreras(self):
        scope = resolve_scope(ProgramRestriction(("DI-INFORM",)))
        assert scope.programs == () and scope.restricted and scope.unmapped == ("DI-INFORM",)

    def test_sin_restriccion_es_de_todas_menos_las_excluidas(self):
        scope = resolve_scope(ProgramRestriction((), ("BA-INFORM",)))
        assert not scope.restricted
        assert "isi" not in scope.programs and set(scope.programs) == {"itecad", "topo", "ingles", "adm"}


# ──────────────────────────────────────────────────────────────────────────────
# decide_section
# ──────────────────────────────────────────────────────────────────────────────

class TestDecideSection:
    def test_restringida_y_fuera_de_malla_se_carga_y_se_reporta(self):
        decision = decide_section("MAT003", ProgramScope(("topo",), True), SYLLABUS)
        assert decision.include and decision.out_of_syllabus_for == ("topo",)

    def test_restringida_y_en_malla_no_se_reporta(self):
        decision = decide_section("LIX410", ProgramScope(("adm", "itecad", "topo"), True), SYLLABUS)
        assert decision.include and decision.out_of_syllabus_for == ()

    def test_solo_programas_ajenos_se_omite(self):
        assert not decide_section("PLA100", ProgramScope((), True, ("BA-PLANIF",)), SYLLABUS).include

    def test_abierta_y_en_alguna_malla_se_carga(self):
        # TGF410 Catastro I: si Banner no la restringe por programa, antes se
        # descartaba (banner_program = None).
        decision = decide_section("TGF410", ProgramScope(("adm", "ingles", "isi", "itecad", "topo"), False), SYLLABUS)
        assert decision.include and decision.reason == bc.INCLUDE_OPEN_IN_SYLLABUS

    def test_abierta_y_fuera_de_toda_malla_se_omite(self):
        assert not decide_section("XYZ999", ProgramScope(("isi",), False), SYLLABUS).include

    def test_general_abierto_se_carga_aunque_no_este_en_malla(self):
        assert decide_section("EGF128", ProgramScope(("isi",), False), SYLLABUS).include

    def test_general_restringido_no_se_reporta_como_fuera_de_malla(self):
        assert decide_section("EGA121", ProgramScope(("isi",), True), SYLLABUS).out_of_syllabus_for == ()

    def test_error_de_restricciones_se_carga_para_no_marcarla_agotada(self):
        assert decide_section("MAT001", None, SYLLABUS).reason == bc.INCLUDE_RESTRICTIONS_ERROR


class TestCoincidenciaPorNombre:
    def test_calculo_ii_con_otro_codigo(self):
        assert find_syllabus_match_by_name("Cálculo II", SYLLABUS["topo"]) == "MAT007"

    def test_ignora_tildes_mayusculas_y_parentesis(self):
        assert find_syllabus_match_by_name("CATASTRO I", SYLLABUS["topo"]) == "TGF410"

    def test_sin_coincidencia(self):
        assert find_syllabus_match_by_name("Género y trabajo", SYLLABUS["adm"]) is None


# ──────────────────────────────────────────────────────────────────────────────
# Paginado de searchResults
# ──────────────────────────────────────────────────────────────────────────────

class _FakeResponse:
    def __init__(self, data):
        self._data = data

    def json(self):
        return self._data


class _CappedSession(BannerSession):
    """Banner que devuelve como máximo `cap` filas por página, pida lo que se pida."""

    def __init__(self, rows, cap, success=True):
        super().__init__("209910")
        self.rows, self.cap, self.success, self.calls = rows, cap, success, 0

    def _request(self, method, url, **kwargs):
        self.calls += 1
        offset = kwargs["params"]["pageOffset"]
        page = self.rows[offset:offset + min(self.cap, kwargs["params"]["pageMaxSize"])]
        return _FakeResponse({"success": self.success, "totalCount": len(self.rows), "data": page})


def test_paginado_avanza_con_lo_que_llego_no_con_lo_pedido():
    rows = [{"courseReferenceNumber": str(i)} for i in range(5)]
    result = _CappedSession(rows, cap=2).search_campus()
    assert [r["courseReferenceNumber"] for r in result.rows] == ["0", "1", "2", "3", "4"]
    assert result.total_count == 5


def test_success_false_es_error_no_resultado_parcial():
    with pytest.raises(BannerSearchError):
        _CappedSession([{"courseReferenceNumber": "1"}], cap=2, success=False).search_campus()


# ──────────────────────────────────────────────────────────────────────────────
# extract_term de punta a punta (sin red)
# ──────────────────────────────────────────────────────────────────────────────

def _row(crn, subject, number, title):
    return {"courseReferenceNumber": crn, "subject": subject, "courseNumber": number,
            "courseTitle": title, "campusDescription": "SRB: Campus Coto", "meetingsFaculty": [], "faculty": []}


ROWS = [
    _row("41663", "LIX", "410", "Inglés Integrado para otras carreras I"),
    _row("41767", "MAT", "003", "Cálculo II"),
    _row("41808", "TGF", "410", "Catastro I"),
    _row("41774", "MAT", "001", "Matemática General"),
    _row("50001", "PLA", "100", "Curso de Planificación"),
    _row("50002", "ETA", "102O", "Género y trabajo"),
    _row("50003", "DEX", "330", "Desarrollo docente y escenarios para la vida profesional"),
]

RESTRICTIONS = {
    "41663": _html([CAMPUS, ("Debe ingresarse en uno de los siguientes programas:", [
        "Bach. Administración (BA-ADMINI)", "Bach Planific Econom y Social(BA-PLANIF)",
        "Ba. Ing Tec Comp Ciencia Datos(BA-TECOMCD)", "Bach Topografía y Catastro(BA-TOPOGR)"])]),
    "41767": _html([CAMPUS, ("Debe ingresarse en uno de los siguientes programas:", [
        "Bach Topografía y Catastro (BA-TOPOGR)", "Lic Topografía y Geodesia(LI-TOPOGR)"])]),
    "41808": _html([CAMPUS]),
    "41774": _html([CAMPUS, ("Debe ingresarse en una de las siguientes cohortes:", ["Bachillerato (2027BA)"]),
                    ("Debe ingresarse en uno de los siguientes programas:", ["Ba. Ing Tec Comp Ciencia Datos (BA-TECOMCD)"])]),
    "50001": _html([CAMPUS, ("Debe ingresarse en uno de los siguientes programas:", ["Bach Planific Econom y Social(BA-PLANIF)"])]),
    "50002": _html([CAMPUS, ("Debe ingresarse en uno de los siguientes programas:", ["Bach. Administración (BA-ADMINI)"])]),
    # 50003: getRestrictions falla
}


class _FakeBanner:
    def __init__(self, term, rows=ROWS, total=None):
        self.rows, self.total, self.closed = rows, total, False

    def login(self):
        pass

    def search_campus(self):
        return SearchResult(list(self.rows), self.total if self.total is not None else len(self.rows))

    def get_restrictions(self, crn):
        if crn not in RESTRICTIONS:
            raise ConnectionError("timeout")
        return RESTRICTIONS[crn]

    def close(self):
        self.closed = True


@pytest.fixture
def offline(tmp_path, monkeypatch):
    monkeypatch.setattr(bc, "OUTPUT_RAW_DIR", tmp_path)
    monkeypatch.setattr(bc, "RESTRICTIONS_PAUSE_SECONDS", 0)
    monkeypatch.setattr(bc, "_load_syllabus", lambda force_reload=False: SYLLABUS)
    return tmp_path


def test_extract_term_asigna_carreras_y_reporta(offline):
    extraction = bc.extract_term("209910", session_factory=_FakeBanner)
    by_nrc = {s["crn"]: s["metadata"] for s in extraction["sections"]}

    assert extraction["complete"] is True
    assert by_nrc["41663"]["banner_programs"] == ["adm", "itecad", "topo"]
    assert by_nrc["41767"]["banner_programs"] == ["topo"]
    assert by_nrc["41808"]["program_restricted"] is False      # abierta, en la malla de topo
    assert by_nrc["41774"]["cohorts"] == ["2027BA"]
    assert by_nrc["50002"]["banner_programs"] == ["adm"]        # optativa sin catálogo: se carga
    assert by_nrc["50003"]["restrictions_error"] is True        # falló: se carga y conserva la previa
    assert "50001" not in by_nrc                                # solo BA-PLANIF

    report = json.loads((offline / "banner_report_209910.json").read_text(encoding="utf-8"))
    fuera = {p: {c["codigo"]: c for c in cs} for p, cs in report["fuera_de_malla"].items()}
    assert fuera["topo"]["MAT003"]["posible_codigo_en_malla"] == "MAT007"
    assert "ETA102O" in fuera["adm"]
    assert report["programas_banner_sin_mapear"] == {"BA-PLANIF": ["LIX410", "PLA100"], "LI-TOPOGR": ["MAT003"]}
    assert [s["nrc"] for s in report["secciones_omitidas"]] == ["50001"]
    assert [e["nrc"] for e in report["errores_restricciones"]] == ["50003"]
    assert json.loads((offline / "banner_209910.json").read_text(encoding="utf-8")) == extraction["sections"]


def test_extract_term_incompleta_si_falta_lo_anunciado(offline):
    extraction = bc.extract_term("209910", session_factory=lambda term: _FakeBanner(term, total=len(ROWS) + 3))
    assert extraction["complete"] is False
    assert any("anunció" in p for p in extraction["problems"])


def test_extract_term_busqueda_caida_no_revienta_y_es_incompleta(offline):
    class _Down(_FakeBanner):
        def search_campus(self):
            raise BannerSearchError("success=false")

    extraction = bc.extract_term("209910", session_factory=_Down)
    assert extraction == {"sections": [], "complete": False,
                          "problems": ["búsqueda por campus falló: success=false"]}


class _FlakyBanner(_FakeBanner):
    """Banner que devuelve totalCount=0 en las primeras `zeros` sesiones."""
    sessions = 0

    def __init__(self, term, zeros=1):
        type(self).sessions += 1
        super().__init__(term, rows=[] if type(self).sessions <= zeros else ROWS)


def test_cero_secciones_se_reintenta_en_sesion_nueva(offline):
    _FlakyBanner.sessions = 0
    extraction = bc.extract_term("209910", session_factory=lambda term: _FlakyBanner(term, zeros=1))
    assert _FlakyBanner.sessions == 2
    assert extraction["complete"] is True and len(extraction["sections"]) == 6


def test_cero_secciones_dos_veces_es_incompleta(offline):
    _FlakyBanner.sessions = 0
    extraction = bc.extract_term("209910", session_factory=lambda term: _FlakyBanner(term, zeros=2))
    assert extraction["sections"] == [] and extraction["complete"] is False
    assert extraction["problems"] == ["Banner devolvió 0 secciones de Coto dos veces seguidas"]
