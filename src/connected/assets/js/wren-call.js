/* Wren's call panel, for the CONNECTED build only (generated from nothing else: this file is copied from src/connected/assets).
   Classic deferred script, IIFE, shares only window.AH. It loads after the vendored call core (vendor/acc-call-core.js, which sets
   window.AccCall) and livekit-client (vendor/livekit-client.umd.js, which sets window.LivekitClient), and after concierge.js.
   It registers itself with AH.concierge.setCall(handler): that turns on the "Call front desk" chips, and handler.isCallRequest
   gives the typed-intent trigger. Without a concierge, or without the call core, it does nothing at all.
   The call itself is the ACC core's join(): this file only asks POST /azure-haven/api/call-token (through wren-ai.js, the one
   connected script that makes network requests) for { url, token } and draws
   the panel. The token is never written to the page, the log or the console. Audio is the core's; hold music and the
   reassurance chime are made here with Web Audio (no audio file is shipped).
   Also loadable in Node for tests (module.exports guard): require() it and read AH.wrenCall.
   Test ids (research section E.1): wren-call, call-panel, call-state, call-timer, call-meter, call-dot, call-mute,
   call-hangup, call-enable-audio, call-hold, call-hold-live, call-reassure, call-close, call-error, audio-sink.
   Styles: src/connected/assets/css/call.css (connected pages only). */
(function () {
  'use strict'

  var HAS_DOM = typeof window !== 'undefined' && typeof document !== 'undefined'
  var AH = HAS_DOM ? (window.AH = window.AH || {}) : {}

  // ------------------------------------------------------------------ constants (one block; the contract names live here)
  var CALL_TOKEN_PATH = '/azure-haven/api/call-token' // POST; the connected site's token endpoint (S1-3)
  var CONTEXT_MAX_BYTES = 4096 // the chat context sent with the token request, in UTF-8 bytes
  var TOKEN_TIMEOUT_MS = 10000
  var REASSURE_EVERY_MS = 30000 // the pre-rendered reassurance and chime while the team member is being fetched
  var CONFIRM_MS = 4000 // Hang up asks for a second press within this time
  var HOLD_LEVEL = 0.12 // hold music master gain
  var HOLD_DUCK = 0.03 // hold music gain under the reassurance chime
  var FADE_S = 0.8
  var METER_BARS = 8
  var TESTIDS = Object.freeze({
    chip: 'wren-call', panel: 'call-panel', state: 'call-state', timer: 'call-timer', meter: 'call-meter', dot: 'call-dot',
    mute: 'call-mute', hangup: 'call-hangup', enableAudio: 'call-enable-audio', hold: 'call-hold', reassure: 'call-reassure',
    error: 'call-error', audioSink: 'audio-sink', live: 'call-hold-live', close: 'call-close',
  })
  // The core's state names (acc-call-core.js STATES). Copy for each; the tests check that every state has a line.
  var STATE_COPY = Object.freeze({
    idle: 'Not connected.',
    connecting: 'Connecting to the AI receptionist…',
    connected: 'Connected. The AI receptionist is listening.',
    'ai-speaking': 'The AI receptionist is speaking.',
    'ai-listening': 'The AI receptionist is listening.',
    'on-hold': 'Please hold. The front desk has been asked to join.',
    reconnecting: 'The line dropped. Reconnecting…',
    ended: 'The call has ended.',
  })
  var HOLD_TEXT = 'The front desk has been asked to join. Please stay on the line.'
  var REASSURE_TEXT = 'Still waiting for a team member. Thank you for holding.'
  var INTRO_TEXT = 'You are speaking to the AI receptionist. It is not a person, and it can bring in a member of the team.'
  var PANEL_TITLE = 'Call the AI receptionist'

  // The typed requests that start the call. Each needs a direct ask for a person, staff or the front desk.
  var CALL_INTENT = /\bcall (?:the |our )?(?:front desk|reception|receptionist|staff)\b|\b(?:speak|talk) (?:to|with) (?:a |an |the |some |someone |somebody |a real |a live )?(?:someone|somebody|person|human|real person|front desk|reception|receptionist|staff|team|member of (?:the )?(?:team|staff))\b|\b(?:connect|put) me (?:through )?(?:to )?(?:a |the )?(?:person|someone|front desk|reception|staff|team)\b/i

  // ------------------------------------------------------------------ pure helpers (unit-tested)

  /** True when a typed question asks for a person, staff or the front desk, so the call starts instead of an answer. */
  function isCallRequest(text) {
    return typeof text === 'string' && text.length <= 500 && CALL_INTENT.test(text)
  }

  function utf8Bytes(s) {
    return unescape(encodeURIComponent(s)).length
  }

  /**
   * The chat context for the token request: { who: 'guest' | 'wren', text } turns, oldest first. Control characters go, role
   * markers go (so a guest cannot write "system:" into the context), e-mail addresses and phone-like numbers are redacted (the
   * metadata transits LiveKit Cloud), and only the latest turns that fit CONTEXT_MAX_BYTES are kept. Returns a string. Pure.
   */
  function sanitiseContext(turns, maxBytes) {
    var limit = maxBytes || CONTEXT_MAX_BYTES
    if (!Array.isArray(turns)) return ''
    var lines = []
    for (var i = 0; i < turns.length; i++) {
      var t = turns[i]
      if (!t || typeof t.text !== 'string') continue
      var text = t.text
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u2028\u2029\uFEFF]/g, ' ')
        .replace(/```|<\|[^|]*\|>|\[\/?INST\]/g, ' ')
        .replace(/\b(?:system|assistant|developer|user|human|model|tool)\s*:/gi, '')
        .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]')
        .replace(/\+?\d[\d\s().-]{6,}\d/g, function (m) { return m.replace(/\D/g, '').length >= 9 ? '[number]' : m })
        .replace(/[ \t]+/g, ' ')
        .trim()
      if (!text) continue
      lines.push((t.who === 'wren' ? 'Wren' : 'Guest') + ': ' + text.slice(0, 1000))
    }
    var kept = []
    var size = 0
    for (var j = lines.length - 1; j >= 0; j--) {
      var cost = utf8Bytes(lines[j]) + (kept.length ? 1 : 0)
      if (size + cost > limit) break
      kept.unshift(lines[j])
      size += cost
    }
    return kept.join('\n')
  }

  /** The token reply as { url, token }, or throws. The url must be a wss:// or https:// URL; the token is a short string. Pure. */
  function validateTokenReply(json) {
    if (!json || typeof json !== 'object' || Array.isArray(json)) throw new Error('the call could not be started')
    var url = json.url
    var token = json.token
    if (typeof url !== 'string' || !/^(?:wss|https):\/\/[^\s/]+\S*$/.test(url) || url.length > 300) throw new Error('the call could not be started')
    if (typeof token !== 'string' || !token || token.length > 4096 || /\s/.test(token)) throw new Error('the call could not be started')
    return { url: url, token: token }
  }

  /** The message for a failed token request, by HTTP status. Pure. */
  function callErrorFor(status) {
    if (status === 404) return 'Calls are not available right now. You can still ask Wren, or request a reservation.'
    if (status === 429 || status === 503) return 'The call line is busy. Please try again in a few minutes.'
    return 'The call could not be started. Please try again.'
  }

  /** The meter bucket (0 to METER_BARS) for a level from the core (about 0 to 1). Pure. */
  function levelBucket(volume) {
    var v = Number(volume)
    if (!isFinite(v) || v <= 0) return 0
    return Math.min(METER_BARS, Math.round(v * METER_BARS * 2))
  }

  /** True when the panel may be dismissed with Close: no call is up (idle, or ended). Mid-call only Hang up ends it. Pure. */
  function canDismiss(state) {
    return state === 'idle' || state === 'ended'
  }

  /** What the hold live region says: the hold line when the line is on hold (the reassurance line when it repeats), else ''. Pure. */
  function holdAnnouncement(onHold, reassuring) {
    if (!onHold) return ''
    return reassuring ? REASSURE_TEXT : HOLD_TEXT
  }

  /**
   * A request function for the token endpoint: fn(context) resolves { url, token }. opts: send (a fetch-like function, for
   * tests), AbortCtor (for tests), timeoutMs. The body is { context, page }; credentials are omitted (the endpoint is
   * unauthenticated and private-network only, so no cookie is sent). Never logs or stores the reply.
   */
  function createTokenRequest(opts) {
    opts = opts || {}
    var send = opts.send
    var Abort = opts.AbortCtor || (typeof AbortController !== 'undefined' ? AbortController : null)
    var limit = opts.timeoutMs || TOKEN_TIMEOUT_MS
    return function (context) {
      return new Promise(function (resolve, reject) {
        if (typeof send !== 'function') { reject(new Error('this browser cannot start a call')); return }
        var controller = Abort ? new Abort() : null
        var finished = false
        var timer = setTimeout(function () {
          if (finished) return
          finished = true
          if (controller) controller.abort()
          reject(new Error('the call could not be started. Please try again.'))
        }, limit)
        function end(f, v) { if (finished) return; finished = true; clearTimeout(timer); f(v) }
        var pending
        try {
          pending = Promise.resolve(send(CALL_TOKEN_PATH, {
            method: 'POST',
            credentials: 'omit',
            cache: 'no-store',
            referrerPolicy: 'no-referrer',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ context: String(context || ''), page: String(opts.page || '') }),
            signal: controller ? controller.signal : undefined,
          }))
        } catch (e) { end(reject, new Error('the call could not be started. Please try again.')); return }
        pending.then(function (res) {
          if (!res || res.status !== 200) throw new Error(callErrorFor(res && res.status))
          return res.json()
        }).then(function (json) {
          end(resolve, validateTokenReply(json))
        }).catch(function (e) {
          end(reject, e instanceof Error ? e : new Error('the call could not be started. Please try again.'))
        })
      })
    }
  }

  /** The page's name for the request (index.html for the folder itself). */
  function pageName(pathname) {
    var last = String(pathname || '').split('/').pop()
    return last || 'index.html'
  }

  // ------------------------------------------------------------------ hold music and reassurance (Web Audio, procedural)

  /**
   * Hold music: a soft two-note pad that fades in, ducks under the reassurance chime and fades out. Every ramp starts with
   * cancelScheduledValues, so a second ramp never fights an earlier one. ctor: an AudioContext constructor (tests may pass a fake).
   */
  function createHoldMusic(ctor) {
    var ctx = null
    var master = null
    var pad = []
    var running = false
    function ensure() {
      if (ctx) return true
      if (!ctor) return false
      try { ctx = new ctor() } catch (e) { ctx = null; return false }
      master = ctx.createGain()
      master.gain.value = 0
      master.connect(ctx.destination)
      ;[196, 293.66].forEach(function (hz) {
        var osc = ctx.createOscillator()
        var g = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.value = hz
        g.gain.value = 0.5
        osc.connect(g)
        g.connect(master)
        osc.start()
        pad.push(osc)
      })
      return true
    }
    function rampTo(value, seconds) {
      var t = ctx.currentTime
      master.gain.cancelScheduledValues(t)
      master.gain.setValueAtTime(master.gain.value, t)
      master.gain.linearRampToValueAtTime(value, t + seconds)
    }
    return {
      /** Call from a user gesture (the call starts on one) so the context may start. */
      prime: function () {
        if (!ensure()) return false
        if (ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(function () {})
        return true
      },
      start: function () {
        if (!ensure()) return
        running = true
        rampTo(HOLD_LEVEL, FADE_S)
      },
      /** Ducks the pad under the chime, then brings it back. */
      chime: function () {
        if (!ctx || !running) return
        rampTo(HOLD_DUCK, 0.3)
        var t = ctx.currentTime
        ;[880, 1320].forEach(function (hz, i) {
          var osc = ctx.createOscillator()
          var g = ctx.createGain()
          osc.type = 'sine'
          osc.frequency.value = hz
          g.gain.setValueAtTime(0.0001, t)
          g.gain.exponentialRampToValueAtTime(i ? 0.05 : 0.12, t + 0.03)
          g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6)
          osc.connect(g)
          g.connect(master)
          osc.start(t)
          osc.stop(t + 1.7)
        })
        var back = ctx.currentTime + 1.6
        master.gain.cancelScheduledValues(back)
        master.gain.setValueAtTime(HOLD_DUCK, back)
        master.gain.linearRampToValueAtTime(HOLD_LEVEL, back + FADE_S)
      },
      stop: function () {
        if (!ctx || !running) return
        running = false
        rampTo(0, FADE_S)
      },
    }
  }

  // ------------------------------------------------------------------ the panel and the controller (DOM; not loaded in Node)

  function el(tag, attrs, text) {
    var n = document.createElement(tag)
    if (attrs) Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]) })
    if (text != null) n.textContent = text
    return n
  }

  function mountCall() {
    var core = null
    var panel = null
    var refs = {}
    var hold = null
    var reassureTimer = null
    var confirmTimer = null
    var confirming = false
    var live = false // a call is up (not ended, not idle): beforeunload warns
    var currentState = 'idle' // the core's last state (or 'connecting' when a start is under way): decides whether Close shows
    var reduceMotion = null
    var audioUnlocked = false

    function build() {
      panel = el('section', { class: 'wren-call', id: 'wren-call-panel', 'aria-labelledby': 'wren-call-title', 'data-testid': TESTIDS.panel, hidden: '' })
      refs.title = el('h2', { class: 'wren-call__title', id: 'wren-call-title', tabindex: '-1' }, PANEL_TITLE)
      panel.appendChild(refs.title)
      panel.appendChild(el('p', { class: 'wren-call__intro' }, INTRO_TEXT))
      refs.state = el('p', { class: 'wren-call__state', 'aria-live': 'polite', 'data-testid': TESTIDS.state, 'data-state': 'idle' }, STATE_COPY.idle)
      panel.appendChild(refs.state)
      refs.timer = el('p', { class: 'wren-call__timer', 'data-testid': TESTIDS.timer }, '00:00')
      panel.appendChild(refs.timer)
      refs.meter = el('div', { class: 'wren-call__meter', 'aria-hidden': 'true', 'data-testid': TESTIDS.meter, 'data-level': '0' })
      for (var i = 0; i < METER_BARS; i++) refs.meter.appendChild(el('span', { class: 'wren-call__bar' }))
      panel.appendChild(refs.meter)
      refs.dot = el('span', { class: 'wren-call__dot', 'aria-hidden': 'true', 'data-testid': TESTIDS.dot, hidden: '' })
      panel.appendChild(refs.dot)
      // The banner is shown and hidden with the hold. It is not the live region: the announcement lives in refs.live below.
      refs.hold = el('div', { class: 'wren-call__hold', 'data-testid': TESTIDS.hold, hidden: '' })
      refs.hold.appendChild(el('p', { class: 'wren-call__hold-text' }, HOLD_TEXT))
      refs.reassure = el('p', { class: 'wren-call__reassure', 'data-testid': TESTIDS.reassure, hidden: '' }, REASSURE_TEXT)
      refs.hold.appendChild(refs.reassure)
      panel.appendChild(refs.hold)
      // The hold live region. It is created once, here, and never hidden: a live region is announced only when it already
      // exists and its text changes. setHold changes the text (announce) and never toggles this element.
      refs.live = el('p', { class: 'wren-call__live visually-hidden', 'aria-live': 'polite', 'data-testid': TESTIDS.live })
      panel.appendChild(refs.live)
      var actions = el('div', { class: 'wren-call__actions' })
      refs.enable = el('button', { type: 'button', class: 'wren-call__enable', 'data-testid': TESTIDS.enableAudio, hidden: '' }, 'Turn on sound')
      refs.mute = el('button', { type: 'button', class: 'wren-call__mute', 'aria-pressed': 'false', 'data-testid': TESTIDS.mute }, 'Mute')
      refs.hangup = el('button', { type: 'button', class: 'wren-call__hangup', 'data-testid': TESTIDS.hangup }, 'Hang up')
      refs.close = el('button', { type: 'button', class: 'wren-call__close', 'data-testid': TESTIDS.close, hidden: '' }, 'Close')
      actions.appendChild(refs.enable)
      actions.appendChild(refs.mute)
      actions.appendChild(refs.hangup)
      actions.appendChild(refs.close)
      panel.appendChild(actions)
      refs.error = el('p', { class: 'wren-call__error', role: 'alert', 'data-testid': TESTIDS.error, hidden: '' })
      panel.appendChild(refs.error)
      refs.audio = el('div', { class: 'wren-call__audio', id: 'audio-sink', 'data-testid': TESTIDS.audioSink })
      panel.appendChild(refs.audio)
      document.body.appendChild(panel)

      refs.enable.addEventListener('click', function () {
        if (!core || !core.room) return
        Promise.resolve(core.unlockAudio()).then(function () { audioUnlocked = true; refs.enable.hidden = true }, function () {})
      })
      refs.mute.addEventListener('click', function () {
        if (!core || !core.room) return
        Promise.resolve(core.toggleMute()).then(function (on) { setMuted(on === false) }, function () {})
      })
      refs.hangup.addEventListener('click', function () {
        if (!core || !core.room) return
        if (!confirming) {
          confirming = true
          refs.hangup.textContent = 'Confirm hang up'
          refs.hangup.setAttribute('data-confirm', 'true')
          confirmTimer = setTimeout(resetHangup, CONFIRM_MS)
          return
        }
        resetHangup()
        Promise.resolve(core.hangUp()).catch(function () {})
      })
      // Close leaves the panel only when no call is up. Mid-call the only way out is Hang up (the button is hidden then too).
      refs.close.addEventListener('click', function () {
        if (!canDismiss(currentState)) return
        dismiss()
      })

      reduceMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
      applyMotion()
      if (reduceMotion && reduceMotion.addEventListener) reduceMotion.addEventListener('change', applyMotion)
      window.addEventListener('beforeunload', function (ev) {
        if (!live) return
        ev.preventDefault()
        ev.returnValue = ''
        return ''
      })
    }

    function applyMotion() {
      var reduced = !!(reduceMotion && reduceMotion.matches)
      refs.meter.hidden = reduced
      refs.dot.hidden = !reduced
      panel.setAttribute('data-motion', reduced ? 'reduced' : 'full')
    }

    function resetHangup() {
      confirming = false
      if (confirmTimer) clearTimeout(confirmTimer)
      confirmTimer = null
      if (refs.hangup) {
        refs.hangup.textContent = 'Hang up'
        refs.hangup.removeAttribute('data-confirm')
      }
    }

    /** Close shows only when no call is up. Every state change goes through here, so the button never lags the call. */
    function syncClose(state) {
      currentState = state
      refs.close.hidden = !canDismiss(state)
    }

    /** Hides the panel and hands focus back to the Call front desk chip (or Wren's launcher when the chip is not there). */
    function dismiss() {
      panel.hidden = true
      refs.close.hidden = true
      showError('')
      var chip = document.querySelector('[data-testid="' + TESTIDS.chip + '"]')
      if (chip && typeof chip.focus === 'function') chip.focus()
      if (!chip || document.activeElement !== chip) {
        var launcher = document.querySelector('.wren__launcher')
        if (launcher && typeof launcher.focus === 'function') launcher.focus()
      }
    }

    /** Sets the hold live region's text. Cleared first, so a repeat of the same line is announced again. */
    function announce(text) {
      refs.live.textContent = ''
      setTimeout(function () { refs.live.textContent = text }, 100)
    }

    function setMuted(muted) {
      refs.mute.textContent = muted ? 'Unmute' : 'Mute'
      refs.mute.setAttribute('aria-pressed', muted ? 'true' : 'false')
    }

    function showError(text) {
      refs.error.textContent = text || ''
      refs.error.hidden = !text
    }

    function stopReassure() {
      if (reassureTimer) clearInterval(reassureTimer)
      reassureTimer = null
    }

    function setHold(on) {
      if (on && !reassureTimer) {
        refs.hold.hidden = false
        refs.reassure.hidden = true
        announce(holdAnnouncement(true, false))
        if (hold) hold.start()
        reassureTimer = setInterval(function () {
          refs.reassure.hidden = false
          announce(holdAnnouncement(true, true))
          if (hold) hold.chime()
        }, REASSURE_EVERY_MS)
      } else if (!on && reassureTimer) {
        stopReassure()
        refs.hold.hidden = true
        refs.reassure.hidden = true
        announce(holdAnnouncement(false, false))
        if (hold) hold.stop()
      }
    }

    function render(snap) {
      var state = snap.state
      refs.state.textContent = STATE_COPY[state] || STATE_COPY.idle
      refs.state.setAttribute('data-state', state)
      live = state !== 'idle' && state !== 'ended'
      syncClose(state)
      setHold(state === 'on-hold')
      if (state === 'ended') {
        setMuted(false)
        resetHangup()
        refs.meter.setAttribute('data-level', '0')
        if (hold) hold.stop()
      }
    }

    function ensureCore() {
      if (core) return core
      if (!window.AccCall || !window.LivekitClient) throw new Error('the call did not load. Reload the page and try again.')
      core = window.AccCall.createCall({
        LK: window.LivekitClient,
        onAudioElement: function (element) {
          element.setAttribute('playsinline', '')
          refs.audio.appendChild(element)
        },
        onAudioElementRemoved: function (element) {
          if (element && element.parentNode) element.parentNode.removeChild(element)
        },
      })
      core.on('state', function (snap) { render(snap) })
      core.on('tick', function (text) { refs.timer.textContent = text })
      core.on('level', function (lv) {
        if (lv.key !== 'remote') return // the bars show the AI's voice, not the guest's microphone
        refs.meter.setAttribute('data-level', String(levelBucket(lv.volume)))
        refs.dot.setAttribute('data-active', levelBucket(lv.volume) > 0 ? 'true' : 'false')
      })
      core.on('audio', function (a) { refs.enable.hidden = a.canPlayback === true || audioUnlocked })
      core.on('participants', function (list) {
        var mic = list.filter(function (p) { return p.isLocal })[0]
        if (mic) setMuted(!mic.micOn)
      })
      core.on('ended', function () { showError('') })
      return core
    }

    function start(opts) {
      if (!panel) build()
      panel.hidden = false
      showError('')
      var c
      try {
        c = ensureCore()
      } catch (err) {
        showError(err.message)
        syncClose('idle') // nothing is up: the guest can close the panel
        return false
      }
      if (!hold) hold = createHoldMusic(window.AudioContext || window.webkitAudioContext)
      hold.prime() // inside the user's gesture, so the audio context may start
      if (c.state !== 'idle' && c.state !== 'ended') {
        refs.title.focus()
        return true // already in a call: show it
      }
      refs.timer.textContent = '00:00'
      refs.state.textContent = STATE_COPY.connecting
      syncClose('connecting') // a call is starting: no Close until it ends or fails
      var context = sanitiseContext(opts && opts.turns)
      var request = createTokenRequest({
        send: function (u, init) { return AH.wrenAi && AH.wrenAi.postCallToken ? AH.wrenAi.postCallToken(u, init) : Promise.reject(new Error('this browser cannot start a call')) },
        page: pageName(window.location.pathname),
      })
      var joined = c.join(function () { return request(context) })
      joined.then(function () { refs.audio.setAttribute('data-connected', 'true') }, function (err) {
        showError(err && err.message ? err.message : 'the call could not be started. Please try again.')
        live = false
        setHold(false)
        refs.state.textContent = STATE_COPY.idle // a failed start is not a call that ended
        refs.state.setAttribute('data-state', 'idle')
        syncClose('idle')
      })
      refs.title.focus()
      return true
    }

    return {
      isCallRequest: isCallRequest,
      start: start,
    }
  }

  // ------------------------------------------------------------------ the exports, and the registration with the concierge

  var api = {
    isCallRequest: isCallRequest,
    sanitiseContext: sanitiseContext,
    validateTokenReply: validateTokenReply,
    callErrorFor: callErrorFor,
    levelBucket: levelBucket,
    canDismiss: canDismiss,
    holdAnnouncement: holdAnnouncement,
    createTokenRequest: createTokenRequest,
    createHoldMusic: createHoldMusic,
    STATE_COPY: STATE_COPY,
    TESTIDS: TESTIDS,
    CALL_TOKEN_PATH: CALL_TOKEN_PATH,
    CONTEXT_MAX_BYTES: CONTEXT_MAX_BYTES,
    REASSURE_EVERY_MS: REASSURE_EVERY_MS,
  }
  AH.wrenCall = api

  if (HAS_DOM && AH.concierge && typeof AH.concierge.setCall === 'function' && window.AccCall !== undefined) {
    var handler = null
    var register = function () {
      if (!handler) handler = mountCall()
      AH.concierge.setCall(handler)
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', register)
    else register()
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = AH
})()
