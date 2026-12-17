#!/usr/bin/env bash
# check-deps.sh — 校验零 npm 依赖（无 node_modules、无 package.json 依赖、代码只 import 内置模块）
# 位置：/Users/laiken/OpenBot/Shared/star-scout/scripts/check-deps.sh
# 用法：bash scripts/check-deps.sh
# 退出码：0 = 全部通过；1 = 发现违规

set -euo pipefail

PROJECT_DIR="/Users/laiken/OpenBot/Shared/star-scout"

echo "=== check-deps.sh: verifying zero npm dependencies ==="

fail=0

# 1) 禁止 node_modules
if [ -d "$PROJECT_DIR/node_modules" ]; then
  echo "FAIL: 存在 node_modules/ —— 存在 npm 依赖"
  fail=1
else
  echo "OK: 无 node_modules/"
fi

# 2) 禁止 package.json 里有依赖（允许 package.json 存在但 dependencies/devDependencies 必须为空）
if [ -f "$PROJECT_DIR/package.json" ]; then
  deps=$(node -e '
    try {
      const p = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
      const d = Object.keys(p.dependencies || {});
      const dd = Object.keys(p.devDependencies || {});
      const pd = Object.keys(p.peerDependencies || {});
      console.log([...d, ...dd, ...pd].join(","));
    } catch (e) { console.log("PARSE_ERROR"); }
  ' "$PROJECT_DIR/package.json")
  if [ "$deps" = "PARSE_ERROR" ]; then
    echo "FAIL: package.json 无法解析"
    fail=1
  elif [ -n "$deps" ]; then
    echo "FAIL: package.json 含依赖: $deps"
    fail=1
  else
    echo "OK: package.json 无 dependencies/devDependencies/peerDependencies"
  fi
else
  echo "OK: 无 package.json（纯内置模块工程）"
fi

# 3) 严格扫描 lib/ 与 scripts/ 下所有 .mjs/.js：import/require 只能是内置模块或相对路径
scan_file() {
  local f="$1"
  node -e '
    const fs = require("fs");
    const builtin = new Set(require("module").builtinModules);
    const src = fs.readFileSync(process.argv[1], "utf8");
    const bad = [];
    // import ... from "x" / import "x"
    const impRe = /(?:import|export)[^;\n]*?from\s*["\x27]([^"\x27]+)["\x27]|import\s*["\x27]([^"\x27]+)["\x27]/g;
    // require("x")
    const reqRe = /require\s*\(\s*["\x27]([^"\x27]+)["\x27]\s*\)/g;
    const specs = [];
    let m;
    while ((m = impRe.exec(src))) specs.push(m[1] || m[2]);
    while ((m = reqRe.exec(src))) specs.push(m[1]);
    for (const s of specs) {
      if (!s) continue;
      const bare = s.startsWith("node:") ? s.slice(5) : s;
      const isRel = s.startsWith(".") || s.startsWith("/");
      const isBuiltin = builtin.has(bare) || builtin.has(`node:${bare}`);
      if (!isRel && !isBuiltin) bad.push(s);
    }
    if (bad.length) {
      console.log("BAD:" + [...new Set(bad)].join(","));
      process.exit(1);
    }
  ' "$f"
}

shopt -s nullglob
for d in "$PROJECT_DIR/lib" "$PROJECT_DIR/scripts"; do
  [ -d "$d" ] || continue
  for f in "$d"/*.mjs "$d"/*.js; do
    [ -f "$f" ] || continue
    if out=$(scan_file "$f" 2>&1); then
      echo "OK: $f 只依赖内置模块"
    else
      if echo "$out" | grep -q '^BAD:'; then
        echo "FAIL: $f 含第三方模块: ${out#BAD:}"
      else
        echo "FAIL: $f 解析失败: $out"
      fi
      fail=1
    fi
  done
done

# 3b) 扫描工作区根目录下的 .mjs（含 server.mjs 后端服务）
for f in "$PROJECT_DIR"/*.mjs; do
  [ -f "$f" ] || continue
  if out=$(scan_file "$f" 2>&1); then
    echo "OK: $f 只依赖内置模块"
  else
    if echo "$out" | grep -q '^BAD:'; then
      echo "FAIL: $f 含第三方模块: ${out#BAD:}"
    else
      echo "FAIL: $f 解析失败: $out"
    fi
    fail=1
  fi
done

# 4) 可选：检查 node 与网关是否可用（网关不可用不算依赖违规，只提示）
if command -v node >/dev/null 2>&1; then
  echo "OK: node 可用 ($(node -v))"
else
  echo "WARN: 未找到 node"
fi

gw_code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 http://127.0.0.1:31415/v1/models 2>/dev/null || echo 000)
if [ "$gw_code" = "200" ] || [ "$gw_code" = "401" ] || [ "$gw_code" = "403" ]; then
  echo "OK: 网关 http://127.0.0.1:31415/v1 可访问（HTTP ${gw_code}，未带 key 属正常）"
else
  echo "WARN: 网关 http://127.0.0.1:31415/v1 当前不可访问（不影响依赖检查）"
fi

if [ "$fail" -eq 0 ]; then
  echo "=== OK: 零 npm 依赖（仅内置模块）==="
  exit 0
else
  echo "=== FAIL: 存在 npm 依赖违规 ==="
  exit 1
fi
