import { cpSync, copyFileSync, rmSync, writeFileSync } from 'node:fs'
const root = '.cache/site'
rmSync(root, { recursive: true, force: true })
cpSync('public', root, { recursive: true })
cpSync('.next/static', root + '/_next/static', { recursive: true })
for (const name of ['index.html', 'icon.png', 'apple-icon.png', 'manifest.webmanifest']) {
  copyFileSync(
    '.next/server/app/' + name + (name === 'index.html' ? '' : '.body'),
    root + '/' + name,
  )
}
writeFileSync(
  root + '/_headers',
  `/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: same-origin
/sw.js
  Cache-Control: no-cache
/_next/static/*
  Cache-Control: public, max-age=31536000, immutable
`,
)
