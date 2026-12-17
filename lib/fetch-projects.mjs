// lib/fetch-projects.mjs — 星探 v0.2 抓取核心（零 npm，只用内置模块）
// 导出 fetchProjects()：三路 GitHub 搜索 → 去重 → 补 README 首段 → 计算 heat / difficulty
// 只取元数据，不跑项目源码、不爬网页。

import { heatOf, resolveDifficulty } from './scoring.mjs';

const API = 'https://api.github.com';
const UA = 'StarScout-Fetch/0.2';
const PER_QUERY = 10;      // 每类 top 10（v0.2 规格）
const TARGET_MIN = 20;     // 合并去重目标下限；不足时扩抓
const TARGET_MAX = 30;     // 合并去重目标上限
const README_MAX = 300;    // README 首段字符数

function ghHeaders(extra = {}) {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
  const h = {
    'User-Agent': UA,
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    ...extra,
  };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

function ymdDaysAgo(days) {
  const d = new Date(Date.now() - days * 86400000);
  return d.toISOString().slice(0, 10);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 搜索一页；撞 403/429 搜索限流时按 reset 时间等一次再重试
async function searchRepos(q, perPage = PER_QUERY) {
  const url = `${API}/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=${perPage}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(url, { headers: ghHeaders() });
    if (res.ok) {
      const data = await res.json();
      return data.items || [];
    }
    const status = res.status;
    const reset = Number(res.headers.get('x-ratelimit-reset') || 0) * 1000;
    if ((status === 403 || status === 429) && attempt === 0) {
      const waitMs = Math.min(75000, Math.max(1000, reset - Date.now() + 1000));
      await sleep(waitMs);
      continue;
    }
    const txt = (await res.text()).slice(0, 200);
    throw new Error(`GitHub API ${status} for q="${q}": ${txt}`);
  }
  return [];
}

// 把 README 原文压成「首段白话摘要」：去 HTML/徽章/标题，取第一段有内容的文字
function cleanReadme(text) {
  let t = String(text || '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]+>/g, ' ');
  const lines = t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const kept = lines.filter((l) => {
    if (/^!\[/.test(l) || /^\[!\[/.test(l)) return false;   // 图片/徽章
    if (/^(\[.*\]\(.*\)|https?:\/\/\S+)$/.test(l)) return false; // 纯链接
    if (/^(#+|={3,}|-{3,}|\|)/.test(l)) return false;        // 标题/分隔/表格
    if (/^(<|>)/.test(l)) return false;                       // 残余标签
    return /[A-Za-z\u4e00-\u9fff]/.test(l);
  });
  let out = kept.join(' ').replace(/\s+/g, ' ').trim();
  if (out.length > README_MAX) {
    out = out.slice(0, README_MAX);
    const cut = out.lastIndexOf(' ');
    if (cut > README_MAX * 0.6) out = out.slice(0, cut);
    out = out.replace(/[\s,;:，；：\-–—]+$/, '') + '…';
  }
  return out;
}

// 取 README 首段：先 raw.githubusercontent（不耗 API 配额），失败回退官方 readme 接口
async function fetchReadmeExcerpt(fullName) {
  for (const br of ['HEAD', 'main', 'master']) {
    try {
      const r = await fetch(`https://raw.githubusercontent.com/${fullName}/${br}/README.md`, {
        headers: { 'User-Agent': UA },
        signal: AbortSignal.timeout(6000),
      });
      if (r.ok) return cleanReadme(await r.text());
    } catch { /* 试下一个分支 */ }
  }
  try {
    const r = await fetch(`${API}/repos/${fullName}/readme`, {
      headers: ghHeaders({ Accept: 'application/vnd.github.raw' }),
      signal: AbortSignal.timeout(8000),
    });
    if (r.ok) return cleanReadme(await r.text());
  } catch { /* 留空 */ }
  return '';
}

function toProject(item, fetchedAt, excerpt) {
  const description = item.description || '';
  const language = item.language || 'none';
  const stars = item.stargazers_count || 0;
  return {
    full_name: item.full_name,
    description,
    stars,
    language,
    readme_excerpt: excerpt,
    fetched_at: fetchedAt,
    heat: heatOf(stars),
    difficulty: resolveDifficulty({
      full_name: item.full_name,
      description,
      readme_excerpt: excerpt,
      language,
    }),
  };
}

// 合并去重：保留首次出现的顺序
function mergeUnique(lists) {
  const seen = new Set();
  const out = [];
  for (const list of lists) {
    for (const item of list) {
      if (!item || !item.full_name || seen.has(item.full_name)) continue;
      seen.add(item.full_name);
      out.push(item);
    }
  }
  return out;
}

// 有上限的并发 map
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return out;
}

/**
 * 抓取本周/本月热门 GitHub 项目（元数据 + README 首段 + heat / difficulty）。
 * @param {{ perQuery?: number, maxItems?: number }} [opts]
 * @returns {Promise<Array<{full_name:string,description:string,stars:number,language:string,readme_excerpt:string,fetched_at:string,heat:number,difficulty:number}>>}
 */
export async function fetchProjects(opts = {}) {
  const perQuery = opts.perQuery || PER_QUERY;
  const maxItems = opts.maxItems || TARGET_MAX;

  const queries = {
    created7: `created:>${ymdDaysAgo(7)}`,
    created30: `created:>${ymdDaysAgo(30)}`,
    pushed7Star100: `stars:>100 pushed:>${ymdDaysAgo(7)}`,
  };

  const lists = {};
  for (const [key, q] of Object.entries(queries)) {
    lists[key] = await searchRepos(q, perQuery);
  }

  let merged = mergeUnique([lists.created7, lists.created30, lists.pushed7Star100]);

  // 目标 20-30：三路各 top10 去重后不足 20 时，扩抓后两路到 20 条再合并
  if (merged.length < TARGET_MIN) {
    for (const key of ['created30', 'pushed7Star100']) {
      lists[key] = await searchRepos(queries[key], 20);
    }
    merged = mergeUnique([lists.created7, lists.created30, lists.pushed7Star100]);
  }
  merged = merged.slice(0, maxItems);

  const fetchedAt = new Date().toISOString();
  const withReadme = await mapLimit(merged, 5, async (item) => {
    const excerpt = await fetchReadmeExcerpt(item.full_name);
    return toProject(item, fetchedAt, excerpt);
  });

  // 诊断信息挂在返回值上（wrapper 用，不影响 JSON 序列化时的数组语义）
  Object.defineProperty(withReadme, 'stats', {
    value: {
      perQuery: {
        created7: lists.created7.length,
        created30: lists.created30.length,
        pushed7Star100: lists.pushed7Star100.length,
      },
      merged: withReadme.length,
      duplicatesRemoved:
        lists.created7.length + lists.created30.length + lists.pushed7Star100.length - merged.length,
      queries: {
        created7: queries.created7,
        created30: queries.created30,
        pushed7Star100: queries.pushed7Star100,
      },
    },
    enumerable: false,
  });

  return withReadme;
}

export default fetchProjects;