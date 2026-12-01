#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把保留的 6 套主题接到每篇 slides/index.html 的 T 键上。

runtime.js 只有在 <html data-themes="..."> 存在时才启用主题循环；
主题文件默认路径是 assets/themes/，而 slides/index.html 在子目录里，
所以同时写 data-theme-base="../assets/themes/"。

用法：python3 scripts/wire-themes.py [--dry-run]
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COURSES = ["前端框架课程", "Nodejs后端与中间件课程", "跨端与大前端课程"]
THEMES = "minimal-white,corporate-clean,blueprint,tokyo-night,dracula,academic-paper"
ATTRS = f'data-themes="{THEMES}" data-theme-base="../assets/themes/"'


def main():
    dry = "--dry-run" in sys.argv
    changed = skipped = 0
    for c in COURSES:
        cdir = os.path.join(ROOT, c)
        if not os.path.isdir(cdir):
            continue
        for d in sorted(os.listdir(cdir)):
            idx = os.path.join(cdir, d, "slides", "index.html")
            if not os.path.isfile(idx):
                continue
            with open(idx, encoding="utf-8") as f:
                html = f.read()
            if "data-themes=" in html:
                skipped += 1
                continue
            new = re.sub(r"<html\b([^>]*)>", lambda m: f"<html{m.group(1)} {ATTRS}>", html, count=1)
            if new == html:
                print("跳过（找不到 <html>）:", idx)
                continue
            changed += 1
            if not dry:
                with open(idx, "w", encoding="utf-8") as f:
                    f.write(new)
    print(f"接线 {changed} 篇，已存在 {skipped} 篇{'（dry-run）' if dry else ''}")


if __name__ == "__main__":
    main()
