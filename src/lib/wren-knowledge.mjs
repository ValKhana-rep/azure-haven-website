// Wren's knowledge file for the connected build: assets/data/wren-knowledge.json, read by the Hub's Wren service.
// It holds the public facts from content/site-data.mjs (the same facts the pages show), with the internal-only
// fields stripped, every object's keys sorted, and pretty-printed, so the same data always gives the same bytes.
// Pure: no files, no output. Owned by the build agent; written by tools/build.mjs --target=connected only.

export const WREN_KNOWLEDGE_FILE = 'assets/data/wren-knowledge.json'
export const WREN_KNOWLEDGE_SOURCE = 'content/site-data.mjs'

/**
 * Keys that never reach Wren, at any depth. They are build or editorial details, not facts a guest is told:
 *   photo        image ids for the page builder
 *   sortMinutes  a sort key for the day chart ("the original publishes no time" for some entries)
 *   outletId     an internal record id
 *   link         in-page anchors from the original site, not pages of this one
 *   nav          the original site's menu and its placeholder targets
 *   periodNote   an editorial note about the source ("No year is stated")
 * Values that are null (facts the original never published) are dropped too: Wren must not read them as "none".
 */
export const INTERNAL_KEYS = Object.freeze(['link', 'nav', 'outletId', 'periodNote', 'photo', 'sortMinutes'])

const internal = new Set(INTERNAL_KEYS)

/** A copy of value with internal keys and null values removed and every object's keys in sorted order. */
export function publicFacts(value) {
  if (Array.isArray(value)) return value.filter((v) => v !== null && v !== undefined).map(publicFacts)
  if (value && typeof value === 'object') {
    const out = {}
    for (const key of Object.keys(value).sort()) {
      if (internal.has(key)) continue
      const v = value[key]
      if (v === null || v === undefined || typeof v === 'function') continue
      out[key] = publicFacts(v)
    }
    return out
  }
  return value
}

/** The file's text: the public facts plus { generatedFrom }, keys sorted, two-space indent, trailing newline. */
export function wrenKnowledge(data) {
  const facts = publicFacts({ ...data, generatedFrom: WREN_KNOWLEDGE_SOURCE })
  return `${JSON.stringify(facts, null, 2)}\n`
}
