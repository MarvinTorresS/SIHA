# diagnostics/comparar_extraccion_vs_bd.py
"""
Compara una extracción nueva (output/raw/banner_{periodo}.json) contra lo
que hay en la BD, SIN escribir nada. Para correr antes del primer ETL con
la búsqueda por campus:

    python -m extractors.excel_loader
    python -m extractors.banner_connector 202710
    python -m diagnostics.comparar_extraccion_vs_bd 202710

Muestra:
- NRC activos en la BD que la extracción nueva NO trae (el ETL los
  marcaría 'agotada'). Debería ser una lista vacía o casi: si no, revisar
  antes de dejar correr el ETL.
- NRC nuevos (no estaban en la BD).
- NRC cuyo conjunto de carreras cambia (ej. LIX410 pasa de [adm] a
  [adm, itecad, topo]).

Usa las mismas variables DATABASE_* que el ETL. Solo SELECT.
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from config import OUTPUT_RAW_DIR
from extractors.populate_db import _connect


def _programs(metadata: dict | None) -> list[str]:
    metadata = metadata or {}
    if isinstance(metadata.get("banner_programs"), list):
        return sorted(metadata["banner_programs"])
    return [metadata["banner_program"]] if metadata.get("banner_program") else []


def main(term: str) -> None:
    sections = json.loads((OUTPUT_RAW_DIR / f"banner_{term}.json").read_text(encoding="utf-8"))
    new = {s["crn"]: s for s in sections}

    conn = _connect(connect_timeout=10)
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT s.nrc, s.codigo_curso_banner, s.titulo, s.metadata
                FROM seccion s JOIN periodo p ON p.id_periodo = s.id_periodo
                WHERE p.codigo = %s AND s.estado_oferta = 'activa'
                """,
                (term,),
            )
            db = {nrc: (code, title, metadata) for nrc, code, title, metadata in cur.fetchall()}
    finally:
        conn.close()

    lost = sorted(set(db) - set(new))
    added = sorted(set(new) - set(db))
    changed = sorted(
        nrc for nrc in set(db) & set(new)
        if not new[nrc]["metadata"].get("restrictions_error")
        and _programs(db[nrc][2]) != _programs(new[nrc]["metadata"])
    )

    print(f"Período {term}: BD {len(db)} activas · extracción nueva {len(new)}\n")
    print(f"Se marcarían 'agotada' ({len(lost)}):")
    for nrc in lost:
        print(f"  {nrc}  {db[nrc][0]:9} {db[nrc][1]}")
    print(f"\nNuevas ({len(added)}):")
    for nrc in added:
        s = new[nrc]
        print(f"  {nrc}  {s['course']:9} {s['title']}  → {_programs(s['metadata'])}")
    print(f"\nCambian de carreras ({len(changed)}):")
    for nrc in changed:
        print(f"  {nrc}  {db[nrc][0]:9} {_programs(db[nrc][2])} → {_programs(new[nrc]['metadata'])}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Uso: python -m diagnostics.comparar_extraccion_vs_bd <periodo>  (ej. 202710)")
    main(sys.argv[1])
