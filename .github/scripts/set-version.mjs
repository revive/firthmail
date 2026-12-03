/**
 * 把 release tag 的版本号写进 Tauri 配置和前端 package.json。
 *
 * 用 `node .github/scripts/set-version.mjs v0.2.0` 调用；tag 不是 x.y.z 形式时
 * 什么都不改（避免把 "nightly" 之类的名字写进去）。
 */
import { readFileSync, writeFileSync } from 'node:fs';

const tag = process.argv[2] ?? '';
const version = tag.replace(/^v/i, '').trim();

if (!/^\d+\.\d+\.\d+/.test(version)) {
  console.log(`[version] tag "${tag}" 不是版本号，保持原样`);
  process.exit(0);
}

const edits = [
  ['apps/desktop/src-tauri/tauri.conf.json', (json) => (json.version = version)],
  ['apps/desktop/package.json', (json) => (json.version = version)],
];

for (const [path, apply] of edits) {
  const json = JSON.parse(readFileSync(path, 'utf8'));
  apply(json);
  writeFileSync(path, `${JSON.stringify(json, null, 2)}\n`);
  console.log(`[version] ${path} → ${version}`);
}
