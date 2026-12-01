#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""资源去重 + 字体自托管。

做什么：
1. 把每类共享资源的「唯一副本」归档到 _archive/（themes 全集 / demo-images / fx）。
2. 删除 22 份重复：
   - assets/themes/ 只保留 6 个精选主题（其余 0 引用，删）
   - assets/demo-images/（154 张占位 SVG，0 引用，删）
   - assets/animations/fx/ + fx-runtime.js（0 引用，删）
   - 所有 .DS_Store
3. 字体去掉 Google Fonts @import，base.css 换成本机系统字体栈；fonts.css 留说明。

用法：
  python3 scripts/cleanup-assets.py --dry-run    # 只看会动什么
  python3 scripts/cleanup-assets.py              # 执行
"""
import argparse
import os
import shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COURSES = ["前端框架课程", "Nodejs后端与中间件课程", "跨端与大前端课程"]
ARCHIVE = os.path.join(ROOT, "_archive")

KEEP_THEMES = {
    "minimal-white.css", "corporate-clean.css", "blueprint.css",
    "tokyo-night.css", "dracula.css", "academic-paper.css",
}

FONT_SANS = ("system-ui,-apple-system,'Segoe UI','PingFang SC','Hiragino Sans GB',"
             "'Microsoft YaHei','Noto Sans SC',Helvetica,Arial,sans-serif")
FONT_SERIF = ("'Songti SC','Source Han Serif SC','Noto Serif SC',Georgia,"
              "'Times New Roman',serif")
FONT_MONO = ("ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace")

FONTS_CSS = """/* html-ppt :: 本机字体栈（不再请求 Google Fonts，断网零外部请求）
 * 字体族名保留在 base.css 的 --font-sans / --font-serif / --font-mono 中。
 * 想换展示字体：把 .woff2 放进本目录，再用 @font-face 在此声明即可。
 */
"""


def walk_modules():
    for c in COURSES:
        cdir = os.path.join(ROOT, c)
        if not os.path.isdir(cdir):
            continue
        for d in sorted(os.listdir(cdir)):
            p = os.path.join(cdir, d)
            if os.path.isdir(p) and os.path.isdir(os.path.join(p, "slides")):
                yield p


def human(n):
    for unit in ("B", "KB", "MB"):
        if n < 1024:
            return f"{n:.0f}{unit}"
        n /= 1024
    return f"{n:.1f}GB"


def size_of(path):
    if os.path.isfile(path):
        return os.path.getsize(path)
    total = 0
    for dp, _, fs in os.walk(path):
        for f in fs:
            try:
                total += os.path.getsize(os.path.join(dp, f))
            except OSError:
                pass
    return total


def archive_once(src, rel):
    """把一份唯一副本复制进 _archive/rel（已存在则跳过）。"""
    dst = os.path.join(ARCHIVE, rel)
    if os.path.exists(dst):
        return False
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    if os.path.isdir(src):
        shutil.copytree(src, dst)
    else:
        shutil.copy2(src, dst)
    return True


def handle_themes(mod, dry):
    themes = os.path.join(mod, "assets", "themes")
    if not os.path.isdir(themes):
        return 0, 0
    removed = kept_bytes = 0
    for f in sorted(os.listdir(themes)):
        if not f.endswith(".css"):
            continue
        fp = os.path.join(themes, f)
        if f in KEEP_THEMES:
            kept_bytes += os.path.getsize(fp)
            continue
        removed += os.path.getsize(fp)
        if not dry:
            os.remove(fp)
    return removed, kept_bytes


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    dry = args.dry_run

    mods = list(walk_modules())
    print(f"篇目 {len(mods)} 个{'（dry-run）' if dry else ''}")

    # 1) 归档唯一副本
    first = mods[0]
    jobs = [
        (os.path.join(first, "assets", "themes"), "_archive/themes-all"),
        (os.path.join(first, "assets", "demo-images"), "_archive/demo-images"),
        (os.path.join(first, "assets", "animations", "fx"), "_archive/animations-fx"),
    ]
    for src, rel in jobs:
        if os.path.exists(src):
            if dry:
                print(f"[dry] 归档 {os.path.relpath(src, ROOT)} -> {rel}")
            else:
                done = archive_once(src, rel)
                print(f"{'归档' if done else '已存在'} {rel}")

    # 2) 删重复主题
    total_removed = total_kept = 0
    for m in mods:
        r, k = handle_themes(m, dry)
        total_removed += r
        total_kept += k
    print(f"themes: 删除 {human(total_removed)}，保留 6 个/篇 {human(total_kept)}")

    # 3) 删 demo-images / fx / fx-runtime / .DS_Store
    demo_removed = fx_removed = ds_removed = 0
    for m in mods:
        demo = os.path.join(m, "assets", "demo-images")
        if os.path.isdir(demo):
            demo_removed += size_of(demo)
            if not dry:
                shutil.rmtree(demo)
        fx = os.path.join(m, "assets", "animations", "fx")
        if os.path.isdir(fx):
            fx_removed += size_of(fx)
            if not dry:
                shutil.rmtree(fx)
        fxr = os.path.join(m, "assets", "animations", "fx-runtime.js")
        if os.path.isfile(fxr):
            fx_removed += os.path.getsize(fxr)
            if not dry:
                os.remove(fxr)
    for dp, dns, fns in os.walk(ROOT):
        if "_archive" in dp or "coding-tasks" in dp or "node_modules" in dp:
            continue
        for f in fns:
            if f == ".DS_Store":
                fp = os.path.join(dp, f)
                ds_removed += os.path.getsize(fp)
                if not dry:
                    os.remove(fp)
    print(f"demo-images: 删除 {human(demo_removed)}")
    print(f"fx + fx-runtime: 删除 {human(fx_removed)}")
    print(f".DS_Store: 删除 {human(ds_removed)}")
    print(f"合计回收 {human(total_removed + demo_removed + fx_removed + ds_removed)}")

    # 4) 字体
    changed = 0
    for m in mods:
        base = os.path.join(m, "assets", "base.css")
        if not os.path.isfile(base):
            continue
        with open(base, encoding="utf-8") as f:
            css = f.read()
        orig = css
        lines = css.split("\n")
        for i, line in enumerate(lines):
            s = line.strip()
            if s.startswith("--font-sans:"):
                lines[i] = f"  --font-sans: {FONT_SANS};"
            elif s.startswith("--font-serif:"):
                lines[i] = f"  --font-serif: {FONT_SERIF};"
            elif s.startswith("--font-mono:"):
                lines[i] = f"  --font-mono: {FONT_MONO};"
        css = "\n".join(lines)
        if css != orig:
            changed += 1
            if not dry:
                with open(base, "w", encoding="utf-8") as f:
                    f.write(css)
        fonts = os.path.join(m, "assets", "fonts.css")
        if os.path.isfile(fonts):
            with open(fonts, encoding="utf-8") as f:
                old = f.read()
            if old != FONTS_CSS:
                if not dry:
                    with open(fonts, "w", encoding="utf-8") as f:
                        f.write(FONTS_CSS)
    print(f"字体: {changed} 份 base.css 改为系统字体栈，{len(mods)} 份 fonts.css 去掉 Google Fonts")


if __name__ == "__main__":
    main()
