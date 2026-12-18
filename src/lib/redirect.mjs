// Static redirect pages for old or alternative addresses. Owned by the build agent. Pure: no file access.
// The site has no server, so a redirect is a small page: a meta refresh, a canonical link to the target, and a plain link for
// a reader with JS and meta refresh off. The build writes one <from>.html per entry, in both targets.
import { esc } from './helpers.mjs'
import { WREN_ENDPOINT } from '../layout.mjs'

/** from: the file stem written at the site root (events -> events.html); to: the page it sends a reader to, relative to the root. */
export const REDIRECTS = Object.freeze([
  { from: 'events', to: 'contact.html#events', label: 'Weddings, boardroom days and events' },
])

/**
 * The redirect page's HTML. The connected build also carries the Wren endpoint meta, because every page in that build must
 * (tools/qa/guard.mjs). The public build never does.
 */
export function redirectPage({ to, label, connected = false }) {
  if (!to || /^(https?:|\/\/|javascript:)/i.test(to)) throw new Error(`redirect target must be a relative page: ${JSON.stringify(to)}`)
  const target = esc(to)
  const name = esc(label)
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">
    <title>${name} | Azure Haven</title>
    <meta http-equiv="refresh" content="0; url=${target}">
    <link rel="canonical" href="${target}">${connected ? `\n    <meta name="wren-endpoint" content="${esc(WREN_ENDPOINT)}">` : ''}
  </head>
  <body>
    <main id="main">
      <p><a href="${target}">Continue to ${name}</a></p>
    </main>
  </body>
</html>
`
}
