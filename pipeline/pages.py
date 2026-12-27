"""Writes the tables on the site's "Data sources" and "Countries compared" pages from the YAML files."""
import yaml

from common import ROOT

OUT = ROOT / "site" / "_generated"


def source_table(rows):
    out = ["| Dataset | Covers | Used for | Edition | Licence |", "|---|---|---|---|---|"]
    for s in rows:
        out.append(f"| [{s['name']}]({s['url']})<br>{s['publisher']} | {s['covers']} | {s['used_for']} | {s['edition']} | {s['licence']} |")
    return "\n".join(out)


def main():
    OUT.mkdir(exist_ok=True)
    sources = yaml.safe_load((ROOT / "data" / "sources.yaml").read_text())["sources"]
    used = [s for s in sources if s["status"] == "used"]
    parts = ["## In use", ""]
    for topic in ("Supply and demand", "Rivers and climate", "Boundaries", "Place search"):
        parts += [f"### {topic}", "", source_table([s for s in used if s["topic"] == topic]), ""]
    parts += ["## Waiting to be added", "", source_table([s for s in sources if s["status"] == "planned"]), ""]
    parts += ["## Credits", ""] + [f"- {c}" for c in dict.fromkeys(s["credit"] for s in used if "credit" in s)]
    (OUT / "_sources.md").write_text("\n".join(parts) + "\n")

    nations = yaml.safe_load((ROOT / "data" / "regions.yaml").read_text())["nations"]
    parts = []
    for name, n in nations.items():
        parts += [f"## {name}", "", f"**Supply and demand: {n['label'].lower()}**", "", "**Strengths**", ""]
        parts += [f"- {t}" for t in n["strengths"]] + ["", "**Limits**", ""] + [f"- {t}" for t in n["limits"] + n.get("country_limits", [])] + [""]
    (OUT / "_countries.md").write_text("\n".join(parts))


if __name__ == "__main__":
    main()
