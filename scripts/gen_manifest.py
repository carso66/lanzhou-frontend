#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成 manifest.json：课程/篇目/学时/先修/学习路径/排期/技术基线。
用法：python3 scripts/gen_manifest.py
改篇目信息只改本文件，不要手改 manifest.json。
"""
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FE = "前端框架课程"
ND = "Nodejs后端与中间件课程"
XD = "跨端与大前端课程"

# (id, course, order, title, dir, pages, examples, quiz, hours, prereq, role, focus, task)
MODULES = [
    ("fe-01", FE, 1, "Web 运行机制与前端开发基础", "前端框架课程_第一篇_基础篇", 28, 7, 10, 2.5, [],
     "打地基：从输入 URL 到像素、事件循环与渲染、CSS 布局、模块化，后面所有篇目的共同语言。",
     ["浏览器渲染", "事件循环", "CSS 布局", "模块化"], "fe-01-render-pipeline"),
    ("fe-02", FE, 2, "框架核心思想与工程化", "前端框架课程_第二篇_框架思想与工程化", 25, 6, 10, 2.0, ["fe-01"],
     "只讲框架「为什么这么设计」：声明式 UI、响应式、虚拟 DOM、编译期与运行时。与第五篇分工：这里讲原理，第五篇讲落地。",
     ["声明式 UI", "响应式原理", "虚拟 DOM", "构建工具"], "fe-02-reactivity-engine"),
    ("fe-03", FE, 3, "React 核心原理与电商实战", "前端框架课程_第三篇_React核心实战", 26, 6, 10, 2.0, ["fe-02"],
     "React 主线起点：JSX、useState 不可变更新、列表 Key、受控表单、useEffect 防竞态，落到 StarMall 交易台。",
     ["JSX", "useState", "列表 Key", "useEffect"], "fe-03-react-cart"),
    ("fe-04", FE, 4, "Vue 3 响应式核心与同题实战", "前端框架课程_第四篇_Vue3响应式实战", 28, 6, 10, 2.0, ["fe-02"],
     "与第三篇同题异构：reactive/ref、模板编译、组合式 API、computed/watch，和 React 逐页对照。",
     ["reactive/ref", "组合式 API", "模板编译", "computed"], "fe-04-vue-cart"),
    ("fe-05", FE, 5, "中大型工程生态与 TypeScript", "前端框架课程_第五篇_工程生态与TypeScript", 28, 6, 10, 2.0, ["fe-02"],
     "承接第二篇的工程部分、不重复原理：包管理、TypeScript、Lint/测试、Monorepo 与团队协作。",
     ["TypeScript", "包管理", "Lint/测试", "Monorepo"], "fe-05-ts-utils"),
    ("fe-06", FE, 6, "Next.js 全栈与混合渲染", "前端框架课程_第六篇_Nextjs全栈与渲染", 26, 6, 10, 2.0, ["fe-03", "fe-05"],
     "渲染模式的落点：App Router、SSR/SSG/RSC、数据获取与缓存，把前端推到全栈边界。",
     ["App Router", "SSR/SSG", "RSC", "数据缓存"], "fe-06-next-data-cache"),
    ("fe-07", FE, 7, "上线部署、性能优化与选型", "前端框架课程_第七篇_上线优化与选型指南", 23, 6, 10, 2.0, ["fe-03", "fe-06"],
     "上线视角：部署与 CI、Core Web Vitals、安全基线、框架选型。内容偏综合，建议拆成「部署与性能」「安全与选型」两次讲。",
     ["部署/CI", "Core Web Vitals", "安全基线", "选型"], "fe-07-web-vitals"),
    ("fe-08", FE, 8, "从 0 到 1 双端电商实战大作业", "前端框架课程_第八篇_从0到1双端电商实战大作业", 32, 6, 0, 2.0,
     ["fe-06", "nd-06"],
     "毕业大作业：需求拆解、领域模型、16 项端到端验收。接口契约与 Node 第八篇共用，配套 rubric 评分。",
     ["需求拆解", "领域建模", "端到端验收", "双端联调"], None),
    ("nd-01", ND, 1, "运行时基础与原生 HTTP", "Nodejs课程_第一篇_运行时基础与原生HTTP", 24, 6, 10, 2.0, [],
     "服务端地基：事件循环六阶段、Buffer/Stream、原生 http，先把「Node 到底怎么跑」讲透。",
     ["事件循环", "Stream", "原生 HTTP", "进程模型"], "nd-01-event-loop"),
    ("nd-02", ND, 2, "Express 与 Koa 中间件演进", "Nodejs课程_第二篇_Express与Koa中间件演进", 24, 6, 10, 2.0, ["nd-01"],
     "中间件演进：Express 4 → 5 与 Koa 洋葱模型对比，重点是错误处理与异步链路。主示例应迁到 Express 5，Koa 留作对比。",
     ["Express 5", "Koa 洋葱模型", "错误处理", "中间件顺序"], "nd-02-middleware-chain"),
    ("nd-03", ND, 3, "MySQL 关系建模与 ORM 事务", "Nodejs课程_第三篇_MySQL关系建模与ORM事务", 26, 6, 10, 2.0, ["nd-02"],
     "数据层核心：关系建模、索引、ORM、事务与隔离级别，StarMall 订单与库存落库。",
     ["关系建模", "索引", "事务", "隔离级别"], "nd-03-mysql-tx"),
    ("nd-04", ND, 4, "Redis 高性能缓存与 MongoDB", "Nodejs课程_第四篇_Redis高性能中间件与MongoDB", 26, 6, 10, 2.0, ["nd-03"],
     "缓存与文档库：Redis 数据结构、缓存穿透/击穿/雪崩、MongoDB 建模取舍，解决热点与幂等。",
     ["Redis 数据结构", "缓存三兄弟", "MongoDB 建模", "分布式锁"], "nd-04-cache-invalidation"),
    ("nd-05", ND, 5, "NestJS 企业级架构与五层切面", "Nodejs课程_第五篇_NestJS企业级架构与五层切面", 28, 6, 10, 2.0, ["nd-02", "nd-03"],
     "企业级架构：NestJS 模块/DI、五层切面、DTO 校验、拦截器与异常过滤器。",
     ["模块/DI", "五层切面", "DTO 校验", "拦截器"], "nd-05-nest-di"),
    ("nd-06", ND, 6, "JWT 双令牌安全与消息队列", "Nodejs课程_第六篇_JWT双令牌安全与消息队列中间件", 26, 6, 10, 2.0, ["nd-05"],
     "安全与异步：JWT 双令牌轮换、越权防护、消息队列削峰与最终一致。",
     ["JWT 双令牌", "刷新与吊销", "消息队列", "最终一致"], "nd-06-jwt-rotation"),
    ("nd-07", ND, 7, "可观测运维、Docker 编排与架构选型", "Nodejs课程_第七篇_Docker容器编排与高可用运维", 24, 6, 10, 2.0, ["nd-05", "nd-06"],
     "上线运维综合篇：可观测、日志、安全、Docker 编排、测试与架构选型。内容过载，建议拆成「可观测与 Docker」「安全与选型」两次。",
     ["可观测", "Docker Compose", "高可用", "测试"], "nd-07-compose"),
    ("nd-08", ND, 8, "从 0 到 1 高并发电商后端实战大作业", "Nodejs课程_第八篇_从0到1高并发电商后端实战大作业", 30, 6, 0, 2.0, ["nd-07"],
     "毕业大作业：需求、容量估算、限流降级与压测验收。与前端第八篇共用 OpenAPI/ERD，联调才是真联调。",
     ["容量估算", "限流降级", "压测", "一致性"], None),
    ("xd-01", XD, 1, "大前端全景与混合容器", "大前端课程_第一篇_大前端全景与混合容器", 22, 6, 10, 2.0, [],
     "全景与选型：WebView/混合容器、JSBridge、多端协同。学完能做技术选型、能协作，不承诺原生从零开发。",
     ["混合容器", "JSBridge", "多端协同", "选型"], "xd-01-safe-area"),
    ("xd-02", XD, 2, "Android 原生与 Jetpack Compose", "大前端课程_第二篇_Android原生与Compose实战", 22, 6, 10, 2.0, ["xd-01"],
     "Android 原生入门：Compose 声明式 UI、状态与重组、Navigation。22 页只够建立心智模型，实战以改为主。",
     ["Compose", "重组", "状态提升", "Navigation"], "xd-02-recomposition"),
    ("xd-03", XD, 3, "iOS 原生与 SwiftUI", "大前端课程_第三篇_iOS原生与SwiftUI实战", 22, 6, 10, 2.0, ["xd-01"],
     "iOS 原生入门：SwiftUI 声明式视图、@State/@Binding、布局与导航，与 Compose 逐点对照。",
     ["SwiftUI", "@State/@Binding", "布局", "导航"], "xd-03-swiftui-binding"),
    ("xd-04", XD, 4, "React Native 新架构与跨端实战", "大前端课程_第四篇_ReactNative跨端实战", 22, 6, 10, 2.0, ["fe-03", "xd-01"],
     "RN 新架构：Fabric/TurboModules、Expo 工具链、真机调试与打包。默认学员已具备 React 基础。",
     ["Fabric", "TurboModules", "Expo", "真机调试"], "xd-04-rn-cart"),
    ("xd-05", XD, 5, "Flutter 自绘引擎与 Dart", "大前端课程_第五篇_Flutter自绘引擎与Dart实战", 22, 6, 10, 2.0, ["xd-01"],
     "Flutter 对比线：自绘引擎、Widget 树、状态管理与性能边界。定位是「看得懂、能评估」，不承诺从零实战。",
     ["Widget 树", "自绘引擎", "状态管理", "性能"], "xd-05-flutter-layout"),
    ("xd-06", XD, 6, "桌面跨端与多端架构", "大前端课程_第六篇_桌面跨端与多端架构实战", 22, 6, 10, 2.0, ["xd-01"],
     "桌面与多端架构：Electron/Tauri 取舍、进程模型、多端代码复用与发布，含综合项目收尾。",
     ["Electron", "Tauri", "进程模型", "多端复用"], "xd-06-desktop-ipc"),
]

COURSES = [
    ("fe", FE, "Web 前端主线（必学）", "1–3 年前端开发",
     f"{FE}/课程总目录_StarMall全8篇导航.html", "毕业大作业"),
    ("nd", ND, "服务端主线（全栈方向必学，纯前端选学 1–4、6 篇）", "1–3 年前端 / 全栈",
     f"{ND}/课程总目录_StarMall_Nodejs后端全8篇导航.html", "毕业大作业"),
    ("xd", XD, "终端扩展（选学，建议在 React/TS 之后）", "有 Web 基础、需要选型或跨端协作",
     f"{XD}/课程总目录_StarMall跨端与大前端全6篇导航.html", "综合项目"),
]

PATHS = [
    ("frontend", "纯前端方向", ["fe-01", "fe-02", "fe-03", "fe-04", "fe-05", "fe-06", "fe-07", "fe-08", "nd-01", "nd-05", "nd-06"],
     "Node 只选学运行机制、NestJS 架构与安全三篇，够看懂接口即可。"),
    ("fullstack", "全栈方向",
     ["fe-01", "fe-02", "fe-03", "nd-01", "nd-02", "nd-03", "fe-05", "nd-05", "nd-06", "fe-06", "fe-07", "nd-07", "fe-08", "nd-08"],
     "前后端大作业共用同一份 OpenAPI/ERD，按阶段交替推进。"),
    ("architect", "技术负责人 / 架构方向",
     ["fe-01", "fe-02", "fe-03", "fe-04", "nd-03", "nd-04", "nd-05", "nd-07", "fe-07", "xd-01", "xd-06"],
     "不做全量大作业，以选型、评审与架构设计为验收。"),
    ("crossend", "跨端 / 终端方向",
     ["fe-01", "fe-03", "fe-05", "xd-01", "xd-04", "xd-02", "xd-03", "xd-05", "xd-06"],
     "RN 为主线做深，Compose/SwiftUI 只到能读能改。"),
]

SCHEDULES = [
    {"id": "bootcamp-10d", "name": "10 天集训（7 学时/天）", "totalDays": 10, "totalHours": 70,
     "plan": [
         {"day": 1, "modules": ["fe-01", "fe-02"]},
         {"day": 2, "modules": ["fe-03", "fe-04"]},
         {"day": 3, "modules": ["fe-05", "fe-06"]},
         {"day": 4, "modules": ["fe-07", "nd-01"]},
         {"day": 5, "modules": ["nd-02", "nd-03"]},
         {"day": 6, "modules": ["nd-04", "nd-05"]},
         {"day": 7, "modules": ["nd-06", "nd-07"]},
         {"day": 8, "modules": ["fe-08"], "note": "大作业启动 + 中期评审"},
         {"day": 9, "modules": ["nd-08"], "note": "双端联调"},
         {"day": 10, "modules": ["fe-08", "nd-08"], "note": "答辩与结业"},
     ]},
    {"id": "semester-16w", "name": "16 周学期（每周 4 学时）", "totalWeeks": 16, "totalHours": 64,
     "plan": [
         {"week": 1, "modules": ["fe-01"]},
         {"week": 2, "modules": ["fe-02"]},
         {"week": 3, "modules": ["fe-03"]},
         {"week": 4, "modules": ["fe-04"]},
         {"week": 5, "modules": ["fe-05"], "note": "阶段里程碑 1：前端基础与框架"},
         {"week": 6, "modules": ["fe-06"]},
         {"week": 7, "modules": ["fe-07"]},
         {"week": 8, "modules": ["nd-01", "nd-02"], "note": "大作业开题"},
         {"week": 9, "modules": ["nd-03"]},
         {"week": 10, "modules": ["nd-04"]},
         {"week": 11, "modules": ["nd-05"], "note": "阶段里程碑 2：服务端核心"},
         {"week": 12, "modules": ["nd-06"]},
         {"week": 13, "modules": ["nd-07"]},
         {"week": 14, "modules": ["fe-08", "nd-08"], "note": "双端联调周"},
         {"week": 15, "modules": ["xd-01", "xd-04"], "note": "选修周"},
         {"week": 16, "modules": ["fe-08", "nd-08"], "note": "答辩、结业与补考"},
     ]},
]

BASELINE = {
    "note": "课程代码以该基线为准；React / Vue / Express / 跨端两篇已在篇末附技术基线页（截至 2026-11 核对），其余篇目沿用正文表述。每期开课前复核一次；本期考核前 T-7 冻结正文、T-3 冻结题库。",
    "node": "22 LTS+", "react": "19", "next": "15+", "vue": "3.5+", "nestjs": "11+",
    "express": "5.x", "typescript": "5.x", "vite": "6+", "flutter": "3.29+",
    "reactNative": "0.8x + Expo", "android": "Compose BOM 2025+", "ios": "SwiftUI (iOS 17+)",
    "harmony": "ArkTS / ArkUI（跨端两篇已补基线页）",
}


def deck_pages(rel_dir, fallback):
    """页数以 slides 实际 section 数为准，取不到时退回表里的值。"""
    path = os.path.join(ROOT, rel_dir, "slides", "index.html")
    try:
        html = open(path, encoding="utf-8").read()
    except OSError:
        return fallback
    n = len(re.findall(r'<section class="slide', html))
    return n or fallback


def module_dict(m):
    (mid, course, order, title, dirname, pages, ex, quiz, hours,
     prereq, role, focus, task) = m
    d = {
        "id": mid, "order": order, "title": title,
        "dir": f"{course}/{dirname}",
        "slides": f"{course}/{dirname}/slides/index.html",
        "examples": f"{course}/{dirname}/examples/index.html",
        "pages": deck_pages(f"{course}/{dirname}", pages),
        "examplesCount": ex, "quiz": quiz, "hours": hours,
        "projectHours": 8 if mid in ("fe-08", "nd-08", "xd-06") else 0,
        "prereq": prereq, "role": role, "focus": focus,
        "codingTask": f"coding-tasks/{task}" if task else None,
        "codingTaskStatus": "ready" if task else ("project" if mid in ("fe-08", "nd-08") else "planned"),
    }
    return d


def main():
    courses = []
    for cid, name, role, audience, catalog, project_label in COURSES:
        mods = [module_dict(m) for m in MODULES if m[1] == name]
        mods.sort(key=lambda x: x["order"])
        courses.append({
            "id": cid, "name": name, "role": role, "audience": audience,
            "catalog": catalog,
            "contactHours": round(sum(x["hours"] for x in mods), 1),
            "projectHours": sum(x["projectHours"] for x in mods),
            "projectLabel": project_label,
            "modules": mods,
        })

    total_contact = round(sum(c["contactHours"] for c in courses), 1)
    total_project = sum(c["projectHours"] for c in courses)
    data = {
        "name": "StarMall 前端培训课程包",
        "version": "1.3.0",
        "updatedAt": "2026-11-29",
        "case": {"name": "StarMall 星选优品",
                 "desc": "买家交易、商家履约、权限、订单状态机、库存与 GMV，22 篇共用同一条业务主线。"},
        "delivery": {"format": "单文件夹、离线 HTML、零第三方依赖", "entry": "index.html",
                     "note": "每个篇目文件夹可单独分发；断网可打开，无外部请求。"},
        "counts": {
            "courses": 3,
            "modules": len(MODULES),
            "pages": sum(module_dict(m)["pages"] for m in MODULES),
            "examples": sum(m[6] for m in MODULES),
            "quiz": sum(m[7] for m in MODULES),
            "contactHours": total_contact,
            "projectHours": total_project,
            "totalHours": round(total_contact + total_project, 1),
        },
        "courses": courses,
        "learningPaths": [
            {"id": i, "name": n, "modules": mods, "note": note} for i, n, mods, note in PATHS
        ],
        "schedules": SCHEDULES,
        "exam": {
            "date": "2026-12-27",
            "status": "待定",
            "mode": "按学员路径分别考核",
            "schedule": "考核倒排期.md",
            "cards": "答辩抽题卡/index.html",
            "note": "4 周冲刺：W1 立基线→W2 任务+开题→W3 主链路+中期→W4 终评+彩排；T-7 冻结正文、T-3 冻结题库。",
        },
        "baseline": BASELINE,
        "documents": {
            "readme": "README.md",
            "map": "index.html",
            "assessment": "考核方案.md",
            "schedule": "考核倒排期.md",
            "defenseCards": "答辩抽题卡/index.html",
            "rubrics": "考核方案.md#附录-a-大作业评分表rubric",
            "contracts": "contracts/README.md",
            "analysis": "课程优化分析报告.md",
            "codingTasks": "coding-tasks/README.md",
        },
    }
    out = os.path.join(ROOT, "manifest.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print("written", out)
    print(json.dumps(data["counts"], ensure_ascii=False))
    for c in courses:
        print(c["id"], c["name"], c["contactHours"], "h +", c["projectHours"], "h project",
              len(c["modules"]), "modules")


if __name__ == "__main__":
    main()
