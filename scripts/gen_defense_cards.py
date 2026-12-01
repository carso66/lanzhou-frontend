#!/usr/bin/env python3
"""按学习路径生成答辩抽题卡。

数据源：每篇 examples/ 下的「随堂闯关自测」页（题干/选项/答案/解析），
用 scripts/extract_quiz.mjs 解析出 JSON，再按 manifest.json 的学习路径分组抽题。

产出：答辩抽题卡/index.html（单个离线 HTML，含四条路径的抽题卡，可打印）
     答辩抽题卡/README.md（评委使用说明）
"""
from __future__ import annotations

import html
import json
import random
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "答辩抽题卡"
PER_PATH = 15

PATH_META = {
    "frontend": ("纯前端方向", "松绿", "#2d7d6e"),
    "fullstack": ("全栈方向", "赭金", "#d88a3a"),
    "architect": ("架构方向", "陶土", "#c4593f"),
    "crossend": ("跨端方向", "浅松绿", "#5a9c8e"),
}


def load_manifest() -> dict:
    return json.loads((ROOT / "manifest.json").read_text("utf-8"))


def quiz_file(directory: str) -> Path | None:
    hits = sorted((ROOT / directory / "examples").glob("*自测*.html"))
    return hits[0] if hits else None


def extract_quiz(path: Path) -> list[dict]:
    proc = subprocess.run(
        ["node", str(ROOT / "scripts" / "extract_quiz.mjs"), str(path)],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0:
        print(f"  ! 解析失败 {path.name}: {proc.stderr.strip()}", file=sys.stderr)
        return []
    try:
        return json.loads(proc.stdout or "[]")
    except json.JSONDecodeError:
        print(f"  ! 输出不是 JSON: {path.name}", file=sys.stderr)
        return []


def pick(questions: list[dict], count: int, seed: str) -> list[dict]:
    """轮转抽取：先保证每篇都有一题，再回到题多的篇目补足。"""
    rng = random.Random(seed)
    buckets = []
    for item in questions:
        pool = list(item["questions"])
        rng.shuffle(pool)
        buckets.append({"mod_id": item["mod_id"], "title": item["title"], "pool": pool})

    picked: list[dict] = []
    round_no = 0
    while len(picked) < count:
        progressed = False
        for bucket in buckets:
            if round_no < len(bucket["pool"]):
                picked.append({**bucket["pool"][round_no], "_mod_id": bucket["mod_id"], "_mod_title": bucket["title"]})
                progressed = True
                if len(picked) >= count:
                    break
        if not progressed:
            break
        round_no += 1
    return picked


def esc(text: str) -> str:
    return html.escape(text or "", quote=False)


def strip_no(text: str) -> str:
    """去掉题干开头的原题号（“7. ”），卡面用自己的编号。"""
    return re.sub(r"^\s*\d+\s*[.、．]\s*", "", text or "")


CSS = """
:root{
  --paper:#fbfaf6; --paper-2:#f4f1e8; --ink:#2a2418; --ink-2:#5a5140; --ink-3:#8a7f68;
  --green:#2d7d6e; --gold:#d88a3a; --clay:#c4593f; --line:#ddd7c7;
}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);
  font-family:-apple-system,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;
  line-height:1.65;font-size:15px}
.wrap{max-width:1080px;margin:0 auto;padding:48px 28px 72px}
h1{font-family:"Songti SC","Noto Serif SC",Georgia,serif;font-size:32px;margin:0 0 8px;letter-spacing:.5px}
.sub{color:var(--ink-2);margin:0 0 4px}
.meta{color:var(--ink-3);font-size:13px;margin:0 0 28px}
.rule{background:var(--paper-2);border-left:3px solid var(--green);padding:14px 18px;margin:0 0 34px;
  border-radius:0 6px 6px 0;font-size:14px;color:var(--ink-2)}
.rule b{color:var(--ink)}
h2{font-family:"Songti SC","Noto Serif SC",Georgia,serif;font-size:22px;margin:40px 0 6px;
  padding-bottom:8px;border-bottom:1px solid var(--line);display:flex;align-items:baseline;gap:10px}
h2 .dot{width:9px;height:9px;border-radius:50%;display:inline-block;transform:translateY(-2px)}
h2 .stat{margin-left:auto;font-family:inherit;font-size:12px;color:var(--ink-3);font-weight:400}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px;margin-top:16px}
.card{background:#fff;border:1px solid var(--line);border-radius:8px;padding:14px 16px 12px;break-inside:avoid}
.card-head{display:flex;align-items:center;gap:8px;font-size:11.5px;color:var(--ink-3);margin-bottom:8px}
.no{font-weight:700;color:var(--ink);font-size:12px}
.src{background:var(--paper-2);border-radius:3px;padding:1px 6px}
.tag{margin-left:auto;text-align:right}
.q{font-size:14px;margin:0 0 8px;font-weight:500}
.opts{list-style:none;margin:0 0 10px;padding:0;font-size:13px;color:var(--ink-2)}
.opts li{padding:2px 0}
.ans{border-top:1px dashed var(--line);padding-top:8px;font-size:12.5px;color:var(--ink-2)}
.k{display:inline-block;background:var(--green);color:#fff;border-radius:3px;padding:0 6px;
  font-size:12px;font-weight:700;margin-right:6px}
.exp{color:var(--ink-3)}
footer{margin-top:48px;padding-top:16px;border-top:1px solid var(--line);font-size:12px;color:var(--ink-3)}
@media print{
  body{background:#fff;font-size:11pt}
  .wrap{max-width:none;padding:0}
  .noprint{display:none}
  h2{margin-top:18px}
  .grid{grid-template-columns:1fr 1fr;gap:8px}
  .card{border:1px solid #bbb;box-shadow:none}
  footer{margin-top:16px}
}
"""


def build_html(manifest: dict, data: dict, generated: str, module_meta: dict) -> str:
    parts: list[str] = []
    parts.append("<!DOCTYPE html>\n<html lang=\"zh-CN\">\n<head>\n<meta charset=\"utf-8\">\n")
    parts.append("<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n")
    parts.append("<title>StarMall 培训 · 答辩抽题卡（按学习路径）</title>\n")
    parts.append(f"<style>{CSS}</style>\n</head>\n<body>\n<div class=\"wrap\">\n")
    parts.append("<h1>答辩抽题卡 · 按学习路径</h1>\n")
    parts.append(f"<p class=\"sub\">StarMall 星选优品培训 · 考核日知识问答环节用 · 共 {len(data)} 条路径、"
                 f"每条 {PER_PATH} 张卡</p>\n")
    parts.append(f"<p class=\"meta\">生成时间 {esc(generated)} ｜ 题源：22 篇随堂闯关自测（{manifest['counts']['quiz']} 题）"
                 " ｜ 单文件名 `index.html`，断网可用，可直接打印</p>\n")
    parts.append(
        "<div class=\"rule\"><b>用法：</b>评委从学员所属路径里抽 <b>3 张</b>，学员任选 2 张作答；"
        "答对 2 张记满分（答辩 10 分中的知识问答 2 分），答对 1 张记 1 分，0 张记 0 分。"
        "追问只问「为什么不是另一个选项」，不问课外的版本细节。"
        "<span class=\"noprint\">（右上角可用浏览器打印成 A4，两栏排版）</span></div>\n"
    )

    for path in manifest["learningPaths"]:
        pid = path["id"]
        name, cn, color = PATH_META.get(pid, (path["name"], "松绿", "#2d7d6e"))
        cards = data.get(pid, [])
        covered = len({c["_mod_id"] for c in cards})
        pool_total = sum(module_meta[m]["quiz"] for m in path["modules"])
        parts.append(
            f"<h2><span class=\"dot\" style=\"background:{color}\"></span>{esc(name)}"
            f"<span class=\"stat\">覆盖 {covered} 篇 ｜ 抽 {len(cards)} 题 ｜ 题池 {pool_total} 题</span></h2>\n"
        )
        parts.append("<div class=\"grid\">\n")
        for i, card in enumerate(cards, 1):
            letter = chr(65 + card["ans"]) if isinstance(card["ans"], int) else "?"
            opts = "".join(f"<li>{esc(o)}</li>" for o in card["opts"])
            parts.append(
                "<article class=\"card\">"
                f"<div class=\"card-head\"><span class=\"no\">{pid.upper()}-{i:02d}</span>"
                f"<span class=\"src\">{esc(card['_mod_id'])}</span>"
                f"<span class=\"tag\">{esc(card.get('tag', ''))}</span></div>"
                f"<p class=\"q\">{esc(strip_no(card['q']))}</p>"
                f"<ul class=\"opts\">{opts}</ul>"
                f"<div class=\"ans\"><span class=\"k\">{letter}</span>"
                f"<span class=\"exp\">{esc(card['exp'])}</span></div>"
                "</article>\n"
            )
        parts.append("</div>\n")

    parts.append(
        "<footer>题库现状：全部为单选题，考点以概念辨析与排错判断为主；多选与代码阅读题计划在下一期开课前补。"
        "如抽到的题与学员路径的篇目不符，请换卡并在登记表上写「换卡」。</footer>\n"
    )
    parts.append("</div>\n</body>\n</html>\n")
    return "".join(parts)


def build_readme(manifest: dict, data: dict, module_meta: dict) -> str:
    rows = []
    for path in manifest["learningPaths"]:
        pid = path["id"]
        name = PATH_META.get(pid, (path["name"],))[0]
        hours = sum(module_meta[m]["hours"] for m in path["modules"])
        pool = sum(module_meta[m]["quiz"] for m in path["modules"])
        rows.append(f"| {name} | {len(path['modules'])} | {hours:g} | {pool} | {len(data.get(pid, []))} |")
    table = "\n".join(rows)
    return f"""# 答辩抽题卡

> 生成时间见 `index.html` 页头 ｜ 重新生成：`python3 scripts/gen_defense_cards.py`

## 这是什么

考核日答辩的「知识问答」环节用。评委不需要现场想问题：从学员所属路径的卡片里抽 3 张，学员任选 2 张作答，按答案和追问打分。

| 路径 | 篇目 | 课内学时 | 题池 | 本卡抽题 |
| --- | --- | --- | --- | --- |
{table}

## 怎么用

1. 打开 `index.html`，找到学员所属路径那一节。
2. 抽 3 张（建议按编号随机，不要挑题）。
3. 学员任选 2 张作答；答完追问一句「为什么不是另一个选项」。
4. 判分：答对 2 张 2 分，答对 1 张 1 分，0 张 0 分（这 2 分计入答辩 10 分的技术深度 4 分）。
5. 打印：浏览器 `Cmd/Ctrl + P`，A4、两栏、开「背景图形」。

## 约束

- 卡面已带答案与解析，**只给评委看**，不要发给学员。
- 抽到的题若超出该学员已讲篇目，换卡，并在登记表写「换卡」。
- 题库目前全是单选，考点偏概念辨析；代码阅读与多选题在下一期开课前补。
"""


def main() -> int:
    manifest = load_manifest()
    module_meta = {m["id"]: m for course in manifest["courses"] for m in course["modules"]}

    per_module: dict[str, dict] = {}
    print("解析题库：")
    for mod_id, mod in module_meta.items():
        f = quiz_file(mod["dir"])
        if not f:
            print(f"  - {mod_id}: 无自测页（大作业篇），跳过")
            continue
        questions = extract_quiz(f)
        print(f"  - {mod_id}: {len(questions)} 题  ({f.name})")
        if questions:
            per_module[mod_id] = {"mod_id": mod_id, "title": mod["title"], "questions": questions}

    data: dict[str, list[dict]] = {}
    for path in manifest["learningPaths"]:
        items = [per_module[m] for m in path["modules"] if m in per_module]
        data[path["id"]] = pick(items, PER_PATH, seed=f"starmall-{path['id']}")

    OUT_DIR.mkdir(exist_ok=True)
    stamp = manifest.get("updatedAt", "")
    (OUT_DIR / "index.html").write_text(build_html(manifest, data, stamp, module_meta), "utf-8")
    (OUT_DIR / "README.md").write_text(build_readme(manifest, data, module_meta), "utf-8")

    print("\n输出：")
    for path in manifest["learningPaths"]:
        cards = data[path["id"]]
        covered = len({c["_mod_id"] for c in cards})
        print(f"  {path['id']:10s} 抽 {len(cards)} 题，覆盖 {covered} 篇")
    print(f"  → {OUT_DIR.relative_to(ROOT)}/index.html")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
