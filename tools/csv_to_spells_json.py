"""
Convert the D&D spell CSV to src/data/spells.json format.

Usage:
    python tools/csv_to_spells_json.py spells.csv
    python tools/csv_to_spells_json.py spells.csv --lang en   # key by English name, English description
    python tools/csv_to_spells_json.py spells.csv --lang es   # key by Spanish name, Spanish description (default)
    python tools/csv_to_spells_json.py spells.csv --out src/data/spells.json
"""

import csv
import json
import re
import sys
import argparse
from pathlib import Path

# ── Column name aliases ──────────────────────────────────────────────────────
# Maps normalized CSV header → internal key.
# Add variants here if your CSV headers differ slightly.
COL = {
    'name_en':       ['name', 'nombre en', 'name(en)'],
    'name_es':       ['name(es)', 'nombre', 'nombre(es)'],
    'description_es':['descripción', 'descripcion', 'desc_es'],
    'description_en':['details', 'description', 'desc_en'],
    'source':        ['fuente', 'source'],
    'level':         ['level', 'nivel'],
    'school':        ['escuela', 'school'],
    'casting_time':  ['tiempo de conjuración', 'tiempo de conjuracion', 'casting time', 'castingtime'],
    'duration':      ['duración', 'duracion', 'duration'],
    'range':         ['rango', 'range'],
    'area':          ['area', 'área'],
    'attack':        ['attack', 'ataque'],
    'save':          ['tirada de salvacion', 'tirada de salvación', 'saving throw', 'save'],
    'damage':        ['damage/effect', 'damage', 'daño', 'effect'],
    'ritual':        ['ritual'],
    'concentration': ['concentration', 'concentración', 'concentracion'],
    'verbal':        ['verbal'],
    'somatic':       ['somatic', 'somático', 'somatico'],
    'material':      ['material'],
    'material_desc': ['material*', 'material desc', 'material_desc'],
    'classes':       ['artificer', 'bard', 'cleric', 'druid', 'paladin',
                      'ranger', 'sorcerer', 'warlock', 'wizard'],
}

CLASS_NAMES_ES = {
    'artificer': 'Artificiero',
    'bard':      'Bardo',
    'cleric':    'Clérigo',
    'druid':     'Druida',
    'paladin':   'Paladín',
    'ranger':    'Explorador',
    'sorcerer':  'Hechicero',
    'warlock':   'Brujo',
    'wizard':    'Mago',
}

HIGHER_LEVELS_PATTERNS = [
    r'En niveles superiores[.\s]*(.+)',
    r'At Higher Levels[.\s]*(.+)',
]


def normalize(s: str) -> str:
    return s.strip().lower().replace('\xa0', ' ')


def build_col_map(headers: list[str]) -> dict:
    """Return {internal_key: csv_header} for every column we can find."""
    norm_headers = {normalize(h): h for h in headers}
    found = {}
    for key, aliases in COL.items():
        if key == 'classes':
            continue  # handled separately
        for alias in aliases:
            if alias in norm_headers:
                found[key] = norm_headers[alias]
                break
    # class columns
    found['_classes'] = {}
    for cls in COL['classes']:
        if cls in norm_headers:
            found['_classes'][cls] = norm_headers[cls]
    return found


def get(row: dict, col_map: dict, key: str, default='') -> str:
    col = col_map.get(key)
    if not col:
        return default
    return row.get(col, default).strip()


def flag(row: dict, col_map: dict, key: str) -> bool:
    val = get(row, col_map, key).upper()
    return val in ('Y', 'YES', 'SI', 'SÍ', 'TRUE', '1', 'X')


def build_components(row: dict, col_map: dict) -> str:
    parts = []
    if flag(row, col_map, 'verbal'):    parts.append('V')
    if flag(row, col_map, 'somatic'):   parts.append('S')
    if flag(row, col_map, 'material'):
        mat = get(row, col_map, 'material_desc')
        parts.append(f'M ({mat})' if mat else 'M')
    return ', '.join(parts)


def extract_higher_levels(text: str) -> tuple[str, str]:
    """Return (base_description, higher_levels_text). Splits on the pattern."""
    for pat in HIGHER_LEVELS_PATTERNS:
        m = re.search(pat, text, re.IGNORECASE | re.DOTALL)
        if m:
            base = text[:m.start()].strip()
            higher = m.group(1).strip()
            return base, higher
    return text.strip(), ''


def convert(csv_path: str, lang: str, out_path: str):
    spells = {}
    skipped = []

    with open(csv_path, encoding='utf-8-sig', newline='') as f:
        # Auto-detect delimiter
        sample = f.read(2048)
        f.seek(0)
        delimiter = ';' if sample.count(';') > sample.count(',') else ','
        reader = csv.DictReader(f, delimiter=delimiter)
        headers = reader.fieldnames or []
        col_map = build_col_map(headers)

        for i, row in enumerate(reader, start=2):  # row 1 = header
            name_en = get(row, col_map, 'name_en')
            name_es = get(row, col_map, 'name_es')

            key   = name_es if lang == 'es' else name_en
            alt   = name_en if lang == 'es' else name_es

            if not key:
                skipped.append(f'Row {i}: empty name')
                continue

            # Level
            try:
                level = int(get(row, col_map, 'level', '0'))
            except ValueError:
                level = 0

            # Description + higher levels
            desc_es = get(row, col_map, 'description_es')
            desc_en = get(row, col_map, 'description_en')
            desc_raw = desc_es if lang == 'es' else desc_en
            description, higher_levels = extract_higher_levels(desc_raw)

            # Components
            components = build_components(row, col_map)

            # Classes that know this spell
            classes_map = col_map.get('_classes', {})
            classes = [
                (CLASS_NAMES_ES[cls] if lang == 'es' else cls.capitalize())
                for cls, col in classes_map.items()
                if row.get(col, '').strip().upper() in ('Y', 'YES', 'SI', 'SÍ', 'TRUE', '1', 'X')
            ]

            spell = {
                'level':       level,
                'school':      get(row, col_map, 'school'),
                'castingTime': get(row, col_map, 'casting_time'),
                'range':       get(row, col_map, 'range'),
                'duration':    get(row, col_map, 'duration'),
                'components':  components,
                'description': description,
            }

            # Optional fields — only include if non-empty
            area   = get(row, col_map, 'area')
            damage = get(row, col_map, 'damage')
            save   = get(row, col_map, 'save')
            attack = get(row, col_map, 'attack')
            source = get(row, col_map, 'source')

            if area:           spell['areaOfEffect']  = area
            if damage:         spell['damage']         = damage
            if save:           spell['savingThrow']    = save
            if attack:         spell['attack']         = attack
            if higher_levels:  spell['higherLevels']   = higher_levels
            if source:         spell['source']         = source
            if alt:            spell['nameAlt']        = alt   # the other language name
            if classes:        spell['classes']        = classes

            spell['concentration'] = flag(row, col_map, 'concentration')
            spell['ritual']        = flag(row, col_map, 'ritual')

            spells[key] = spell

    # Write output
    out = Path(out_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    with open(out, 'w', encoding='utf-8') as f:
        json.dump(spells, f, ensure_ascii=False, indent=2)

    print(f'Done. {len(spells)} spells written to {out}')
    if skipped:
        print(f'Skipped {len(skipped)} rows:')
        for s in skipped[:10]:
            print(f'  {s}')
        if len(skipped) > 10:
            print(f'  ... and {len(skipped) - 10} more')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Convert D&D spell CSV to spells.json')
    parser.add_argument('csv', help='Path to the CSV file')
    parser.add_argument('--lang', choices=['es', 'en'], default='es',
                        help='Language for keys and descriptions (default: es)')
    parser.add_argument('--out', default='src/data/spells.json',
                        help='Output JSON path (default: src/data/spells.json)')
    args = parser.parse_args()
    convert(args.csv, args.lang, args.out)
