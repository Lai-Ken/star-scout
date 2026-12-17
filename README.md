# 星探 Star Scout

每天从 GitHub 找出正在冒头的新项目，用中文讲清楚它们是什么、能干什么、难在哪，汇总成本地网页，并同步进 Obsidian。

仓库地址：<https://github.com/Lai-Ken/star-scout>

## 它能做什么

- **卡片流**：每个项目一张中文解读卡，包含白话简介、能干什么、适合谁、亮点、注意点、安装步骤、上手难度说明和术语解释，并附 GitHub 原项目链接；支持分类切换、搜索、按语言/难度/热度筛选、收藏和排序。
- **项目总览表**：一键从卡片流切到表格，对比项目、分类、热度、上手难度、stars、抓取日期；同样支持搜索筛选，并可点列头升降序排列。
- **热度和上手难度分开**：热度 1–5 星依据 GitHub stars 区间；上手难度 1–5 星看安装和配置门槛，不把“火”当成“难”。
- **Obsidian 同步**：每次刷新成功后，把项目卡、名词解释页和当日日报写进 Obsidian 库的 `星探/` 文件夹，项目卡末尾自动链接同分类项目和相关名词。重复同步只写不删，已有笔记不会被删掉；库目录不存在就跳过，不影响网页刷新。
- **每日定时刷新**：后端提供刷新接口，15 分钟内重复刷新默认跳过；附带 `scripts/daily-refresh.mjs` 作为定时入口（作者本机用 macOS `launchd` 在每天 09:00 调用）。定时任务需要你在自己的电脑上用 `launchd` 或 `cron` 配置，仓库不代替你安装。

## 快速开始

需要 Node.js 18 或更新版本。**不需要 `npm install`**：没有第三方 npm 依赖，只用 Node 内置模块。

```bash
node server.mjs
```

然后浏览器打开 <http://127.0.0.1:31417/>。仓库自带已生成的 `data/translated.json`，启动后就能看到卡片和总览表。

- 服务只监听本机 `127.0.0.1:31417`，停止按 `Ctrl+C`。端口被占用时先停掉占用程序，或改 `server.mjs` 里的 `PORT`。
- 页面右上角「刷新」会请求 `POST /api/refresh`，重新抓 GitHub 并翻译。15 分钟内重复刷新会跳过；确需强制可执行 `curl -X POST 'http://127.0.0.1:31417/api/refresh?force=1'`。
- 在线刷新需要本机 FreeLLMAPI 网关可用并配好 `FREELMAPI_API_KEY`（见下文）。没有网关或密钥时仍能浏览已有数据，但无法完成新的在线翻译。

### 可选配置

| 名称 | 说明 |
|---|---|
| `GITHUB_TOKEN` 或 `GH_TOKEN` | 可选环境变量。设置后会带在 GitHub API 请求头里，提高调用限额；不设置也能用，只是限额更低。 |
| `OBSIDIAN_VAULT` | 可选环境变量，指定 Obsidian 库根目录。不设置时用 `lib/obsidian-sync.mjs` 和 `scripts/regen-v5.mjs` 里的默认路径（原配置指向作者本机，换机器请设置为你自己的库），例如 `OBSIDIAN_VAULT="$HOME/Obsidian/我的库" node server.mjs`。 |
| `keys.env` 中的 `FREELMAPI_API_KEY` | 本机密钥文件，只存在你自己的电脑上。`lib/gateway.mjs` 默认从 `~/Documents/.../密钥一键包/keys.env` 读取这一项；你的位置不同时改该文件里的 `KEYS_PATH`。翻译请求发往本机网关 `http://127.0.0.1:31415/v1`，默认模型 `auto`。 |

### 附带脚本

| 命令 | 作用 |
|---|---|
| `node scripts/daily-refresh.mjs` | 触发一次后端刷新并写一行日志到 `logs/daily-refresh.log`，最长等待 75 分钟。它不会自己启动后端，需先运行 `node server.mjs`。 |
| `node scripts/regen-v5.mjs` | 只读 `data/translated.json`，重新渲染 Obsidian 的项目卡与名词页；不重新抓取、不重新翻译、不删笔记、不改历史日报。 |
| `bash scripts/check-deps.sh` | 自检没有 `node_modules`、没有 npm 依赖、代码只导入 Node 内置模块。脚本目前把项目目录写死为作者本机路径，换目录后需先改其中的 `PROJECT_DIR`。 |

## 数据从哪来

- **GitHub 公共元数据**：`data/raw-projects.json` 保存项目名、描述、stars、语言、抓取时间及 README 首段摘要。数据来自 GitHub 公共 API，只读元数据和说明文本，不运行被收录项目的代码。
- **中文解读**：`data/translated.json` 在原始元数据上增加热度、上手难度和中文解读字段。译文和解读由本机 FreeLLMAPI 网关调用 AI 模型生成。个别项目翻译失败时会降级为保守中文，并标注 `translation_fallback` 与 `translation_error`，不冒充完整译文。
- **运行状态**：`data/sync-state.json` 只记录上次刷新/同步时间和数量，属于运行态文件，不纳入版本管理。

## 密钥与安全

- 仓库不包含任何真实 API key、token 或密码。`keys.env` 只留在本机，**不入库**，`.gitignore` 已排除 `keys.env`、`*.key`、`.env*` 等文件。
- 网关只从本机 `keys.env` 读 `FREELMAPI_API_KEY` 到内存用于请求，不打印、不写进数据文件或日志。请勿把自己的密钥贴到 issue、截图或提交里。
- `logs/`、`data/sync-state.json`、`node_modules/`、`.DS_Store` 和运行时临时文件同样不入库。

## 免责声明

本项目收录的数据、评分和中文译文由程序与 AI 自动生成，仅供参考，**可能有误、有遗漏或更新延迟**。项目热度、上手难度和分类只是辅助判断，不代表官方结论，也不构成使用、安全或投资建议。使用任何第三方项目前，请以原项目 README、许可证和代码为准。本项目与所收录项目的作者无关。
