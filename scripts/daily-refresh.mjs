#!/usr/bin/env node
// daily-refresh.mjs — 每天自动触发一次刷新（零 npm，只用内置模块）
// 只调用本地后端 POST /api/refresh；服务没起就清晰报错，不自己抓取。
// 每次运行向 logs/daily-refresh.log 追加一行；日志不含 key。

import { appendFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const LOG_DIR = join(ROOT, 'logs');
const LOG_FILE = join(LOG_DIR, 'daily-refresh.log');
const ENDPOINT = 'http://127.0.0.1:31417/api/refresh';
const TIMEOUT_MS = 75 * 60 * 1000; // 75 分钟：12-16 真实刷新耗时 48 分钟，留出重试与限流余量

function stamp() {
  return new Date().toISOString();
}

async function writeLog(line) {
  await mkdir(LOG_DIR, { recursive: true });
  await appendFile(LOG_FILE, line + '\n', 'utf8');
}

async function main() {
  let status = 0;
  let message = '';
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const text = await res.text();
    if (!res.ok) {
      message = `HTTP ${res.status}：${text.slice(0, 300)}`;
      status = 1;
    } else {
      let count = '?';
      let skipped = false;
      try {
        const data = JSON.parse(text);
        if (Array.isArray(data)) count = data.length;
        else if (data && data.skipped) { skipped = true; count = 0; }
        else if (data && Array.isArray(data.projects)) count = data.projects.length;
      } catch { /* 非 JSON 也算成功响应 */ }
      message = skipped
        ? `刷新成功，HTTP ${res.status}，距上次刷新不足 15 分钟，已跳过`
        : `刷新成功，HTTP ${res.status}，返回 ${count} 项`;
    }
  } catch (err) {
    const cause = err && err.cause && err.cause.code;
    if (cause === 'ECONNREFUSED' || /fetch failed/i.test(String(err && err.message))) {
      message = `后端未启动（127.0.0.1:31417 拒绝连接）。请先运行 node server.mjs，再重试`;
    } else if (err && err.name === 'TimeoutError') {
      message = `请求超时（超过 ${TIMEOUT_MS / 60000} 分钟）`;
    } else {
      message = `刷新失败：${err && err.message ? err.message : String(err)}`;
    }
    status = 1;
  }

  const result = status === 0 ? 'OK' : 'FAIL';
  const line = `[${stamp()}] ${result} ${message}`;
  try {
    await writeLog(line);
  } catch (err) {
    console.error('写日志失败:', err.message);
  }
  console.log(line);
  process.exitCode = status;
}

main();