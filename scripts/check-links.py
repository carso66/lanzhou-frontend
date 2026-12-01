#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""静态检查课件链接、外部请求与资源完整性。

检查项：
1. HTML 里 href/src 指向的本地文件是否存在（跳过注释/script/style/pre/code 内的示例代码）。
2. 是否存在外部 http(s) 请求（课件应完全离线）。
3. 每篇是否具备 slides/index.html 与 examples/index.html。

用法：python3 scripts/check-links.py [--json]
退出码：0 全部通过；1 有问题。
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COURSES = ["前端框架课程", "Nodejs后端与中间件课程", "跨端与大前端课程"]
SKIP_DIRS = {"_archive", "coding-tasks", "node_modules", "scripts", ".git"}

STRIP_BLOCKS = [
    re.compile(r"<!--.*?-->", re.S),
    re.compile(r"<script\b[^>]*>.*?</script>", re.S | re.I),
    re.compile(r"<style\b[^>]*>.*?</style>", re.S | re.I),
    re.compile(r"<pre\b[^>]*>.*?</pre>", re.S | re.I),
    re.compile(r"<code\b[^>]*>.*?</code>", re.S | re.I),
]
ATTR = re.compile(r'(?:href|src)\s*=\s*"([^"]*)"', re.I)
EXTERNAL = re.compile(r"""\b(?:https?:)?//([a-zA-Z0-9][a-zA-Z0-9.-]+)""")
IGNORE_PREFIX = ("http://", "https://", "//", "data:", "mailto:", "tel:", "javascript:", "#")


def html_files():
    top = os.path.join(ROOT, "index.html")
    if os.path.isfile(top):
        yield top
    for c in COURSES:
        base = os.path.join(ROOT, c)
        for dp, dns, fns in os.walk(base):
            dns[:] = [d for d in dns if d not in SKIP_DIRS]
            for f in fns:
                if f.endswith(".html"):
                    yield os.path.join(dp, f)


def md_files():
    for name in ("README.md", "考核方案.md", "课程优化分析报告.md"):
        p = os.path.join(ROOT, name)
        if os.path.isfile(p):
            yield p
    for sub in ("contracts", "coding-tasks"):
        base = os.path.join(ROOT, sub)
        for dp, dns, fns in os.walk(base):
            dns[:] = [d for d in dns if d not in ("node_modules", "solution")]
            for f in fns:
                if f.endswith(".md"):
                    yield os.path.join(dp, f)


MD_LINK = re.compile(r"\[[^\]]*\]\(([^)\s]+)")


def check_markdown():
    broken = []
    for path in md_files():
        with open(path, encoding="utf-8") as f:
            text = f.read()
        for m in MD_LINK.finditer(text):
            url = m.group(1).strip()
            if url.startswith(IGNORE_PREFIX) or "{" in url:
                continue
            target = url.split("#")[0]
            if not target:
                continue
            full = os.path.normpath(os.path.join(os.path.dirname(path), target))
            if not os.path.exists(full):
                broken.append({"file": os.path.relpath(path, ROOT), "href": url})
    return broken


def check():
    broken, external, modules = [], [], []
    checked = 0
    for path in html_files():
        rel = os.path.relpath(path, ROOT)
        with open(path, encoding="utf-8") as f:
            raw = f.read()
        doc = raw
        for rx in STRIP_BLOCKS:
            doc = rx.sub("", doc)
        for m in ATTR.finditer(doc):
            url = m.group(1).strip()
            if not url or url.startswith(IGNORE_PREFIX) or "{" in url or "$" in url:
                continue
            checked += 1
            target = os.path.normpath(os.path.join(os.path.dirname(path), url.split("?")[0].split("#")[0]))
            if not os.path.exists(target):
                broken.append({"file": rel, "href": url})
        for m in EXTERNAL.finditer(doc):
            host = m.group(1)
            if (host.startswith("starmall") or host.startswith("localhost") or host == "api"
                    or host.endswith(".test") or host.endswith(".example")
                    or host in ("example.com", "example.org")):
                continue  # 业务示例 / 安全演示用的保留域名，不会真的联网
            external.append({"file": rel, "host": host})
        if os.path.basename(path) == "index.html":
            mod = os.path.dirname(os.path.dirname(path))
            if os.path.basename(os.path.dirname(path)) == "slides":
                modules.append(mod)
    # 每篇必备入口
    missing = []
    for mod in modules:
        for sub in ("slides/index.html", "examples/index.html"):
            if not os.path.isfile(os.path.join(mod, sub)):
                missing.append(os.path.join(os.path.relpath(mod, ROOT), sub))
    md_broken = check_markdown()
    return {
        "checked": checked,
        "broken": broken,
        "external": external,
        "modules": len(modules),
        "missingEntry": missing,
        "markdownBroken": md_broken,
    }


def main():
    r = check()
    as_json = "--json" in sys.argv
    if as_json:
        print(json.dumps(r, ensure_ascii=False, indent=2))
    else:
        print(f"篇目: {r['modules']}  HTML 本地引用: {r['checked']}")
        print(f"断链: {len(r['broken'])}")
        for b in r["broken"][:30]:
            print(f"  ✗ {b['file']} -> {b['href']}")
        print(f"外部请求: {len(r['external'])}")
        for e in r["external"][:30]:
            print(f"  ! {e['file']} -> {e['host']}")
        print(f"缺失入口: {len(r['missingEntry'])}")
        for m in r["missingEntry"]:
            print(f"  ✗ {m}")
        print(f"文档断链: {len(r['markdownBroken'])}")
        for m in r["markdownBroken"][:20]:
            print(f"  ✗ {m['file']} -> {m['href']}")
    ok = (not r["broken"] and not r["external"] and not r["missingEntry"]
          and not r["markdownBroken"])
    print("结果:", "PASS" if ok else "FAIL")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
