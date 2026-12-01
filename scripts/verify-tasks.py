#!/usr/bin/env python3
"""独立验收所有 coding task：starter 必须全红，solution 覆盖后必须全绿。

做法：把每个任务复制到临时目录再跑，不动项目里的 src/。
用法：python3 scripts/verify-tasks.py [--only fe] [--verbose]
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TASKS = ROOT / "coding-tasks"


def run_tests(cwd: Path) -> tuple[bool, int, int, str]:
    """返回 (全部通过?, 通过数, 总数, 摘录)。"""
    proc = subprocess.run(
        ["npm", "test", "--silent"],
        cwd=cwd,
        capture_output=True,
        text=True,
        timeout=180,
        check=False,
    )
    out = proc.stdout + proc.stderr

    def grab(kind: str) -> int:
        # 兼容 TAP（# pass 10）与 spec（ℹ pass 10）两种 reporter
        hits = re.findall(rf"(?:^# {kind} |ℹ {kind}\s+)(\d+)", out, re.M)
        return int(hits[-1]) if hits else 0

    passed, failed = grab("pass"), grab("fail")
    total = passed + failed
    ok = proc.returncode == 0 and failed == 0 and total > 0
    tail = "\n".join([ln for ln in out.splitlines() if ln.strip()][-6:])
    return ok, passed, total, tail


def verify(task: Path, verbose: bool) -> dict:
    name = task.name
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp) / name
        shutil.copytree(task, work)
        red_ok, red_pass, red_total, red_tail = run_tests(work)

        solution = work / "solution"
        src = work / "src"
        sol_files = sorted(p for p in solution.glob("**/*") if p.is_file()) if solution.is_dir() else []
        if not sol_files:
            return {"name": name, "status": "no-solution", "detail": "缺少 solution/"}
        for f in sol_files:
            rel = f.relative_to(solution)
            # 绝大多数任务的 solution/ 镜像 src/；但像 nd-07 这种成品是根目录的 compose.yaml，
            # 此时应盖到任务根，而不是 src/。
            if (work / rel).exists() and rel.parts[0] != "src":
                target = work / rel
            else:
                target = src / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(f, target)

        green_ok, green_pass, green_total, green_tail = run_tests(work)

    status = "ok" if (red_total > 0 and red_total - red_pass > 0 and green_ok) else "bad"
    detail = []
    if red_total - red_pass == 0:
        detail.append(f"starter 也是绿的（{red_pass}/{red_total}），起不到练习作用")
    if red_total == 0:
        detail.append("starter 没跑出测试数")
    if not green_ok:
        detail.append(f"solution 未全绿（{green_pass}/{green_total}）")
        if verbose:
            detail.append(green_tail)
    return {
        "name": name,
        "status": status,
        "starter": f"{red_pass}/{red_total}",
        "solution": f"{green_pass}/{green_total}",
        "detail": "；".join(detail),
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="", help="只跑目录名以该前缀开头的任务，如 fe / nd / xd")
    ap.add_argument("--verbose", action="store_true")
    args = ap.parse_args()

    tasks = sorted(p for p in TASKS.iterdir() if p.is_dir() and p.name.startswith(args.only))
    if not tasks:
        print("没有匹配的任务目录", file=sys.stderr)
        return 1

    print(f"验收 {len(tasks)} 个 coding task（starter 应全红 → solution 应全绿）\n")
    results = []
    for task in tasks:
        r = verify(task, args.verbose)
        results.append(r)
        mark = "✅" if r["status"] == "ok" else "❌"
        print(f"{mark} {r['name']:26s} starter {r.get('starter', '-'):>7s} 通过  solution {r.get('solution', '-'):>7s}"
              + (f"  ← {r['detail']}" if r["detail"] else ""))

    ok = [r for r in results if r["status"] == "ok"]
    print(f"\n通过 {len(ok)}/{len(results)}")
    if len(ok) != len(results):
        print("失败清单：")
        for r in results:
            if r["status"] != "ok":
                print(f"  - {r['name']}: {r['detail']}")
        return 1

    print("\n| 任务 | starter（应失败） | solution（应全绿） |")
    print("| --- | --- | --- |")
    for r in results:
        print(f"| `{r['name']}` | {r['starter']} 通过 | {r['solution']} 通过 |")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
