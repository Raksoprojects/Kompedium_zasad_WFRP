"""Wyciąga tekst i zakładki z PDF-ów w Sources/<edycja> do Sources/_cache/raw/<id>.json.

Uruchom:  python -I tools/extract.py 4ed [--force]

Wynik (gitignored, bo to dosłowny tekst podręczników):
  Sources/_cache/raw/<id>.json  = {id, file, sha1, pageOffset, pages:[str], toc:[{level,title,page}]}
  Sources/_cache/index_<edycja>.json = lista plików z id, liczbą stron, duplikatami
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
import unicodedata
import warnings
from collections import Counter
from pathlib import Path

warnings.filterwarnings("ignore")
import pypdfium2 as pdfium  # noqa: E402

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ROOT = Path(__file__).resolve().parent.parent
SOURCES = ROOT / "Sources"
CACHE = SOURCES / "_cache" / "raw"


def slug(text: str) -> str:
    text = text.replace("ł", "l").replace("Ł", "L")
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:60]


def clean_page(text: str) -> str:
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = text.replace("￾", "").replace("­", "")  # miękkie dywizy z łamania wierszy
    text = text.replace("\u0002", "")
    # Znak wodny sklepu z danymi kupującego - nigdy nie może trafić dalej.
    text = re.sub(r"^.*\(\s*Order\s*#\s*\d+\s*\).*$", "", text, flags=re.MULTILINE)
    # Błędny glif 'ś' w podstawce (np. 'UmiejętnoÊci').
    text = re.sub(r"(?<=[a-ząćęłńóśźż])Ê|Ê(?=[a-ząćęłńóśźż])", "ś", text)
    return re.sub(r"[ \t]+\n", "\n", text).strip()


def sha1(path: Path) -> str:
    h = hashlib.sha1()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def detect_offset(pages: list[str]) -> int:
    """Różnica: numer strony wydrukowany w książce - indeks strony PDF (0-based)."""
    votes: Counter[int] = Counter()
    for idx, text in enumerate(pages):
        lines = [l.strip() for l in text.split("\n") if l.strip()]
        for line in lines[:3] + lines[-3:]:
            if re.fullmatch(r"\d{1,3}", line):
                votes[int(line) - idx] += 1
    if not votes:
        return 1
    offset, count = votes.most_common(1)[0]
    return offset if count >= max(3, len(pages) // 10) else 1


def fix_title(title: str, page_text: str) -> str:
    """Zakładki gubią czasem 'ł' (np. 'Rozdzia', 'Kapan') - odzyskaj z tekstu strony."""
    title = " ".join(title.split())
    if not title:
        return title
    pattern = r"\s*".join(
        "[łŁ]?" + re.escape(ch) if ch != " " else r"\s+" for ch in title
    ) + "[łŁ]?"
    match = re.search(pattern, page_text, flags=re.IGNORECASE)
    return " ".join(match.group(0).split()) if match and len(match.group(0)) <= len(title) + 6 else title


def extract(pdf: Path) -> dict:
    doc = pdfium.PdfDocument(str(pdf))
    pages = [clean_page(doc[i].get_textpage().get_text_range()) for i in range(len(doc))]
    toc = []
    for item in doc.get_toc():
        dest = item.get_dest()
        idx = dest.get_index() if dest else None
        if idx is None or idx >= len(pages):
            continue
        toc.append({"level": item.level, "title": fix_title(item.get_title(), pages[idx]), "page": idx})
    doc.close()
    return {"pages": pages, "toc": toc, "pageOffset": detect_offset(pages)}


def main() -> None:
    edition = sys.argv[1] if len(sys.argv) > 1 else "4ed"
    force = "--force" in sys.argv
    base = SOURCES / edition
    CACHE.mkdir(parents=True, exist_ok=True)
    index, seen = [], {}
    for pdf in sorted(base.rglob("*.pdf")):
        rel = pdf.relative_to(SOURCES).as_posix()
        digest = sha1(pdf)
        entry = {"file": rel, "sha1": digest}
        if digest in seen:
            entry["duplicateOf"] = seen[digest]
            index.append(entry)
            print(f"  dup  {rel}")
            continue
        file_id = f"{edition}-{slug(pdf.stem)}"
        seen[digest] = file_id
        entry["id"] = file_id
        out = CACHE / f"{file_id}.json"
        if out.exists() and not force and json.loads(out.read_text("utf-8")).get("sha1") == digest:
            entry["pages"] = len(json.loads(out.read_text("utf-8"))["pages"])
            index.append(entry)
            continue
        try:
            data = extract(pdf)
        except Exception as exc:  # uszkodzony PDF
            entry["error"] = str(exc)[:120]
            index.append(entry)
            print(f"  ERR  {rel}: {entry['error']}")
            continue
        data = {"id": file_id, "file": rel, "sha1": digest, **data}
        out.write_text(json.dumps(data, ensure_ascii=False), "utf-8")
        entry["pages"] = len(data["pages"])
        entry["chars"] = sum(len(p) for p in data["pages"])
        entry["pageOffset"] = data["pageOffset"]
        index.append(entry)
        print(f"  ok   {file_id}  {entry['pages']}p  off={data['pageOffset']}  toc={len(data['toc'])}")
    (SOURCES / "_cache" / f"index_{edition}.json").write_text(
        json.dumps(index, ensure_ascii=False, indent=1), "utf-8"
    )


if __name__ == "__main__":
    main()
