// Content-Security-Policy and Permissions-Policy for the CONNECTED build only (the public site carries neither).
// Packet section 2.7. The policy is built from the inline scripts that the pages really carry, so a change to the head
// script in layout.mjs changes the hash by itself. Pure: no files, no output.
import crypto from 'node:crypto'

/** LiveKit Cloud origins the call panel may connect to (signalling over wss, HTTPS for the first request). */
export const CALL_CONNECT_SOURCES = ['wss://*.livekit.cloud', 'https://*.livekit.cloud']
export const PERMISSIONS_POLICY = 'microphone=(self), camera=()'

/** The SHA-256 source expression ('sha256-…') for each inline <script> (no src, no type) in an HTML document. */
export function inlineScriptHashes(html) {
  const hashes = []
  for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    hashes.push(`'sha256-${crypto.createHash('sha256').update(m[1], 'utf8').digest('base64')}'`)
  }
  return [...new Set(hashes)]
}

/** The connected build's policy. hashes: the inline-script sources from inlineScriptHashes. */
export function connectedPolicy(hashes) {
  return [
    "default-src 'self'",
    ["script-src 'self'", ...hashes].join(' '),
    // Inline style attributes come from the icon sprite and from the page scripts; no inline script is allowed.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "media-src 'self' blob:",
    ["connect-src 'self'", ...CALL_CONNECT_SOURCES].join(' '),
    "worker-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join('; ')
}

/** The meta tag for a page (browsers ignore frame-ancestors in a meta; the _headers file carries it). */
export function cspMeta(policy) {
  return `<meta http-equiv="Content-Security-Policy" content="${policy}">`
}

/** The header lines for the Hub's web server, in the Netlify-style _headers layout the build writes. */
export function headersFile(policy) {
  return ['/*', `  Content-Security-Policy: ${policy}`, `  Permissions-Policy: ${PERMISSIONS_POLICY}`, ''].join('\n')
}
