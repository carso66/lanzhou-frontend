#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把每篇 slides 的真实页数同步到三份课程总目录与篇内自测入口。

用法：
    python3 scripts/sync-pagecounts.py            # 直接改
    python3 scripts/sync-pagecounts.py --dry-run  # 只看会改什么

同步范围：
1. <课程>/课程总目录_*.html 里每张卡片上的「N 页 PPT · M 个实验」
2. 各篇 examples/*.html 里「紧扣第 X 篇 N 页 …」这类文案
"""
import argparse
import glob
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def deck_pages(path):
    html = open(path, encoding="utf-8").read()
    return len(re.findall(r'<section class="slide', html))


def collect_counts():
    """目录名 -> 页数"""
    counts = {}
    for deck in sorted(glob.glob(os.path.join(ROOT, "*", "*", "slides", "index.html"))):
        module_dir = os.path.basename(os.path.dirname(os.path.dirname(deck)))
        counts[module_dir] = deck_pages(deck)
    return counts


def sync_catalog(path, counts, stat):
    html = open(path, encoding="utf-8").read()
    parts = html.split('<article class="card">')
    out = [parts[0]]
    for chunk in parts[1:]:
        m = re.search(r'href="([^"/]+)/slides/index\.html"', chunk)
        if m:
            module_dir = m.group(1)
            pages = counts.get(module_dir)
            if pages:
                new, n = re.subn(r'(<span class="pages-tag">)(\d+)( 页 PPT)',
                                 lambda mm: f"{mm.group(1)}{pages}{mm.group(3)}", chunk, count=1)
                if n and new != chunk:
                    stat["catalog"] += 1
                chunk = new
        out.append(chunk)
    new_html = '<article class="card">'.join(out)
    if new_html != html:
        if not stat["dry"]:
            open(path, "w", encoding="utf-8").write(new_html)
        stat["files"] += 1


def sync_examples(module_dir, pages, stat):
    pattern = os.path.join(ROOT, "*", module_dir, "examples", "*.html")
    for path in glob.glob(pattern):
        html = open(path, encoding="utf-8").read()
        new, n = re.subn(r'(紧扣第\s*[一二三四五六七八九十\d]+\s*篇\s*)(\d+)(\s*页)',
                         lambda m: f"{m.group(1)}{pages}{m.group(3)}", html)
        if n and new != html:
            stat["example"] += n
            if not stat["dry"]:
                open(path, "w", encoding="utf-8").write(new)
            stat["files"] += 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    counts = collect_counts()
    if not counts:
        print("没找到任何 slides/index.html", file=sys.stderr)
        return 1
    stat = {"dry": args.dry_run, "catalog": 0, "example": 0, "files": 0}

    catalogs = glob.glob(os.path.join(ROOT, "*", "课程总目录_*.html"))
    for path in catalogs:
        sync_catalog(path, counts, stat)
    for module_dir, pages in counts.items():
        sync_examples(module_dir, pages, stat)

    total = sum(counts.values())
    print(f"篇目 {len(counts)} 篇 · 正文合计 {total} 页")
    print(f"总目录卡片更新 {stat['catalog']} 处 · 篇内自测文案更新 {stat['example']} 处 · "
          f"改动文件 {stat['files']} 个" + ("（dry-run，未写入）" if args.dry_run else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
