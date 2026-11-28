"""Add a local LaTeX project and rebuild the reader's bibliographic catalogue."""
import argparse
import hashlib
import json
import re
from pathlib import Path
from tempfile import NamedTemporaryFile

DATA = Path(__file__).resolve().parent / "public" / "data"
ARXIV = re.compile(r"(?<![\d.])\d{4}\.\d{4,5}(?!\d)")


def words(value):
    return "".join(re.findall(r"\w+", value.casefold()))


def write_json(path, value):
    with NamedTemporaryFile("w", dir=path.parent, delete=False, encoding="utf-8") as temp:
        json.dump(value, temp, ensure_ascii=False)
    Path(temp.name).replace(path)


def catalogue(extra=None):
    papers = []
    paths = sorted((DATA / "papers").glob("*.json"))
    if extra:
        paths.extend(sorted((extra / "papers").glob("*.json")))
    for path in paths:
        report = json.loads(path.read_text(encoding="utf-8"))
        paper = report["paper"]
        papers.append(dict(id=path.stem, file="papers/" + path.name, title=paper["title"],
                           authors=paper["authors"], arxiv=paper.get("arxiv_id"), refs=[
                               dict(key=c["key"], title=c.get("title") or c.get("text") or c["key"],
                                    text=c.get("text") or "", number=c.get("number"))
                               for c in report["citations"].values()]))
    for paper in papers:
        for ref in paper["refs"]:
            ids = ARXIV.findall(ref["text"])
            matches = [p for p in papers if p["id"] != paper["id"] and
                       ((p["arxiv"] and p["arxiv"] in ids) or
                        (len(words(p["title"])) >= 18 and words(p["title"]) in words(ref["text"])))]
            if len(matches) == 1:
                ref["target"] = matches[0]["id"]
    write_json((extra or DATA) / "index.json", papers)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", nargs="?", type=Path, help="本地 LaTeX 工程目录")
    parser.add_argument("--arxiv", help="可选的 arXiv 编号，用于匹配馆内引用")
    args = parser.parse_args()
    if args.directory:
        from reader.deterministic import analyze_structure, assemble_report
        ctx = analyze_structure(args.directory, arxiv_id=args.arxiv)
        key = hashlib.sha256(ctx.flat.text.encode()).hexdigest()[:20]
        ctx.meta.id = key
        write_json(DATA / "papers" / (key + ".json"), assemble_report(ctx).model_dump(mode="json"))
    catalogue()
