// obsidian-sync.mjs — 把刷新后的项目同步进 Obsidian vault（零 npm，只用内置模块）
// 导出 async syncProjects(projects) → { skipped, count, written, vaultTotal, ... }
// 生成：日报 星探/YYYY-MM-DD.md、项目卡 星探/项目/*.md、名词页 星探/名词/*.md
// 全部原子写（临时文件 + rename）；vault 不存在就跳过；vault 只写不删。

import { readFile, writeFile, rename, mkdir, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const DEFAULT_VAULT = '/Users/laiken/Desktop/AI笔记';
const FOLDER = '星探';

function log(...args) {
  console.log(new Date().toISOString().slice(11, 19), '[obsidian]', ...args);
}

function today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// 文件名去斜杠与特殊字符：tiann/iDroid → tiann-iDroid
export function safeName(input) {
  const s = String(input || '')
    .replace(/[\/\\:*?"<>|#^[\]]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return s || '未命名';
}

function yamlStr(v) {
  return '"' + String(v == null ? '' : v).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
}

async function atomicWrite(file, content) {
  const tmp = join(file + '.tmp-' + process.pid);
  await writeFile(tmp, content, 'utf8');
  await rename(tmp, file);
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function termRegex(term) {
  const esc = escapeRegExp(term);
  if (/[\u4e00-\u9fff]/.test(term)) return new RegExp(esc, 'g');
  return new RegExp(`(?<![\\w])${esc}(?![\\w])`, 'gi');
}

// 正文里出现的专业名词 → [[名词]]。
// 不碰 URL、行内代码、代码块、已有双链；长词优先，大小写归一由调用方传入的 canonical 决定。
function linkTerms(text, terms) {
  let out = String(text || '');
  const store = [];
  const protect = (re) => {
    out = out.replace(re, (m) => `\u0000${store.push(m) - 1}\u0000`);
  };
  protect(/```[\s\S]*?```/g);
  protect(/`[^`]*`/g);
  protect(/https?:\/\/[^\s<>"')]+/g);

  const sorted = [...terms].sort((a, b) => b.term.length - a.term.length);
  for (const t of sorted) {
    if (!t.term) continue;
    protect(/\[\[[^\]]*\]\]/g);
    out = out.replace(termRegex(t.term), `[[${t.canonical}]]`);
  }
  return out.replace(/\u0000(\d+)\u0000/g, (_, i) => store[Number(i)]);
}

// 只保留能解析到目标文件的 [[双链]]；目标不存在的（例如正文里手写但没入术语表的词）
// 退回纯文本，避免 Obsidian 里出现悬空链接。URL、行内代码、代码块内不处理。
function stripUnknownLinks(text, known) {
  if (!known || !known.size) return text;
  let out = String(text || '');
  const store = [];
  const protect = (re) => {
    out = out.replace(re, (m) => `\u0000${store.push(m) - 1}\u0000`);
  };
  protect(/```[\s\S]*?```/g);
  protect(/`[^`]*`/g);
  protect(/https?:\/\/[^\s<>"')]+/g);
  out = out.replace(/\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g, (m, target, label) => {
    const raw = String(target || '').trim();
    const canon = known.get(raw.toLowerCase());
    if (canon) return `[[${canon}${label ? '|' + label : ''}]]`;
    return label || raw;
  });
  return out.replace(/\u0000(\d+)\u0000/g, (_, i) => store[Number(i)]);
}

function byName(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

// 1-5 星值；缺失或越界返回 null，由调用方回退旧文案。
function toStar(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 1 || n > 5) return null;
  return Math.round(n);
}

// 一个项目参与互链的全部分类：所有非「待定」标签；没有其它标签时才归入「待定」。
export function categoriesOf(project) {
  const raw = project && project.translation && project.translation.tags;
  const tags = Array.isArray(raw) ? raw.map((t) => String(t || '').trim()).filter(Boolean) : [];
  const named = [...new Set(tags.filter((t) => t !== '待定'))];
  return named.length ? named : ['待定'];
}

// 分类 → 项目 slug 列表，供「同分类」并集互链使用。
export function buildCategoryIndex(projects) {
  const index = new Map();
  for (const p of projects || []) {
    const name = (p && (p.full_name || p.name)) || '';
    if (!name) continue;
    const slug = safeName(name);
    for (const cat of categoriesOf(p)) {
      if (!index.has(cat)) index.set(cat, []);
      index.get(cat).push(slug);
    }
  }
  for (const arr of index.values()) arr.sort(byName);
  return index;
}

export function siblingsFor(project, categoryIndex) {
  const name = (project && (project.full_name || project.name)) || '';
  const selfSlug = safeName(name);
  const out = new Set();
  for (const cat of categoriesOf(project)) {
    for (const slug of categoryIndex.get(cat) || []) {
      if (slug !== selfSlug) out.add(slug);
    }
  }
  return [...out].sort(byName);
}

export function projectCard(project, linkedTerms, options = {}) {
  const tr = project.translation || {};
  const tags = Array.isArray(tr.tags) ? tr.tags : [];
  const date = String(project.fetched_at || new Date().toISOString()).slice(0, 10);
  const category = options.category || tags[0] || '待定';
  const selfSlug = options.slug || safeName(project.full_name || project.name || '');
  const siblings = [...new Set((options.siblings || []).filter((s) => s && s !== selfSlug))].sort(byName);
  const known = new Map();
  for (const value of options.knownTargets || []) {
    const name = String(value || '').trim();
    if (name) known.set(name.toLowerCase(), name);
  }
  for (const t of linkedTerms) {
    const name = String((t && t.canonical) || '').trim();
    if (name) known.set(name.toLowerCase(), name);
  }
  for (const name of siblings) known.set(name.toLowerCase(), name);
  if (selfSlug) known.set(selfSlug.toLowerCase(), selfSlug);
  const heat = toStar(project.heat);
  const difficulty = toStar(project.difficulty);
  const dual = heat !== null && difficulty !== null;
  const legacyDifficulty = Math.min(5, Math.max(1, Number(project.difficulty) || 3));
  const what = tr.what || tr.purpose || '暂无说明';
  const canDo = tr.canDo || '暂无补充说明';
  const audience = tr.audience || '暂未标注';
  const config = tr.difficultyConfig || '未注明';
  const installNote = tr.difficultyInstall || '未注明';
  const difficultyNote = tr.difficultyNote || '';

  const lines = [];
  lines.push('---');
  lines.push(`项目: ${yamlStr(project.full_name || project.name || '')}`);
  lines.push(`stars: ${Number(project.stars) || 0}`);
  lines.push(`语言: ${yamlStr(project.language || '未标注')}`);
  lines.push(`分类: ${yamlStr(tags.join('、') || '待定')}`);
  if (dual) {
    lines.push(`热度: ${heat}`);
    lines.push(`难度: ${difficulty}`);
  } else {
    lines.push(`难度: ${legacyDifficulty}`);
  }
  lines.push(`抓取日期: ${date}`);
  lines.push('---');
  lines.push('');
  lines.push(`# ${project.full_name || project.name || '未命名项目'}`);
  lines.push('');
  lines.push('## 这是什么');
  lines.push(linkTerms(what, linkedTerms));
  lines.push('');
  lines.push('## 这东西干嘛的');
  lines.push(linkTerms(tr.purpose || '暂无介绍', linkedTerms));
  lines.push('');
  lines.push('## 能干什么');
  lines.push(linkTerms(canDo, linkedTerms));
  lines.push('');
  lines.push('## 适合谁');
  lines.push(linkTerms(audience, linkedTerms));
  lines.push('');
  lines.push('## 牛在哪');
  const strengths = Array.isArray(tr.strengths) ? tr.strengths : [];
  lines.push(strengths.length ? strengths.map((s) => '- ' + linkTerms(s, linkedTerms)).join('\n') : '- 暂无');
  lines.push('');
  lines.push('## 坑在哪');
  const pitfalls = Array.isArray(tr.pitfalls) ? tr.pitfalls : [];
  lines.push(pitfalls.length ? pitfalls.map((s) => '- ' + linkTerms(s, linkedTerms)).join('\n') : '- 暂无');
  lines.push('');
  lines.push('## 怎么装');
  const install = Array.isArray(tr.install) ? tr.install : [];
  if (install.length) {
    lines.push(install.map((step, i) => {
      const text = linkTerms(step.text || step.command || '', linkedTerms);
      const ex = step.explanation ? ' （' + linkTerms(step.explanation, linkedTerms) + '）' : '';
      return `${i + 1}. ${text}${ex}`;
    }).join('\n'));
  } else {
    lines.push('暂无安装说明');
  }
  lines.push('');
  lines.push('## 难在哪');
  if (dual) {
    lines.push(`热度：${'★'.repeat(heat)}（${heat}） · 上手难度：${'★'.repeat(difficulty)}（${difficulty}）`);
    lines.push(`配置：${config} · 安装：${installNote}`);
  } else {
    lines.push(`难度：${'★'.repeat(legacyDifficulty)}（${legacyDifficulty}） · 配置：${config} · 安装：${installNote}`);
  }
  if (difficultyNote) {
    lines.push('');
    lines.push(linkTerms(difficultyNote, linkedTerms));
  }
  lines.push('');
  lines.push('## 本篇术语');
  if (linkedTerms.length) {
    for (const t of linkedTerms) {
      const ex = (t.explanation || '').replace(/\s+/g, ' ').trim();
      lines.push(`- [[${t.canonical}]]${ex ? '：' + ex : ''}`);
    }
  } else {
    lines.push('暂无术语');
  }
  lines.push('');
  lines.push('## 同分类');
  if (siblings.length) {
    for (const s of siblings) lines.push(`- [[${s}]]`);
  } else {
    lines.push('本分类暂无其它项目');
  }
  lines.push('');
  return stripUnknownLinks(lines.join('\n'), known);
}

export function termPage(term, explanation, projects, details = {}) {
  const inProjectBySlug = details.inProjectBySlug || {};
  const projectList = Array.isArray(projects) ? projects : [];
  const inProjectLines = [];
  for (const slug of projectList) {
    const note = String(inProjectBySlug[slug] || '').trim();
    if (note) inProjectLines.push(`- 在 [[${slug}]] 里：${note}`);
  }
  const impacts = [];
  const impactText = String(details.impact || '').trim();
  if (impactText) impacts.push(impactText);
  if (Array.isArray(details.impacts)) {
    for (const value of details.impacts) {
      const v = String(value || '').trim();
      if (v && !impacts.includes(v)) impacts.push(v);
    }
  }
  const lines = [];
  lines.push('---');
  lines.push('类型: 名词');
  lines.push('---');
  lines.push('');
  lines.push(`# ${term}`);
  lines.push('');
  lines.push('## 定义');
  lines.push(explanation || '暂无解释');
  lines.push('');
  lines.push('## 在本项目里指什么');
  lines.push(inProjectLines.length ? inProjectLines.join('\n') : '暂无项目内说明');
  lines.push('');
  lines.push('## 不懂会怎样');
  lines.push(impacts.length ? impacts.join('；') : '暂无说明');
  lines.push('');
  lines.push('## 用到它的项目');
  for (const slug of projectList) lines.push(`- [[${slug}]]`);
  lines.push('');
  return lines.join('\n');
}

async function syncTermPage(file, rec, slug) {
  if (existsSync(file)) {
    const old = await readFile(file, 'utf8');
    if (old.includes(`[[${slug}]]`)) return false; // 已记录该项目，避免重复
    const sep = old.endsWith('\n') ? '' : '\n';
    await atomicWrite(file, old + sep + `- 也出现在 [[${slug}]]\n`);
    return true;
  }
  const details = {
    inProjectBySlug: { [slug]: (rec.inProjectBySlug || {})[slug] || '' },
    impact: rec.impact || '',
  };
  await atomicWrite(file, termPage(rec.term, rec.explanation, [slug], details));
  return true;
}

async function countMarkdown(dir) {
  let total = 0;
  if (!existsSync(dir)) return 0;
  const entries = await readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) total += await countMarkdown(p);
    else if (e.isFile() && e.name.endsWith('.md')) total++;
  }
  return total;
}

async function loadTermPages(termDir) {
  const canon = new Map(); // lower → 实际文件名（去 .md）
  const legacyBySlug = new Map(); // 项目 slug → [{canonical, explanation}]
  if (!existsSync(termDir)) return { canon, legacyBySlug };
  try {
    for (const name of await readdir(termDir)) {
      if (!name.endsWith('.md')) continue;
      const stem = name.slice(0, -3);
      canon.set(stem.toLowerCase(), stem);
      const content = await readFile(join(termDir, name), 'utf8');
      const lines = content.split('\n');
      let explanation = '';
      const h = lines.findIndex((l) => l.startsWith('# '));
      if (h >= 0) {
        let start = h + 1;
        const def = lines.findIndex((l, i) => i > h && l.trim() === '## 定义');
        if (def >= 0) start = def + 1;
        for (let j = start; j < lines.length; j++) {
          if (lines[j].startsWith('## ')) break;
          if (lines[j].trim()) explanation = lines[j].trim();
        }
      }
      for (const m of content.matchAll(/- (?:也出现在 )?\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)) {
        const slug = m[1].trim();
        if (!slug) continue;
        if (!legacyBySlug.has(slug)) legacyBySlug.set(slug, []);
        const arr = legacyBySlug.get(slug);
        if (!arr.some((x) => x.canonical === stem)) arr.push({ canonical: stem, explanation });
      }
    }
  } catch { /* 读不到就当没有 */ }
  return { canon, legacyBySlug };
}

export async function syncProjects(projects) {
  const vault = process.env.OBSIDIAN_VAULT || DEFAULT_VAULT;
  if (!existsSync(vault)) {
    log(`vault 不存在，跳过同步：${vault}`);
    return { skipped: true, reason: 'vault 不存在', count: 0, written: 0, vaultTotal: 0, projectCount: 0, termCount: 0 };
  }
  const list = Array.isArray(projects) ? projects : [];
  if (!list.length) {
    log('没有项目，跳过同步');
    return { skipped: true, reason: '没有项目', count: 0, written: 0, vaultTotal: 0, projectCount: 0, termCount: 0 };
  }

  const root = join(vault, FOLDER);
  const projectDir = join(root, '项目');
  const termDir = join(root, '名词');
  await mkdir(projectDir, { recursive: true });
  await mkdir(termDir, { recursive: true });

  const { canon, legacyBySlug } = await loadTermPages(termDir);
  const date = today();
  const termMap = new Map(); // canonical -> { term, explanation, projects: [slug], inProjectBySlug, impacts }
  const dailyGroups = new Map();

  // 预计算分类 → 项目 slug，覆盖项目全部 tags；仅用于卡片末尾「同分类」互链
  const categoryIndex = buildCategoryIndex(list);

  let projectCount = 0;
  let written = 0;
  for (const p of list) {
    const name = p.full_name || p.name || '';
    if (!name) continue;
    const slug = safeName(name);
    const rawTerms = Array.isArray(p.translation && p.translation.terms) ? p.translation.terms : [];

    // 术语名归一：已有页面优先用页面真实名（大小写一致）
    const linkedTerms = [];
    const seen = new Set();
    for (const t of rawTerms) {
      const term = String(t && t.term ? t.term : '').trim();
      if (!term) continue;
      const safe = safeName(term);
      const canonical = canon.get(term.toLowerCase()) || canon.get(safe.toLowerCase()) || safe;
      canon.set(canonical.toLowerCase(), canonical);
      if (seen.has(canonical)) continue;
      seen.add(canonical);
      linkedTerms.push({ term, canonical, explanation: t.explanation || '' });
      if (!termMap.has(canonical)) {
        termMap.set(canonical, {
          term: canonical,
          explanation: t.explanation || '',
          projects: [],
          inProjectBySlug: {},
          impacts: [],
        });
      }
      const rec = termMap.get(canonical);
      if (!rec.projects.includes(slug)) rec.projects.push(slug);
      if (!rec.explanation && t.explanation) rec.explanation = t.explanation;
      if (t.inProject) rec.inProjectBySlug[slug] = t.inProject;
      if (t.impact) {
        rec.impacts.push(t.impact);
        if (!rec.impact) rec.impact = t.impact;
      }
    }

    // 沿用 vault 里已有名词页的历史关联：旧页面仍有反向链接时不丢入口，避免变成孤立页
    for (const lt of legacyBySlug.get(slug) || []) {
      if (seen.has(lt.canonical)) continue;
      seen.add(lt.canonical);
      linkedTerms.push({ term: lt.canonical, canonical: lt.canonical, explanation: lt.explanation || '' });
      if (!termMap.has(lt.canonical)) {
        termMap.set(lt.canonical, {
          term: lt.canonical,
          explanation: lt.explanation || '',
          projects: [],
          inProjectBySlug: {},
          impacts: [],
        });
      }
      const rec = termMap.get(lt.canonical);
      if (!rec.projects.includes(slug)) rec.projects.push(slug);
    }

    const category = (p.translation && p.translation.tags && p.translation.tags[0]) || '待定';
    await atomicWrite(join(projectDir, slug + '.md'), projectCard(p, linkedTerms, {
      slug,
      category,
      siblings: siblingsFor(p, categoryIndex),
      knownTargets: [...canon.values()],
    }));
    projectCount++;
    written++;

    const oneLiner = (p.translation && p.translation.purpose) || p.description || '';
    if (!dailyGroups.has(category)) dailyGroups.set(category, []);
    dailyGroups.get(category).push(`- [[${slug}]]：${String(oneLiner).replace(/\n/g, ' ').slice(0, 120)}`);
  }

  let termWritten = 0;
  for (const [canonical, rec] of termMap) {
    const file = join(termDir, canonical + '.md');
    for (const slug of rec.projects) {
      try {
        if (await syncTermPage(file, rec, slug)) termWritten++;
      } catch (err) {
        log(`名词页写入失败 ${canonical}: ${err.message}`);
      }
    }
  }
  written += termWritten;

  // 日报：按分类分组，每项一行 + 一句话
  const daily = [];
  daily.push('---');
  daily.push(`date: ${date}`);
  daily.push(`count: ${projectCount}`);
  daily.push('来源: "GitHub 热门项目 + FreeLLMAPI 翻译"');
  daily.push('---');
  daily.push('');
  daily.push(`# 星探日报 ${date}`);
  daily.push('');
  for (const [category, lines] of dailyGroups) {
    daily.push(`## ${category}`);
    daily.push(...lines);
    daily.push('');
  }
  const dailyPath = join(root, `${date}.md`);
  await atomicWrite(dailyPath, daily.join('\n'));
  written++;

  const vaultTotal = await countMarkdown(root);
  log(`同步完成：本次写入 ${written} 篇，库内共 ${vaultTotal} 篇（项目卡 ${projectCount}，名词页 ${termMap.size}，日报 1）`);
  return {
    skipped: false,
    count: written,
    written,
    vaultTotal,
    projectCount,
    termCount: termMap.size,
    termWritten,
    dailyPath,
  };
}