#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Extract occupation entries from the 2022 Chinese occupational classification PDF."""
import json
import re
from pathlib import Path

from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
PDF = ROOT.parent / "dadian.pdf"
OUT = ROOT / "data" / "official_raw.json"

MAJOR_NAMES = {
    1: "党的机关、国家机关、群众团体和社会组织、企事业单位负责人",
    2: "专业技术人员",
    3: "办事人员和有关人员",
    4: "社会生产服务和生活服务人员",
    5: "农、林、牧、渔业生产及辅助人员",
    6: "生产制造及有关人员",
    7: "军队人员",
    8: "不便分类的其他从业人员",
}

CODE_RE = re.compile(r"^\s*(\d-\d{2}-\d{2}-\d{2})\s+([\u4e00-\u9fa5A-Za-z0-9（）()·、\-—/]+)\s*$")
MINOR_RE = re.compile(r"(\d-\d{2})\s*[（(]\s*GBM\s*\d+\s*[）)]\s*([\u4e00-\u9fa5、]{2,25})")
NOISE_RE = re.compile(r"中华人民共和国|职业分类大典|（2022年版）|\(2022年版\)|^\s*\d+\s*$")
FLAG_RE = re.compile(r"^\s*(S|L|S/L|L/S)\s*$")


def clean_text(value: str) -> str:
    value = value.replace("\u00a0", " ").replace("\u3000", " ")
    value = re.sub(r"\s+", "", value)
    value = value.replace(",", "，").replace(";", "；")
    return value.strip()


def main() -> None:
    reader = PdfReader(str(PDF))
    pages = [(p.extract_text() or "").replace("\u00a0", " ").replace("\u3000", " ") for p in reader.pages]

    # Minor categories: "2-02 (GBM 20200) 工程技术人员"
    minors = {}
    for page in pages:
        joined = re.sub(r"\s+", " ", page)
        for m in MINOR_RE.finditer(joined):
            code, name = m.group(1), clean_text(m.group(2))
            if code not in minors and name and len(name) <= 30:
                minors[code] = name

    entries = {}
    for page_index, page in enumerate(pages):
        lines = [line.strip() for line in page.split("\n")]
        matches = []
        for i, line in enumerate(lines):
            m = CODE_RE.match(line)
            if m:
                matches.append((i, m.group(1), m.group(2)))

        for j, (start, code, name) in enumerate(matches):
            end = matches[j + 1][0] if j + 1 < len(matches) else len(lines)
            raw_lines = []
            for line in lines[start + 1:end]:
                text = line.strip()
                if not text:
                    continue
                if NOISE_RE.search(text) and len(text) < 40:
                    continue
                raw_lines.append(text)
            block = "\n".join(raw_lines).strip()
            # Cut off a following minor-category header if it slipped into the block.
            block = re.split(r"\d-\d{2}\s*[（(]\s*GBM", block)[0]
            block = re.split(r"\n\s*\d-\d{2}-\d{2}\s", block)[0]
            # The detailed entry contains a definition and usually tasks; the
            # summary list near the top of a minor category does not.
            score = (100000 if "主要工作任务" in block else 0) + len(block)
            previous = entries.get(code)
            if previous is None or score > previous["score"]:
                entries[code] = {
                    "code": code,
                    "name": name,
                    "block": block,
                    "score": score,
                    "page": page_index + 1,
                }

    result = []
    for code, item in sorted(entries.items(), key=lambda kv: kv[0]):
        block = item["block"]
        block = re.sub(r"^\s*(S|L|S/L|L/S)\s*$", "", block, flags=re.M)
        # Definition is everything before "主要工作任务:" or the work-type appendix.
        split_at = len(block)
        for marker in ["主要工作任务:", "主要工作任务：", "本职业包含但不限于下列工种:"]:
            pos = block.find(marker)
            if pos != -1:
                split_at = min(split_at, pos)
        definition = clean_text(block[:split_at])
        definition = re.sub(r"^(S|L|S/L|L/S)", "", definition).strip()

        tasks = []
        task_start = -1
        for marker in ["主要工作任务:", "主要工作任务："]:
            pos = block.find(marker)
            if pos != -1:
                task_start = pos + len(marker)
                break
        if task_start != -1:
            task_text = block[task_start:]
            appendix = task_text.find("本职业包含但不限于下列工种")
            if appendix != -1:
                task_text = task_text[:appendix]
            task_text = task_text.replace("\n", "")
            pieces = re.split(r"(?<!\d)(\d{1,2})[.．、]", task_text)
            # re.split keeps the numbers; rebuild each numbered item.
            for k in range(1, len(pieces) - 1, 2):
                number = pieces[k]
                body = clean_text(pieces[k + 1])
                body = body.strip("；;。 ")
                if body and 3 <= len(body) <= 180:
                    tasks.append(f"{number}.{body}")
            if not tasks:
                for line in block[task_start:].split("\n"):
                    line = clean_text(line)
                    if len(line) >= 4:
                        tasks.append(line)
            tasks = tasks[:10]

        work_types = ""
        pos = block.find("本职业包含但不限于下列工种:")
        if pos != -1:
            work_types = clean_text(block[pos + len("本职业包含但不限于下列工种:"):])[:300]

        result.append({
            "code": code,
            "name": item["name"],
            "major": int(code[0]),
            "majorName": MAJOR_NAMES[int(code[0])],
            "minor": code[:4],
            "minorName": minors.get(code[:4], ""),
            "definition": definition[:400],
            "tasks": tasks,
            "workTypes": work_types,
            "page": item["page"],
            "source": "《中华人民共和国职业分类大典（2022年版）》",
            "status": "active",
        })

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"entries={len(result)} minors={len(minors)} -> {OUT}")
    for row in result[:3]:
        print(row["code"], row["name"], row["minorName"], row["definition"][:60], len(row["tasks"]))
    print("last:", result[-1]["code"], result[-1]["name"])


if __name__ == "__main__":
    main()