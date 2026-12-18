#!/usr/bin/env bash
set -euo pipefail
out="$1"
root=$(dirname "$out")
cp scripts/desktop.mjs "$out/"
cp WINDOWS.md "$root/SETUP.md"
sed 's/$/\r/' scripts/Phone.cmd > "$root/Phone.cmd"
(
 cd desktop
 go run ./icon
 GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags="-s -w -H windowsgui" -o "../$root/AutoMate.exe" .
)
cp "$root/AutoMate.exe" "$root/AutoMate-Qwen.exe"
(
 cd desktop
 for module in github.com/jchv/go-webview2 github.com/jchv/go-winloader golang.org/x/sys; do
   dir=$(go list -m -f '{{.Dir}}' "$module")
   cat "$dir"/LICENSE*
   if test -f "$dir/webviewloader/sdk/LICENSE.txt"; then cat "$dir/webviewloader/sdk/LICENSE.txt"; fi
   echo
 done
) > "$out/LICENSE-window.txt"
