#!/usr/bin/env bash
# Build from the project root on Linux after npm ci && npm run check.
set -euo pipefail
AUTO_PORTABLE=1 npm run build
mkdir -p .cache
get_asset() {
  local asset=".cache/$1"
  if [[ ! -f "$asset" ]]; then
    curl -fsSL --retry 2 "$2" -o "$asset.part"
    mv "$asset.part" "$asset"
  fi
  echo "$3  $asset" | sha256sum --check
}
get_asset node-v24.22.3-win-x64.zip https://nodejs.org/dist/v24.22.3/node-v24.22.3-win-x64.zip e612af99f626ab415ea225af6bce5c971feb448cb5cae250bb1c3fa50c5f7d9f
get_asset win-cpu-x64.zip https://github.com/ggml-org/llama.cpp/releases/download/b13385/llama-b13385-bin-win-cpu-x64.zip 151375d72b371fdc4b8eb3c888eae307a38db0a0e37b75c33dfb552edd80ff59
get_asset license-llama.txt https://raw.githubusercontent.com/ggml-org/llama.cpp/451ada150/LICENSE 94f29bbed6a22c35b992c5c6ebf0e7c92f13b836b90f36f461c9cf2f0f1d010d
work=$(mktemp -d .cache/portable.XXXXXXXX)
out="$work/AutoMate/runtime"
mkdir -p "$out/ai"
cp -r .next/standalone/{.next,server.js,node_modules,package.json} "$out/"
cp -r .next/static "$out/.next/"
cp -r public scripts/desktop.mjs "$out/"
cp .cache/license-llama.txt "$out/ai/"
unzip -q .cache/win-cpu-x64.zip '*.dll' 'llama-server.exe' 'LICENSE*' -d "$out/ai"
unzip -p .cache/node-v24.22.3-win-x64.zip 'node-v24.22.3-win-x64/node.exe' > "$out/node.exe"
unzip -p .cache/node-v24.22.3-win-x64.zip 'node-v24.22.3-win-x64/LICENSE' > "$out/LICENSE-node.txt"
rm -rf "$out"/node_modules/@img/*linux*
node --input-type=module <<'JS'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
const dep=JSON.parse(readFileSync('package-lock.json')).packages['node_modules/@img/sharp-win32-x64']
const archive=execFileSync('curl',['-fsSL','--retry','2',dep.resolved],{maxBuffer:50000000})
if('sha512-'+createHash('sha512').update(archive).digest('base64')!==dep.integrity)throw Error('sharp integrity')
writeFileSync('.cache/sharp.tgz',archive)
JS
mkdir -p "$out/node_modules/@img/sharp-win32-x64"
tar xzf .cache/sharp.tgz -C "$out/node_modules/@img/sharp-win32-x64" --strip-components=1
bash scripts/window.sh "$out"
if find "$out" \( -name '.env*' -o -name '.care' -o -name '*.sqlite*' -o -name '*.gguf' \) | grep .; then exit 1; fi
(cd "$work" && zip -qr AutoMate-Windows-x64.zip AutoMate)
mv "$work/AutoMate-Windows-x64.zip" .cache/
(cd .cache && sha256sum AutoMate-Windows-x64.zip > SHA256SUMS.txt)
