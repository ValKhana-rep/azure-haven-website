// Dependency-free CSS minifier for the generated site/assets/css/site.css (used by tools/build.mjs).
//
//   minifyCss(css) -> string
//
// Drops comments, collapses whitespace and removes it only where CSS does not need it (around { } ; , and
// before > ~ ) and after : > ~ ( ). It never touches what is inside quoted strings, url(...) (quoted or not),
// escapes (\:), or calc() operators: a space before or after + and - stays, because calc() needs it.
// The build runs the CSS structure scanner on the unminified source, so minifying does not weaken the check.

const NO_SPACE_AFTER = new Set(['{', '}', ';', ',', ':', '>', '~', '('])
const NO_SPACE_BEFORE = new Set(['{', '}', ';', ',', ')', '>', '~'])

export function minifyCss(css) {
  let out = ''
  let space = false
  const n = css.length

  const put = (text) => {
    if (space && out.length) {
      const prev = out[out.length - 1]
      if (!NO_SPACE_AFTER.has(prev) && !NO_SPACE_BEFORE.has(text[0])) out += ' '
    }
    space = false
    out += text
  }

  let i = 0
  while (i < n) {
    const c = css[i]

    if (c === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2)
      i = end < 0 ? n : end + 2
      space = true
      continue
    }

    if (c === '"' || c === "'") {
      let j = i + 1
      while (j < n && css[j] !== c) {
        if (css[j] === '\\') j++
        j++
      }
      put(css.slice(i, j + 1))
      i = j + 1
      continue
    }

    if (c === '\\') {
      put(css.slice(i, i + 2))
      i += 2
      continue
    }

    if (/\s/.test(c)) {
      space = true
      i++
      continue
    }

    if (c === '}' && out.endsWith(';')) out = out.slice(0, -1)

    put(c)
    i++

    // Unquoted url(...) is copied as it is: its contents are not CSS syntax.
    if (c === '(' && /url\($/i.test(out) && css[i] !== '"' && css[i] !== "'") {
      const end = css.indexOf(')', i)
      const stop = end < 0 ? n : end
      out += css.slice(i, stop)
      i = stop
    }
  }
  return out
}
