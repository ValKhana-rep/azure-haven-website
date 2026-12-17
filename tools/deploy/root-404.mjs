// Make <dir>/404.html's relative URLs root-relative under <base>, at deploy time only.
// A host serves 404.html for any missing URL, nested ones too (/azure-haven-website/a/b/), where the page's relative
// links and assets would resolve under the missing folder: no styles, and "Back to the Haven" is another 404.
// The committed site/ stays all-relative (QA opens it from file://); the Pages workflow runs this on the deploy copy.
// Usage: node tools/deploy/root-404.mjs <dir> <base>     e.g. node tools/deploy/root-404.mjs site /azure-haven-website/
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const KEEP = /^([#/?]|[a-z][a-z0-9+.-]*:)/i // fragments, root-relative, query-only and absolute URLs stay as they are

/** The HTML with every relative href, src and srcset URL prefixed with base (which must start and end with "/"). */
export function rootRelative(html, base) {
  if (!/^\/(.*\/)?$/.test(base)) throw new Error(`base must start and end with "/" (got ${JSON.stringify(base)})`)
  return html
    .replace(/\b(href|src)="([^"]*)"/gi, (m, attr, url) => (KEEP.test(url) ? m : `${attr}="${base}${url}"`))
    .replace(/\bsrcset="([^"]*)"/gi, (m, set) =>
      `srcset="${set.split(',').map((c) => c.trim()).map((c) => (KEEP.test(c) ? c : base + c)).join(', ')}"`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [dir, base] = process.argv.slice(2)
  if (!dir || !base) { console.error('usage: node tools/deploy/root-404.mjs <dir> <base>'); process.exit(2) }
  const file = path.join(dir, '404.html')
  fs.writeFileSync(file, rootRelative(fs.readFileSync(file, 'utf8'), base))
  console.log(`404.html: relative URLs now under ${base}`)
}
