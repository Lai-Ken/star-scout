// server.mjs — 星探本地后端（零 npm，只用 Node 内置模块）
// 监听 127.0.0.1:31417，做两件事：
//   1) 静态托管 web/（同源 HTTP，避开 file:// 限制）
//   2) GET /api/data   → 原样返回 data/translated.json
//      POST /api/refresh → 重新抓 GitHub + FreeLLMAPI 翻译，原子写回两份 JSON，返回新数据
// key 只由 lib/gateway.mjs 从 keys.env 读进内存，绝不打印/写入文件/放进响应。

import http from 'node:http';
import { readFile, writeFile, rename, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, extname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGateway } from './lib/gateway.mjs';
import { heatOf, resolveDifficulty } from './lib/scoring.mjs';
import { generateFallback, isValidTranslation } from './lib/fallback.mjs';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const WEB_DIR = join(ROOT, 'web');
const DATA_DIR = join(ROOT, 'data');
const RAW_FILE = join(DATA_DIR, 'raw-projects.json');
const TRANSLATED_FILE = join(DATA_DIR, 'translated.json');
const SYNC_STATE_FILE = join(DATA_DIR, 'sync-state.json');
const HOST = '127.0.0.1';
const PORT = 31417;
const SKIP_WINDOW_MS = 15 * 60 * 1000; // 15 分钟内重复刷新直接跳过

const CJK = /[\u4e00-\u9fff]/;
const PER_ITEM_TIMEOUT_MS = 45000;

// ---------- 工具 ----------
function log(...args) {
  // 只记录时间与普通状态，绝不记录 key / 请求头
  console.log(new Date().toISOString().slice(11, 19), ...args);
}

async function atomicWriteJson(file, value) {
  const tmp = join(DATA_DIR, '.' + file.split(sep).pop() + '.tmp');
  await writeFile(tmp, JSON.stringify(value, null, 2) + '\n', 'utf8');
  await rename(tmp, file);
}

async function readJsonFile(file, fallback) {
  if (!existsSync(file)) return fallback;
  const raw = await readFile(file, 'utf8');
  if (!raw.trim()) return fallback;
  return JSON.parse(raw);
}

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} 超时（${Math.round(ms / 1000)}s）`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// ---------- GitHub 抓取（官方免费 API） ----------
async function fetchGitHubProjects() {
  const since = new Date();
  since.setDate(since.getDate() - 7);
  const sinceStr = since.toISOString().split('T')[0];
  const url = 'https://api.github.com/search/repositories?q=created:>' + sinceStr +
    '&sort=stars&order=desc&per_page=10';

  const headers = {
    'User-Agent': 'StarScout-Server/0.1',
    'Accept': 'application/vnd.github.v3+json',
  };
  // 有 token 就带上，搜索限额会高很多；没有也能用（未认证 10 次/分钟）
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (token) headers.Authorization = 'Bearer ' + token;

  let res = await fetch(url, { headers });
  let txt = '';
  if (!res.ok) {
    txt = await res.text();
    // 未认证搜索接口撞限流：等重置后自动重试一次，别让用户看到一次假失败
    if (res.status === 403 && /rate limit/i.test(txt)) {
      const reset = Number(res.headers.get('x-ratelimit-reset') || 0) * 1000;
      const waitMs = Math.min(Math.max(reset - Date.now() + 1000, 3000), 65000);
      log(`GitHub 搜索限流，等 ${Math.round(waitMs / 1000)}s 后重试一次`);
      await new Promise((r) => setTimeout(r, waitMs));
      res = await fetch(url, { headers });
      if (!res.ok) {
        txt = await res.text();
        throw new Error('GitHub API 返回 ' + res.status + ': ' + txt.slice(0, 200));
      }
    } else {
      throw new Error('GitHub API 返回 ' + res.status + ': ' + txt.slice(0, 200));
    }
  }
  const data = await res.json();
  return data.items || [];
}

// 优先用探手的扩展抓取 lib/fetch-projects.mjs（动态 import）；
// 模块不存在或报错时回退内置抓取，保证服务不崩。
async function loadProjects() {
  try {
    const mod = await import('./lib/fetch-projects.mjs');
    if (typeof mod.fetchProjects === 'function') {
      const list = await mod.fetchProjects();
      if (Array.isArray(list) && list.length) {
        log(`抓取来源：探手模块 lib/fetch-projects.mjs（${list.length} 项）`);
        return list;
      }
      log('探手模块返回空，回退内置抓取');
    } else {
      log('lib/fetch-projects.mjs 未导出 fetchProjects，回退内置抓取');
    }
  } catch (err) {
    log('探手模块不可用，回退内置抓取：' + (err && err.message ? err.message : err));
  }
  return fetchGitHubProjects();
}

async function fetchReadmeExcerpt(owner, repo) {
  for (const rel of [`${owner}/${repo}/master/README.md`, `${owner}/${repo}/main/README.md`]) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const r = await fetch('https://raw.githubusercontent.com/' + rel, {
        headers: { 'User-Agent': 'StarScout-Server' },
        signal: controller.signal,
      });
      if (r.status === 200) {
        const d = await r.text();
        return d.split(/\n\n/)[0].slice(0, 300);
      }
    } catch { /* README 拿不到或超时不算失败 */ }
    finally { clearTimeout(timer); }
  }
  return '';
}

// ---------- 翻译 ----------
function parseJson(text) {
  const cleaned = String(text).replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/i, '').trim();
  const s = cleaned.indexOf('{');
  const e = cleaned.lastIndexOf('}');
  if (s < 0 || e < s) throw new Error('模型未返回 JSON');
  const body = cleaned.slice(s, e + 1);
  try {
    return JSON.parse(body);
  } catch {
    return JSON.parse(body.replace(/\/\/[^\n]*/g, '').replace(/,\s*([}\]])/g, '$1'));
  }
}

function contentOf(body) {
  const ch = body && body.choices && body.choices[0];
  if (!ch) return '';
  if (ch.message && typeof ch.message.content === 'string') return ch.message.content;
  if (ch.delta) return ch.delta.content || '';
  return '';
}

const EXAMPLE = `示例（仅格式参考）：{"purpose":"让你在安卓手机直接打开苹果应用","strengths":["不用刷机改系统，普通手机就能试","点开就能用，操作门槛低"],"pitfalls":["手机要留较多存储空间","部分应用可能卡顿"],"install":[{"text":"下载安装包","explanation":"从项目页拿到打包文件"}],"terms":[{"term":"刷机","explanation":"把手机系统整个换成另一个版本，有风险"}]}`;

function buildMessages(project) {
  const sys = '你是中文科技编辑，面向完全不懂代码的人写。只用中文，禁止照抄英文原句。输出纯 JSON，不要代码块。';
  const user = `为下面 GitHub 项目写四块中文介绍。键固定：purpose, strengths, pitfalls, install, terms。
要求：purpose 不超过30个汉字，自然中文，不能有英文字母和专业名词；strengths、pitfalls 各2到3条完整中文句子；install 数组每项含 text 和 explanation 全中文；terms 数组每项含 term 和 explanation 白话解释，正文专业名词必须解释，没有给空数组。
${EXAMPLE}
项目名：${project.full_name}
简介：${project.description || '无'}
README 摘要：${project.readme_excerpt || '无'}
只输出 JSON。`;
  return [
    { role: 'system', content: sys },
    { role: 'user', content: user },
  ];
}

function normalizeTranslation(b) {
  const toList = (v) => (Array.isArray(v) ? v.map(String) : v ? [String(v)] : []);
  let purpose = String(b.purpose || '').replace(/[A-Za-z]+/g, '').trim();
  if (purpose.length > 30) purpose = purpose.slice(0, 30);
  if (!purpose || !CJK.test(purpose)) purpose = '一个帮你省事的开源小工具';

  const clean = (arr) => toList(arr).filter((s) => CJK.test(s)).slice(0, 3);
  let strengths = clean(b.strengths);
  let pitfalls = clean(b.pitfalls);
  if (strengths.length < 2) strengths = ['开源免费，普通人也能自己拿来用', '功能集中，不需要太多额外配置'];
  if (pitfalls.length < 2) pitfalls = ['需要一点动手能力，第一次装可能要试几次', '文档多为英文，遇到问题要自己查'];

  let install = Array.isArray(b.install)
    ? b.install.map((step) => (typeof step === 'string'
      ? { text: step, explanation: '' }
      : { text: String(step.text || step.command || ''), explanation: String(step.explanation || '') }))
      .filter((s) => s.text)
    : [];
  if (!install.length) install = [
    { text: '打开项目主页', explanation: '在 GitHub 找到项目并读说明' },
    { text: '按说明安装依赖', explanation: '照文档把运行需要的东西装好' },
  ];

  const terms = Array.isArray(b.terms)
    ? b.terms
      .map((t) => ({ term: String(t.term || ''), explanation: String(t.explanation || '') }))
      .filter((t) => t.term && CJK.test(t.explanation))
    : [];

  const text = (purpose + strengths.join('') + pitfalls.join('')).toLowerCase();
  const tags = [];
  if (/交易|赚钱|量化|投资|股票/.test(text)) tags.push('能赚钱');
  if (/学习|教程|数学|公式|入门/.test(text)) tags.push('能学习');
  if (!tags.length) tags.push('能直接用');

  return { purpose, strengths, pitfalls, install, terms, tags };
}

async function translateOne(gateway, project) {
  const body = await withTimeout(
    gateway.chatCompletion(buildMessages(project), { model: 'auto', temperature: 0.5 }),
    PER_ITEM_TIMEOUT_MS,
    project.full_name,
  );
  const content = contentOf(body);
  if (!content) throw new Error('模型返回空内容');
  return normalizeTranslation(parseJson(content));
}

// ---------- 刷新主流程 ----------
let refreshing = false;

const SIX_FIELDS = ['what', 'canDo', 'audience', 'difficultyNote', 'difficultyConfig', 'difficultyInstall'];

// 新译文缺 v0.5 六字段 / terms / install 时，从旧条目补；旧条目也没有则返回待补标记，不留空。
function inheritOldTranslation(translation, oldTranslation) {
  const merged = { ...(translation || {}) };
  const old = oldTranslation || {};
  const pending = [];
  for (const key of SIX_FIELDS) {
    if (!merged[key] && old[key]) merged[key] = old[key];
    if (!merged[key]) pending.push(key);
  }
  if ((!Array.isArray(merged.terms) || merged.terms.length === 0) && Array.isArray(old.terms) && old.terms.length) {
    merged.terms = old.terms;
  }
  if ((!Array.isArray(merged.install) || merged.install.length === 0) && Array.isArray(old.install) && old.install.length) {
    merged.install = old.install;
  }
  return { translation: merged, pending };
}

async function runRefresh() {
  const startedAt = new Date().toISOString();
  const gateway = await createGateway();
  if (!gateway) throw new Error('FREELMAPI_API_KEY 读取失败，无法翻译');

  const items = await loadProjects();
  if (!items.length) throw new Error('GitHub 未返回任何项目');

  const oldList = await readJsonFile(TRANSLATED_FILE, []);
  const oldBySlug = new Map(
    (Array.isArray(oldList) ? oldList : []).map((p) => [p.full_name, p]),
  );

  const rawProjects = [];
  const translated = [];
  const failures = [];

  for (let i = 0; i < items.length && i < 30; i++) {
    const item = items[i];
    const fullName = item.full_name || item.name || '';
    const stars = item.stars != null ? item.stars : item.stargazers_count;
    const project = {
      full_name: fullName,
      description: item.description || '',
      stars,
      language: item.language || 'none',
      readme_excerpt: item.readme_excerpt || '',
      fetched_at: startedAt,
      heat: item.heat != null ? item.heat : heatOf(stars || 0),
    };

    if (!project.readme_excerpt && fullName.includes('/')) {
      const [owner, repo] = fullName.split('/');
      try {
        project.readme_excerpt = await fetchReadmeExcerpt(owner, repo);
      } catch { /* 忽略 */ }
    }
    // 难度先查人工表，未收录才用关键词算法；探手已带值的保留
    project.difficulty = item.difficulty != null ? item.difficulty : resolveDifficulty(project);
    rawProjects.push(project);

    // 只沿用有效译文：非空、中文、不是旧占位、也没有 fallback 标记
    const oldEntry = oldBySlug.get(project.full_name);
    const oldTranslation = oldEntry && oldEntry.translation;
    if (oldEntry) {
      // 极端情况下上游缺 heat/difficulty 时，用旧条目兜底，避免刷新把字段冲掉
      if (project.heat == null && oldEntry.heat != null) project.heat = oldEntry.heat;
      if (project.difficulty == null && oldEntry.difficulty != null) project.difficulty = oldEntry.difficulty;
    }
    if (oldEntry && !oldEntry.translation_fallback && isValidTranslation(oldTranslation)) {
      translated.push({ ...project, translation: oldTranslation });
      log('= 沿用译文', project.full_name);
      continue;
    }

    try {
      const { translation, pending } = inheritOldTranslation(await translateOne(gateway, project), oldTranslation);
      // 成功即清掉可能残留的 fallback / error 标记
      translated.push({ ...project, translation, ...(pending.length ? { translation_fields_pending: true } : {}) });
      log('✔ 翻译', project.full_name);
    } catch (err) {
      // 单项失败不整体崩溃：用保守中文降级，并保留失败原因
      const reason = err && err.message ? err.message : String(err);
      failures.push(`${project.full_name}: ${reason}`);
      log('· 翻译未成功，已用保守中文降级', project.full_name, '-', reason);
      const { translation, pending } = inheritOldTranslation(generateFallback(project), oldTranslation);
      translated.push({
        ...project,
        translation,
        translation_fallback: true,
        translation_error: reason,
        ...(pending.length ? { translation_fields_pending: true } : {}),
      });
    }
  }

  await atomicWriteJson(RAW_FILE, rawProjects);
  await atomicWriteJson(TRANSLATED_FILE, translated);
  log(`刷新完成：${translated.length} 项，新增 ${translated.length - failures.length}，失败 ${failures.length}`);

  // 刷新成功后同步 Obsidian；失败不影响刷新结果
  let syncInfo = { skipped: true, count: 0 };
  try {
    const { syncProjects } = await import('./lib/obsidian-sync.mjs');
    syncInfo = await syncProjects(translated);
  } catch (err) {
    log('Obsidian 同步失败（不影响刷新）：' + (err && err.message ? err.message : err));
  }

  try {
    await atomicWriteJson(SYNC_STATE_FILE, {
      lastRefreshAt: startedAt,
      lastSyncAt: syncInfo.skipped ? null : new Date().toISOString(),
      lastSyncWritten: syncInfo.written || 0,
      vaultTotal: syncInfo.vaultTotal || 0,
      // 兼容旧前端：lastSyncCount 改为库内总数，避免数字无故缩水
      lastSyncCount: syncInfo.vaultTotal || 0,
    });
  } catch (err) {
    log('写入同步状态失败：' + err.message);
  }

  return { translated, failures, syncInfo };
}

// ---------- HTTP 工具 ----------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function sendJson(res, status, value, extraHeaders = {}) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

async function serveStatic(req, res, pathname) {
  const rel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  const target = normalize(join(WEB_DIR, rel));
  // 防目录穿越：必须仍在 web/ 内
  if (!target.startsWith(WEB_DIR + sep) && target !== WEB_DIR) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return;
  }
  try {
    const info = await stat(target);
    if (!info.isFile()) throw new Error('not a file');
    const content = await readFile(target);
    res.writeHead(200, {
      'Content-Type': MIME[extname(target).toLowerCase()] || 'application/octet-stream',
      'Content-Length': content.length,
      'Cache-Control': 'no-cache',
    });
    res.end(content);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
  }
}

// 下一次 09:00（本地时区，严格晚于当前时刻）
function nextDailyRefresh(now = new Date()) {
  const next = new Date(now);
  next.setHours(9, 0, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);
  return next;
}

async function handleApiStatus(res) {
  try {
    let lastRefreshAt = null;
    const data = await readJsonFile(TRANSLATED_FILE, null);
    if (Array.isArray(data) && data.length && data[0].fetched_at) {
      lastRefreshAt = data[0].fetched_at;
    }
    if (!lastRefreshAt) {
      try {
        const info = await stat(TRANSLATED_FILE);
        lastRefreshAt = info.mtime.toISOString();
      } catch { lastRefreshAt = null; }
    }
    let lastSyncAt = null;
    let lastSyncCount = 0;
    let lastSyncWritten = 0;
    let vaultTotal = 0;
    try {
      const state = await readJsonFile(SYNC_STATE_FILE, null);
      if (state && typeof state === 'object') {
        lastSyncAt = state.lastSyncAt || null;
        lastSyncWritten = Number(state.lastSyncWritten) || 0;
        vaultTotal = Number(state.vaultTotal) || 0;
        lastSyncCount = Number(state.lastSyncCount) || vaultTotal;
      }
    } catch { /* 状态文件坏了不影响主接口 */ }
    sendJson(res, 200, {
      lastRefreshAt,
      nextRefreshAt: nextDailyRefresh().toISOString(),
      schedule: '09:00',
      lastSyncAt,
      lastSyncCount,
      lastSyncWritten,
      vaultTotal,
    });
  } catch (err) {
    sendJson(res, 500, { success: false, error: '读取状态失败: ' + err.message });
  }
}

async function handleApiData(res) {
  try {
    const data = await readJsonFile(TRANSLATED_FILE, []);
    sendJson(res, 200, data);
  } catch (err) {
    sendJson(res, 500, { success: false, error: '读取 translated.json 失败: ' + err.message });
  }
}

async function lastSuccessAt() {
  try {
    const data = await readJsonFile(TRANSLATED_FILE, null);
    if (Array.isArray(data) && data.length && data[0].fetched_at) {
      return new Date(data[0].fetched_at).getTime();
    }
  } catch { /* 回退到状态文件 */ }
  try {
    const state = await readJsonFile(SYNC_STATE_FILE, null);
    if (state && state.lastRefreshAt) return new Date(state.lastRefreshAt).getTime();
  } catch { /* 忽略 */ }
  return 0;
}

async function handleApiRefresh(res, force) {
  if (refreshing) {
    sendJson(res, 409, { success: false, error: '已有一次刷新正在进行，请稍候再试' });
    return;
  }
  if (!force) {
    const last = await lastSuccessAt();
    if (last && Date.now() - last < SKIP_WINDOW_MS) {
      log('距上次刷新不足 15 分钟，跳过');
      sendJson(res, 200, {
        success: true,
        skipped: true,
        reason: '距上次刷新不足 15 分钟，跳过',
        lastRefreshAt: new Date(last).toISOString(),
        nextAllowedAt: new Date(last + SKIP_WINDOW_MS).toISOString(),
      });
      return;
    }
  }
  refreshing = true;
  try {
    const { translated, failures } = await runRefresh();
    const headers = {};
    if (failures.length) headers['X-Refresh-Warnings'] = String(failures.length);
    sendJson(res, 200, translated, headers);
  } catch (err) {
    const msg = err && err.message ? err.message : String(err);
    log('刷新失败:', msg);
    // 抓取/网关级别失败给出明确状态码
    const status = /GitHub API/.test(msg) ? 502 : /FREELMAPI|keys\.env|key/.test(msg) ? 503 : 500;
    sendJson(res, status, { success: false, error: msg });
  } finally {
    refreshing = false;
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${HOST}:${PORT}`);
  const pathname = url.pathname;

  if (pathname === '/api/status') {
    if (req.method !== 'GET') return sendJson(res, 405, { success: false, error: '只支持 GET' });
    return handleApiStatus(res);
  }
  if (pathname === '/api/data') {
    if (req.method !== 'GET') return sendJson(res, 405, { success: false, error: '只支持 GET' });
    return handleApiData(res);
  }
  if (pathname === '/api/refresh') {
    if (req.method !== 'POST') return sendJson(res, 405, { success: false, error: '只支持 POST' });
    const force = url.searchParams.get('force') === '1';
    return handleApiRefresh(res, force);
  }
  if (pathname.startsWith('/api/')) {
    return sendJson(res, 404, { success: false, error: '未知接口: ' + pathname });
  }
  return serveStatic(req, res, pathname);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`✖ 端口 ${PORT} 已被占用：请先停止占用该端口的程序，或改 server.mjs 里的 PORT。`);
  } else {
    console.error('✖ 服务启动失败:', err.message);
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`星探后端已启动：http://${HOST}:${PORT}/`);
  console.log(`  数据接口：GET /api/data   刷新：POST /api/refresh`);
  console.log(`  静态目录：${WEB_DIR}`);
});

// 优雅退出
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    log('收到退出信号，关闭服务');
    server.close(() => process.exit(0));
  });
}