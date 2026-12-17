// store.mjs — 本地 JSON 读写（零 npm，只用内置模块）
// 功能：读 data/translated.json，原子写入，刷新后数据仍在，重开网页仍在

import { readFile, writeFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { existsSync } from 'node:fs';

const ROOT = '/Users/laiken/OpenBot/Shared/star-scout';
const DATA_DIR = join(ROOT, 'data');
const DATA_FILE = join(DATA_DIR, 'translated.json');
const TEMP_FILE = join(DATA_DIR, '.translated.json.tmp');

// 读：文件不存在返回空对象，坏 JSON 抛出明确错误
export async function readTranslated() {
  if (!existsSync(DATA_FILE)) return {};
  const raw = await readFile(DATA_FILE, 'utf-8');
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw new Error(`data/translated.json 不是合法 JSON: ${err.message}`);
  }
}

// 原子写：先写临时文件，再 rename 覆盖正式文件（同一文件系统内是原子操作）
export async function writeTranslated(obj) {
  const content = JSON.stringify(obj, null, 2) + '\n';
  await writeFile(TEMP_FILE, content, 'utf-8');
  await rename(TEMP_FILE, DATA_FILE);
}

// 合并写：把键值对并入现有数据
export async function mergeTranslated(updates) {
  const current = await readTranslated();
  const next = { ...current, ...updates };
  await writeTranslated(next);
  return next;
}
