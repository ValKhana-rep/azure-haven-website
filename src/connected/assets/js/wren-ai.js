/* Wren's AI helper, for the CONNECTED build only. This is the one script that makes a network request.
   Classic deferred script, IIFE, shares only window.AH. It reads <meta name="wren-endpoint" content="/azure-haven/api/wren">,
   which only connected pages emit; without that meta it does nothing at all (so it is inert on the public site).
   With it, it hands AH.concierge.setRemote a function that POSTs { question, page } to the endpoint with
   credentials: 'omit' and an 8 s abort, checks the reply is { answer: text, sources: [{ title, href }] }, and rejects on
   any problem, so Wren falls back to its own answer. The answer is shown with textContent by concierge.js, never as HTML.
   Also loadable in Node for tests (module.exports guard): require() it and call AH.wrenAi.createRemote(endpoint, opts). */
(function () {
  'use strict'

  var HAS_DOM = typeof window !== 'undefined' && typeof document !== 'undefined'
  var AH = HAS_DOM ? (window.AH = window.AH || {}) : {}

  var MAX_QUESTION = 500
  var MAX_ANSWER = 1200
  var MAX_SOURCES = 10
  var TIMEOUT_MS = 8000
  // A root-relative path on this host: no scheme, no host, no "//", no query.
  var ENDPOINT = /^\/(?!\/)[\w\-./]*$/

  /** The endpoint path from the meta content, or null when it is absent or not a same-host path. Pure. */
  function readEndpoint(content) {
    if (typeof content !== 'string') return null
    var p = content.trim()
    return ENDPOINT.test(p) ? p : null
  }

  /** The reply as { answer, sources } with the answer trimmed to MAX_ANSWER characters; throws on any other shape. Pure. */
  function validate(json) {
    if (!json || typeof json !== 'object' || Array.isArray(json)) throw new Error('reply is not an object')
    if (typeof json.answer !== 'string') throw new Error('reply has no answer text')
    var answer = json.answer.trim()
    if (!answer) throw new Error('reply answer is empty')
    if (!Array.isArray(json.sources)) throw new Error('reply has no sources list')
    var sources = json.sources.slice(0, MAX_SOURCES).map(function (s) {
      if (!s || typeof s !== 'object' || typeof s.title !== 'string' || typeof s.href !== 'string') throw new Error('a source is not { title, href }')
      return { title: s.title, href: s.href }
    })
    return { answer: answer.length > MAX_ANSWER ? answer.slice(0, MAX_ANSWER) : answer, sources: sources }
  }

  /**
   * fn(question) -> Promise<{ answer, sources }> that POSTs to endpoint. opts: fetch (the fetch function, for tests),
   * page (sent with each question), timeoutMs (default 8000), AbortController (for tests).
   */
  function createRemote(endpoint, opts) {
    opts = opts || {}
    var limit = opts.timeoutMs || TIMEOUT_MS
    var Abort = opts.AbortController || (typeof AbortController !== 'undefined' ? AbortController : null)
    var send = opts.fetch || (HAS_DOM && window.fetch ? function (url, init) { return window.fetch(url, init) } : null)
    return function (question) {
      return new Promise(function (resolve, reject) {
        var q = typeof question === 'string' ? question.trim() : ''
        if (!q || q.length > MAX_QUESTION) { reject(new Error('question must be 1 to 500 characters')); return }
        if (!send || !Abort) { reject(new Error('this browser cannot ask the endpoint')); return }
        var controller = new Abort()
        var finished = false
        var timer = setTimeout(function () {
          if (finished) return
          finished = true
          controller.abort()
          reject(new Error('no reply within ' + limit + ' ms'))
        }, limit)
        function end(f, v) { if (finished) return; finished = true; clearTimeout(timer); f(v) }
        var reply
        try {
          reply = send(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ question: q, page: String(opts.page || '') }),
            credentials: 'omit',
            cache: 'no-store',
            signal: controller.signal
          })
        } catch (e) { end(reject, e); return }
        Promise.resolve(reply).then(function (res) {
          if (!res || res.status !== 200) throw new Error('endpoint answered ' + (res && res.status))
          return res.json()
        }).then(function (json) {
          end(resolve, validate(json))
        }).catch(function (e) { end(reject, e) })
      })
    }
  }

  /** The call panel's token request (wren-call.js asks for it): a POST with no cookie and no referrer. This script is the one
   *  place the connected build makes its own network requests, so the call panel does not call fetch itself. */
  function postCallToken(url, init) {
    if (!HAS_DOM || typeof window.fetch !== 'function') return Promise.reject(new Error('this browser cannot start a call'))
    return window.fetch(url, init)
  }

  /** The page's file name, as the site's own links write it (index.html for the folder itself). */
  function pageName(pathname) {
    var last = String(pathname || '').split('/').pop()
    return last || 'index.html'
  }

  function init() {
    var meta = document.querySelector('meta[name="wren-endpoint"]')
    var endpoint = meta && readEndpoint(meta.getAttribute('content'))
    if (!endpoint) return
    var remote = createRemote(endpoint, { page: pageName(window.location.pathname) })
    function attach() {
      if (AH.concierge && AH.concierge.setRemote) { AH.concierge.setRemote(remote); return true }
      return false
    }
    // Both scripts are deferred; if this one runs first, concierge.js has run by DOMContentLoaded.
    if (!attach() && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', attach)
  }

  AH.wrenAi = { readEndpoint: readEndpoint, validate: validate, createRemote: createRemote, pageName: pageName, postCallToken: postCallToken, TIMEOUT_MS: TIMEOUT_MS, MAX_ANSWER: MAX_ANSWER }

  if (typeof module !== 'undefined' && module.exports) module.exports = AH

  if (HAS_DOM) init()
})()
