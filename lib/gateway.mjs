// gateway.mjs — FreeLLMAPI 网关（零 npm，只用内置模块）
// 功能：从 keys.env 读 FREELMAPI_API_KEY（只读、不打印、不入库、不进日志），封装 FreeLLMAPI 调用
// FreeLLMAPI 已在本机运行：http://127.0.0.1:31415/v1，model=auto
// 说明：Node 18+ 原生自带全局 fetch，此处直接用全局 fetch，无任何第三方包

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { existsSync } from 'node:fs';

// keys.env 路径：~/Documents/deepseek-harness/default-workspace/freellmapi/密钥一键包/keys.env
// 使用 process.env.HOME 展开 ~
const KEYS_PATH = join(
  process.env.HOME,
  'Documents',
  'deepseek-harness',
  'default-workspace',
  'freellmapi',
  '密钥一键包',
  'keys.env',
);

// 从 keys.env 只读一次，返回 key 字符串（若读取失败返回 null）
// 注意：此函数不打印、不记录 key，只把值留在内存里交给调用方
async function loadApiKey() {
  if (!existsSync(KEYS_PATH)) return null;
  const raw = await readFile(KEYS_PATH, 'utf-8');
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('FREELMAPI_API_KEY=')) {
      const key = trimmed.slice('FREELMAPI_API_KEY='.length).trim();
      if (key) return key;
    }
  }
  return null;
}

// 建立网关对象：key 只存在闭包里，不暴露到日志
export async function createGateway() {
  const key = await loadApiKey();
  if (!key) return null;

  const baseUrl = 'http://127.0.0.1:31415/v1';

  return {
    // 发送聊天完成请求
    async chatCompletion(messages, options = {}) {
      const payload = {
        model: options.model || 'auto',
        messages,
        temperature: options.temperature !== undefined ? options.temperature : 0.7,
        max_tokens: options.max_tokens,
      };
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${key}`,
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`FreeLLMAPI error ${res.status}: ${txt}`);
      }
      return res.json();
    },

    // 简单嵌入封装
    async embed(text) {
      const res = await fetch(`${baseUrl}/embeddings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${key}`,
        },
        body: JSON.stringify({ model: 'text-embedding-ada-002', input: text }),
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`Embed error ${res.status}: ${txt}`);
      }
      return res.json();
    },
  };
}
