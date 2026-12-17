#!/usr/bin/env node
// regen-v5.mjs — 一次性重渲染 Obsidian 项目卡与名词页（v0.5）
// 用法：node scripts/regen-v5.mjs
// 只读 data/translated.json，只写 vault 星探/项目 与 星探/名词；只写不删，缺页的名词按同一模板新建，不改日报。
// 零 npm；原子写（临时文件 + rename）。

import { readFile, writeFile, rename, mkdir, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectCard, termPage, safeName, buildCategoryIndex, siblingsFor } from '../lib/obsidian-sync.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DATA_FILE = join(ROOT, 'data', 'translated.json');
const VAULT = process.env.OBSIDIAN_VAULT || '/Users/laiken/Desktop/AI笔记';
const FOLDER = '星探';

async function atomicWrite(file, content) {
  const tmp = file + '.tmp-' + process.pid;
  await writeFile(tmp, content, 'utf8');
  await rename(tmp, file);
}

function log(...args) {
  console.log(new Date().toISOString().slice(11, 19), '[regen-v5]', ...args);
}

async function loadTermPages(termDir) {
  const canon = new Map();
  const pages = new Map(); // stem -> { explanation, projects: [slug] }
  if (!existsSync(termDir)) return { canon, pages };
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
    const projects = [];
    for (const m of content.matchAll(/- (?:也出现在 )?\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)) {
      const slug = m[1].trim();
      if (slug && !projects.includes(slug)) projects.push(slug);
    }
    pages.set(stem, { explanation, projects });
  }
  return { canon, pages };
}

async function main() {
  if (!existsSync(VAULT)) {
    console.error(`vault 不存在：${VAULT}`);
    process.exitCode = 1;
    return;
  }
  const projects = JSON.parse(await readFile(DATA_FILE, 'utf8'));
  const hasStar = (value) => {
    const n = Number(value);
    return Number.isFinite(n) && n >= 1 && n <= 5;
  };
  const heatCount = projects.filter((p) => hasStar(p.heat)).length;
  const diffCount = projects.filter((p) => hasStar(p.difficulty)).length;
  log(`热度字段 ${heatCount}/${projects.length}，难度字段 ${diffCount}/${projects.length}`);
  if (heatCount < projects.length || diffCount < projects.length) {
    log('提示：缺 heat 或 difficulty 的项目会回退旧版「难在哪」文案');
  }
  const root = join(VAULT, FOLDER);
  const projectDir = join(root, '项目');
  const termDir = join(root, '名词');
  await mkdir(projectDir, { recursive: true });
  await mkdir(termDir, { recursive: true });

  const { canon, pages } = await loadTermPages(termDir);
  const legacyBySlug = new Map();
  for (const [stem, page] of pages) {
    for (const slug of page.projects) {
      if (!legacyBySlug.has(slug)) legacyBySlug.set(slug, []);
      const arr = legacyBySlug.get(slug);
      if (!arr.some((x) => x.canonical === stem)) {
        arr.push({ canonical: stem, explanation: page.explanation });
      }
    }
  }

  // 分类 → 项目 slug，覆盖项目全部 tags，供卡片末尾「同分类」并集互链。
  const categoryIndex = buildCategoryIndex(projects);

  const termMap = new Map();
  let cardCount = 0;
  for (const p of projects) {
    const name = p.full_name || p.name || '';
    if (!name) continue;
    const slug = safeName(name);
    const rawTerms = Array.isArray(p.translation && p.translation.terms) ? p.translation.terms : [];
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
      knownTargets: [...pages.keys()],
    }));
    cardCount++;
  }

  let termCount = 0;
  const created = [];
  const touched = new Set();

  // 旧页没有对应术语数据时，用现有定义写一句诚实的项目内说明，不编造事实。
  function legacyNote(explanation) {
    return explanation
      ? `数据里没有单独记录项目内说明，先按定义理解：${explanation}`
      : '数据里没有单独记录项目内说明，可先按名词定义理解。';
  }

  function legacyImpact(explanation) {
    return explanation
      ? '数据里没有单独记录不懂的后果，可先按定义理解这个词。'
      : '数据里没有单独记录不懂的后果，可先按名词定义理解。';
  }

  function prepare(rec, union) {
    const inProjectBySlug = { ...rec.inProjectBySlug };
    for (const slug of union) {
      if (!String(inProjectBySlug[slug] || '').trim()) {
        inProjectBySlug[slug] = legacyNote(rec.explanation);
      }
    }
    const impacts = [...rec.impacts];
    if (!impacts.length) impacts.push(legacyImpact(rec.explanation));
    return { inProjectBySlug, impacts };
  }

  // 1) 重写已有名词页，保留原有「用到它的项目」并集。
  for (const [stem, page] of pages) {
    const rec = termMap.get(stem) || {
      term: stem,
      explanation: page.explanation || '暂无解释',
      projects: [],
      inProjectBySlug: {},
      impacts: [],
    };
    const union = [...page.projects];
    for (const slug of rec.projects) if (!union.includes(slug)) union.push(slug);
    const { inProjectBySlug, impacts } = prepare(rec, union);
    await atomicWrite(join(termDir, stem + '.md'), termPage(rec.term || stem, rec.explanation, union, {
      inProjectBySlug,
      impacts,
    }));
    touched.add(stem.toLowerCase());
    termCount++;
  }

  // 2) 数据里有、vault 里没有的名词，用同一 termPage 模板新建（只新增，不删除）。
  for (const [canonical, rec] of termMap) {
    if (touched.has(canonical.toLowerCase())) continue;
    const union = [...rec.projects];
    const { inProjectBySlug, impacts } = prepare(rec, union);
    await atomicWrite(join(termDir, canonical + '.md'), termPage(canonical, rec.explanation, union, {
      inProjectBySlug,
      impacts,
    }));
    touched.add(canonical.toLowerCase());
    created.push(canonical);
    termCount++;
  }

  log(`项目卡 ${cardCount} 张，名词页 ${termCount} 个（新建 ${created.length} 个）`);
  if (created.length) log(`新建名词页：${created.join('、')}`);
}

main();