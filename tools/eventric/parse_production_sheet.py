"""Parse a "Production Info" workbook (one tab per show date) into JSON.

    python3 tools/eventric/parse_production_sheet.py <workbook.xlsx> <out.json> [source-label]

Every tab follows the same template: a label in column A, values in B (and
sometimes C, for a second contact). Section headers ("Venue", "Sound ",
"Lights", ...) carry the vendor or venue name in column B. Output per tab:

    {tab, title, header: {...}, sections: [{title, name, fields: [{label, value}]}],
     schedule: [{label, value}], contacts: [{kind, company, name, title, phone, email, notes}]}

Needs openpyxl. Reads the workbook only; never writes to it.
"""

import json
import re
import sys

import openpyxl

SECTIONS = {
    "promoter": "Promoter",
    "venue": "Venue",
    "schedule": "Schedule",
    "sound": "Sound",
    "lights": "Lights",
    "backline": "Backline",
    "video": "Video",
    "transpo": "Transport",
    "catering": "Catering",
    "prod off": "Production office",
    "props": "Props",
    "merch": "Merch",
    "comps": "Comps",
    "laundry": "Laundry",
}
HEADER = {"date", "band", "client", "event"}
CONTACT_FIELDS = {"contact", "phone", "e-mail", "email", "pager/mobile", "mobile"}
KIND = {
    "Promoter": "promoter",
    "Venue": "venue",
    "Sound": "sound",
    "Lights": "lights",
    "Backline": "backline",
    "Video": "video",
    "Transport": "transport",
    "Catering": "catering",
    "Production office": "venue",
}
EMAIL = re.compile(r"[\w.+-]+@[\w-]+(\.[\w-]+)+")
PHONE = re.compile(r"(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}(\s*(x|ext\.?)\s*\d+)?", re.I)


def text(v):
    if v is None:
        return ""
    if hasattr(v, "strftime"):
        return v.strftime("%Y-%m-%d")
    return re.sub(r"[ \t]+", " ", str(v)).strip()


def key(label):
    return re.sub(r"\s+", " ", label.strip().lower())


def contacts_from(section, rows):
    """Contacts in a section: one per column (B, C, ...) of the Contact/Phone/e-Mail rows."""
    cols = {}
    for label, values in rows:
        k = key(label)
        if k not in CONTACT_FIELDS:
            continue
        for i, v in enumerate(values):
            if v:
                cols.setdefault(i, {}).setdefault(k, []).append(v)
    out = []
    for i, f in sorted(cols.items()):
        blob = " \n".join(sum(f.values(), []))
        name = " ".join(f.get("contact", []))
        emails = sorted({m.group(0) for m in EMAIL.finditer(blob)})
        phones = []
        for m in PHONE.finditer(blob):
            p = m.group(0).strip()
            if p not in phones:
                phones.append(p)
        # A "contact" cell holding only an email/phone/url isn't a name.
        if EMAIL.fullmatch(name.strip()) or PHONE.fullmatch(name.strip()) or name.startswith("http"):
            name = ""
        # "Steve Gaber  E--6/23/26" → name + advance date note.
        notes = []
        m = re.search(r"\s+E-+\s*(\d{1,2}/\d{1,2}/\d{2,4})\s*$", name)
        if m:
            notes.append(f"Advanced {m.group(1)}")
            name = name[: m.start()].strip()
        leftovers = [v for k, vs in f.items() if k != "contact" for v in vs if not EMAIL.fullmatch(v.strip()) and not PHONE.fullmatch(v.strip())]
        out.append(
            {
                "kind": KIND.get(section["title"], "other"),
                "company": section.get("name", ""),
                "name": name[:160],
                "title": "",
                "phone": phones[0] if phones else "",
                "email": emails[0] if emails else "",
                "notes": "\n".join(notes + [f"Phone: {p}" for p in phones[1:]] + [f"Email: {e}" for e in emails[1:]] + leftovers)[:2000],
            }
        )
    return [c for c in out if c["name"] or c["phone"] or c["email"]]


def parse_tab(ws):
    rows = []
    for r in ws.iter_rows(min_row=1, max_row=min(ws.max_row, 200), values_only=True):
        cells = [text(v) for v in r[:6]]
        if any(cells):
            rows.append(cells + [""] * (6 - len(cells)))
    header, sections, current = {}, [], None
    loose = []
    for cells in rows:
        label, values = cells[0], [c for c in cells[1:]]
        k = key(label)
        if k in HEADER and current is None:
            header[k] = " ".join(v for v in values if v)
            continue
        if k in SECTIONS:
            current = {"title": SECTIONS[k], "name": " ".join(v for v in values if v), "rows": []}
            sections.append(current)
            continue
        if not any(values) and not label:
            continue
        if current is None:
            loose.append(" ".join(c for c in cells if c))
            continue
        current["rows"].append((label, values))

    out_sections, schedule, contacts = [], [], []
    for s in sections:
        if s["title"] == "Schedule":
            schedule = [{"label": l.strip(), "value": " ".join(v for v in vs if v)} for l, vs in s["rows"] if any(vs)]
            continue
        fields = []
        for label, values in s["rows"]:
            joined = " | ".join(v for v in values if v)
            if not joined:
                continue
            if not label:
                label = "Note"
            fields.append({"label": label.strip(), "value": joined[:2000]})
        contacts += contacts_from(s, s["rows"])
        if fields or s["name"]:
            out_sections.append({"title": s["title"], "name": s["name"], "fields": fields})
    if loose:
        out_sections.insert(0, {"title": "Notes", "name": "", "fields": [{"label": "Note", "value": "\n".join(loose)[:4000]}]})
    return {"tab": ws.title, "header": header, "sections": out_sections, "schedule": schedule, "contacts": contacts}


def main():
    src, dest = sys.argv[1], sys.argv[2]
    label = sys.argv[3] if len(sys.argv) > 3 else "Production Info"
    wb = openpyxl.load_workbook(src, data_only=True)
    tabs, extras = [], []
    for ws in wb.worksheets:
        if ws.title.strip().lower() == "master":
            continue
        if not re.match(r"^\s*\d", ws.title):
            # Non-date tabs (e.g. "Do Not Use" vendor list): keep as plain rows.
            rows = [[text(v) for v in r] for r in ws.iter_rows(values_only=True)]
            extras.append({"tab": ws.title.strip(), "rows": [[c for c in r if c] for r in rows if any(r)]})
            continue
        tabs.append(parse_tab(ws))
    json.dump({"source": label, "tabs": tabs, "extras": extras}, open(dest, "w"), indent=1)
    print(f"{len(tabs)} date tabs, {sum(len(t['contacts']) for t in tabs)} contacts, {len(extras)} other tabs → {dest}")


if __name__ == "__main__":
    main()
