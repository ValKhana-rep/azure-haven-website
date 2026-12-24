/* Wren's call panel, for the CONNECTED build only (this file is copied from src/connected/assets; nothing else is generated from it).
   Classic deferred script, IIFE, shares only window.AH. It loads after the vendored call core (vendor/acc-call-core.js, which sets
   window.AccCall) and livekit-client (vendor/livekit-client.umd.js, which sets window.LivekitClient), and after concierge.js.
   It registers itself with AH.concierge.setCall(handler): that turns on the "Call front desk" chips, and handler.isCallRequest
   gives the typed-intent trigger. Without a concierge, or without the call core, it does nothing at all.
   Contract acc-receptionist/1 (docs/receptionist/contracts): the call starts from handler.start({ chat }), where chat is
   window.AccWrenHistory.snapshot() taken by concierge.js. The token request is { v: 1, chat, page } (call-token-api.md section 2),
   sent through wren-ai.js (the one connected script that makes network requests). A 201 reply { server_url, participant_token, ... }
   becomes { url, token } for the core's join(). The token is never written to the page or to any log.
   Audio is the core's; hold music and the reassurance chime are made here with Web Audio (no audio file is shipped).
   Also loadable in Node for tests (module.exports guard): require() it and read AH.wrenCall.
   Test ids (dom-contract.md sections 1 and 2): wren-call-start (chip), wren-call-panel (section), wren-call-state (the only
   aria-live="polite" region), wren-call-notice (role=status inside it), wren-call-timer, wren-call-voice, wren-call-mute,
   wren-call-hangup, wren-call-enable-audio, wren-call-hold-banner, wren-call-hold-timer, wren-call-ended (assertive),
   wren-call-audio-sink (#audio-sink). D-03 (dom-contract.md §1.5 and §2) adds wren-call-verify, wren-call-verify-input,
   wren-call-verify-submit, wren-call-verify-expires, wren-call-verify-result,
   wren-call-confirm, wren-call-confirm-summary, wren-call-confirm-yes and wren-call-confirm-no. The verify and confirm sections talk
   only to the caller channel through core.callAgent; a code or summary is written only to its own element's textContent and is
   cleared on hang-up, end and pagehide; never logged, stored or sent to Wren.
   Styles: src/connected/assets/css/call.css (connected pages only). */
(function () {
  'use strict'

  var HAS_DOM = typeof window !== 'undefined' && typeof document !== 'undefined'
  var AH = HAS_DOM ? (window.AH = window.AH || {}) : {}

  // ------------------------------------------------------------------ constants (one block; the contract names live here)
  var CONTRACT_VERSION = 'acc-receptionist/1'
  var CALL_TOKEN_PATH = '/azure-haven/api/call-token' // POST; the connected site's token endpoint (call-token-api.md section 1)
  var PAGE_PATTERN = /^\/[A-Za-z0-9\/_.-]*$/ // the schema's page pattern (call-token.request.schema.json)
  var PAGE_MAX = 200
  var BODY_SAFE_BYTES = 60000 // the worker's body cap is 65536 bytes (call-token-api.md section 1); JSON escaping can double the chat
  var TOKEN_TIMEOUT_MS = 10000
  var REASSURE_EVERY_MS = 30000 // the pre-rendered reassurance and chime while the team member is being fetched
  var HOLD_LEVEL = 0.12 // hold music master gain
  var HOLD_DUCK = 0.03 // hold music gain under the reassurance chime
  var FADE_S = 0.8
  var METER_BARS = 8
  var TESTIDS = Object.freeze({
    chip: 'wren-call-start', panel: 'wren-call-panel', state: 'wren-call-state', notice: 'wren-call-notice',
    timer: 'wren-call-timer', voice: 'wren-call-voice', mute: 'wren-call-mute', hangup: 'wren-call-hangup',
    enableAudio: 'wren-call-enable-audio', holdBanner: 'wren-call-hold-banner', holdTimer: 'wren-call-hold-timer',
    ended: 'wren-call-ended', audioSink: 'wren-call-audio-sink', close: 'wren-call-close', error: 'wren-call-error',
    verify: 'wren-call-verify', verifyInput: 'wren-call-verify-input', verifySubmit: 'wren-call-verify-submit',
    verifyExpires: 'wren-call-verify-expires', verifyResult: 'wren-call-verify-result',
    confirm: 'wren-call-confirm', confirmSummary: 'wren-call-confirm-summary',
    confirmYes: 'wren-call-confirm-yes', confirmNo: 'wren-call-confirm-no',
  })
  // The core's state names (acc-call-core.js STATES). Copy for each; the tests check that every state has a line.
  var STATE_COPY = Object.freeze({
    idle: 'Not connected.',
    connecting: 'Connecting to the AI receptionist…',
    connected: 'Connected. The AI receptionist is listening.',
    'ai-speaking': 'The AI receptionist is speaking.',
    'ai-listening': 'The AI receptionist is listening.',
    'on-hold': 'On hold.',
    reconnecting: 'The line dropped. Reconnecting…',
    ended: 'The call has ended.',
  })
  // Hold copy by the core's holdKind (dom-contract.md section 4, guest panel): 'initial' or 'staff'.
  var HOLD_COPY = Object.freeze({
    initial: 'Connecting you with a team member. Please hold.',
    staff: "You're on hold.",
  })
  // Copy by room-metadata notice (dom-contract.md section 4, guest column). A notice with no copy here is announced as nothing.
  var NOTICE_COPY = Object.freeze({
    staff_joined: 'A team member has joined.',
    staff_reconnecting: 'Reconnecting the team member...',
    no_recipients: 'No one is free right now. The receptionist will help you.',
    unanswered: 'No one could take the call. The receptionist will help you.',
    staff_left: 'The receptionist is back with you.',
    hold_limit: 'The receptionist is back with you.',
    returning_to_ai: 'Returning you to the receptionist.',
  })
  // The panel's state label for each room-metadata state that is not ai_active (dom-contract.md section 4 copy where it has one).
  var STATE_LABEL = Object.freeze({
    connecting: STATE_COPY.connecting,
    escalation_requested: HOLD_COPY.initial,
    initial_hold: HOLD_COPY.initial,
    staff_admitting: 'A team member is joining.',
    transferred: NOTICE_COPY.staff_joined,
    staff_hold: HOLD_COPY.staff,
    ai_recovery: STATE_COPY.connecting,
    returned_to_ai: NOTICE_COPY.returning_to_ai,
    ended: STATE_COPY.ended,
  })
  var REASSURE_TEXT = 'Still waiting for a team member. Thank you for holding.'
  var INTRO_TEXT = "Your call is answered by an AI receptionist, not a person. It may be able to bring in a member of the team. While you speak with the AI, Google's AI service processes your voice. We do not keep a sound recording, but we keep a written transcript for about 30 days. Please do not say card numbers, passwords or health details."
  var PANEL_TITLE = 'Call the AI receptionist'
  // Copy for each error code of call-token.error.schema.json that this endpoint can return. Never a number, a key or a host.
  var NOT_AVAILABLE = 'Calls are not available right now. You can still ask Wren, or request a reservation.'
  var BUSY = 'The call line is busy. Please try again in a few minutes.'
  var FAILED = 'The call could not be started. Please try again, or phone the front desk.'
  var MIC_REFUSED = 'Your microphone is blocked. Allow it for this site in your browser, then try again.'
  var MIC_MISSING = 'No microphone was found. Connect one, then try again, or phone the front desk.'
  var ERROR_COPY = Object.freeze({
    origin_refused: 'Calls cannot be started from this page. Reload the page and try again.',
    invalid_request: FAILED,
    unknown_field: FAILED,
    query_not_allowed: FAILED,
    body_too_large: FAILED,
    unsupported_media_type: FAILED,
    method_not_allowed: FAILED,
    admission_required: NOT_AVAILABLE,
    admission_invalid: NOT_AVAILABLE,
    admission_used: NOT_AVAILABLE,
    rate_limited: 'Too many call attempts. Please wait a minute and try again.',
    capacity: BUSY,
    budget_stop: NOT_AVAILABLE,
    budget_exhausted: NOT_AVAILABLE,
    reconciliation_pending: 'The call line is being checked. Please try again in a few minutes.',
    unavailable: 'The call service is unavailable right now. Please try again shortly.',
  })

  // D-03 (dom-contract.md sections 1.5 and 2): the caller-channel RPCs of caller_channel.py this panel uses (RPC_STATE,
  // RPC_CODE, RPC_CHOICE) and their exact-field payloads (the channel refuses any other field; payload at most 512 bytes).
  var RPC = Object.freeze({
    state: 'receptionist.state',
    submit: 'receptionist.verification.submit',
    answer: 'receptionist.confirmation.answer',
  })
  var REQUEST = Object.freeze({
    state: function () { return {} },
    submit: function (code) { return { code: code } },
    answer: function (ref, approved) { return { ref: ref, approved: approved === true } },
  })
  var D03_TICK_MS = 1000 // the state poll and the expiry countdown
  var CODE_MAX = 64 // verification.py CODE_MAX
  var REF_MAX = 140 // verification.py ID_MAX (the channel's ref bound)
  var SUMMARY_MAX = 500 // a display cap; the runtime caps its summary too
  var BOOKING_ACTIONS = Object.freeze(['book', 'reschedule', 'cancel']) // contract.py BookingAction
  var VERIFY_TITLE = 'Enter your code'
  var VERIFY_HINT = "Type, don't say: the code was sent to the guest's simulated inbox, which a staff tester reads in Desk. Type it into the box and never say it aloud on the call."
  var VERIFY_LABEL = 'Your code'
  var VERIFY_PROMPT = 'Code entry is open. Type the code into the box below.'
  // Fixed result copy (no hints: "rejected" never says why). Keys are EntryResult of verification.py.
  var VERIFY_COPY = Object.freeze({
    verified: 'Thank you. Your code was accepted.',
    rejected: 'That code was not accepted. You can type it again.',
    expired: 'That code has expired. Ask the AI receptionist for a new one.',
    invalid: 'Type the code you received, then press Submit.',
    no_challenge: 'No code is needed right now.',
    session_ended: 'Code entry has closed.',
    failed: 'That did not go through. Please try again.',
    unknown: 'That did not go through. Please submit the code again.',
  })
  var CONFIRM_TITLE = Object.freeze({
    book: 'Confirm this booking',
    reschedule: 'Confirm this change',
    cancel: 'Confirm this cancellation',
  })
  var CONFIRM_PROMPT = 'Please review the details below, then choose Confirm or Decline.'
  // Keys are ChoiceResult of booking.py.
  var CONFIRM_COPY = Object.freeze({
    confirmed: 'Confirmed. The AI receptionist will finish this for you.',
    declined: 'Declined. Nothing was booked or changed.',
    superseded: 'That proposal is no longer open. Nothing was booked or changed.',
    expired: 'That proposal has expired. Nothing was booked or changed.',
    not_verified: 'Please enter your code first.',
    rejected: 'That could not be confirmed. Nothing was booked or changed.',
    failed: 'Your answer did not go through. Please try again.',
    unknown: 'Your answer could not be checked. Please try again.',
  })
  var CONFIRM_FINAL = Object.freeze(['confirmed', 'declined', 'superseded', 'expired', 'rejected'])

  // The typed requests that start the call. Each needs a direct ask for a person, staff or the front desk.
  var CALL_INTENT = /\bcall (?:the |our )?(?:front desk|reception|receptionist|staff)\b|\b(?:speak|talk) (?:to|with) (?:a |an |the |some |someone |somebody |a real |a live )?(?:someone|somebody|person|human|real person|front desk|reception|receptionist|staff|team|member of (?:the )?(?:team|staff))\b|\b(?:connect|put) me (?:through )?(?:to )?(?:a |the )?(?:person|someone|front desk|reception|staff|team)\b/i

  // ------------------------------------------------------------------ pure helpers (unit-tested)

  /** True when a typed question asks for a person, staff or the front desk, so the call starts instead of an answer. */
  function isCallRequest(text) {
    return typeof text === 'string' && text.length <= 500 && CALL_INTENT.test(text)
  }

  /** The page path for the request: the call's start path, which must match the schema pattern (no query, no fragment). Else '/'. */
  function pagePath(pathname) {
    var p = typeof pathname === 'string' ? pathname : ''
    if (p.charAt(0) !== '/') p = '/' + p
    return PAGE_PATTERN.test(p) && p.length <= PAGE_MAX ? p : '/'
  }

  /** The token reply mapped to { url, token } for the core's join(), or throws. Checked against call-token.response.schema.json. */
  function validateTokenReply(json) {
    if (!json || typeof json !== 'object' || Array.isArray(json)) throw new Error(FAILED)
    if (json.contract !== CONTRACT_VERSION) throw new Error(FAILED)
    var url = json.server_url
    var token = json.participant_token
    if (typeof url !== 'string' || !/^wss:\/\/[A-Za-z0-9.-]+(:[0-9]{1,5})?\/?$/.test(url)) throw new Error(FAILED)
    if (typeof token !== 'string' || token.length < 16 || token.length > 8192 || /\s/.test(token)) throw new Error(FAILED)
    return { url: url, token: token }
  }

  /**
   * The message for a failed token request. code is the error code from the body ({ error } only); without a known code the
   * HTTP status decides: 429 is rate limited, 503 is unavailable. Pure.
   */
  function callErrorFor(code, status) {
    if (typeof code === 'string' && Object.prototype.hasOwnProperty.call(ERROR_COPY, code)) return ERROR_COPY[code]
    if (status === 429) return ERROR_COPY.rate_limited
    if (status === 503) return ERROR_COPY.unavailable
    return FAILED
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

  /** The core's holdKind ('initial', 'staff' or null) as the contract's data-hold value. Pure. */
  function normaliseHold(holdKind) {
    return holdKind === 'initial' || holdKind === 'staff' ? holdKind : 'none'
  }

  /** What the notice says for a hold: the hold line for its kind, or the reassurance line on a repeat, or ''. Pure. */
  function holdAnnouncement(holdKind, reassuring) {
    var kind = normaliseHold(holdKind)
    if (kind === 'none') return ''
    return reassuring ? REASSURE_TEXT : HOLD_COPY[kind]
  }

  /** The end message for end.reason (dom-contract.md section 4). Pure. */
  function endCopy(reason) {
    return reason === 'staff_hangup' ? 'The team member ended the call.' : 'Call ended.'
  }

  /** The room-metadata state names (room-metadata.md section 2, call-state.md section 1): the panel's data-call-state. */
  var METADATA_STATES = Object.freeze([
    'connecting', 'ai_active', 'escalation_requested', 'initial_hold', 'staff_admitting', 'transferred', 'staff_hold',
    'ai_recovery', 'returned_to_ai', 'ended',
  ])

  /** The room-metadata notice names (room-metadata.schema.json): a notice outside this list is treated as no notice. */
  var METADATA_NOTICES = Object.freeze([
    'no_recipients', 'unanswered', 'staff_joined', 'staff_reconnecting', 'staff_left', 'returning_to_ai', 'hold_soft_warning',
    'hold_limit', 'guest_hangup', 'staff_hangup', 'guest_lost', 'max_duration', 'no_show', 'ai_unavailable', 'recovery_failed',
    'floor_unverifiable',
  ])
  var AGENT_PHASES = Object.freeze(['starting', 'live', 'held', 'off'])

  /**
   * The fields the panel reads from one room-metadata document (room-metadata.md): state, floor, end reason, the hold's and the
   * call's elapsed time, the notice key and agent_phase. Anything missing or of the wrong type gives the safe default
   * ('connecting' before any metadata; agent_phase 'starting', which is not live). Pure.
   */
  function fieldsOf(doc) {
    var out = { state: 'connecting', floor: 'none', endReason: '', holdElapsedMs: 0, callElapsedMs: 0, notice: null, agentPhase: 'starting' }
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return out
    if (METADATA_STATES.indexOf(doc.state) > -1) out.state = doc.state
    if (doc.floor === 'ai' || doc.floor === 'staff') out.floor = doc.floor
    if (doc.end && typeof doc.end.reason === 'string') out.endReason = doc.end.reason.slice(0, 40)
    if (METADATA_NOTICES.indexOf(doc.notice) > -1) out.notice = doc.notice
    if (AGENT_PHASES.indexOf(doc.agent_phase) > -1) out.agentPhase = doc.agent_phase
    var clock = doc.clock
    if (clock && Number.isInteger(clock.hold_elapsed_ms) && clock.hold_elapsed_ms >= 0) out.holdElapsedMs = clock.hold_elapsed_ms
    if (clock && Number.isInteger(clock.call_elapsed_ms) && clock.call_elapsed_ms >= 0) out.callElapsedMs = clock.call_elapsed_ms
    return out
  }

  /**
   * The state label for a room-metadata state. ai_active says whether the AI is speaking, and only a live agent_phase counts
   * (aiSpeaking is the core's lk.agent.state, which can be stale once the model session is off). Other states take STATE_LABEL. Pure.
   */
  function stateLabel(state, agentPhase, aiSpeaking) {
    if (state === 'ai_active') {
      return agentPhase === 'live' && aiSpeaking === true ? STATE_COPY['ai-speaking'] : STATE_COPY['ai-listening']
    }
    return Object.prototype.hasOwnProperty.call(STATE_LABEL, state) ? STATE_LABEL[state] : STATE_COPY.connecting
  }

  /** The notice copy for a room-metadata notice key, or '' when the key has none (or is null). Pure. */
  function noticeCopy(key) {
    return typeof key === 'string' && Object.prototype.hasOwnProperty.call(NOTICE_COPY, key) ? NOTICE_COPY[key] : ''
  }

  /** fieldsOf for the raw document string (room.metadata). Pure. */
  function roomFields(raw) {
    if (typeof raw !== 'string' || !raw) return fieldsOf(null)
    var doc
    try { doc = JSON.parse(raw) } catch (e) { return fieldsOf(null) }
    return fieldsOf(doc)
  }

  /** mm:ss from milliseconds (floored; minutes may exceed 59). Pure. */
  function formatMmSs(ms) {
    var total = Math.max(0, Math.floor((Number(ms) || 0) / 1000))
    var m = Math.floor(total / 60)
    var s = total % 60
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s
  }

  /** A plain object (not null, not an array). Pure. */
  function isPlainObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) }

  /**
   * What a receptionist.state reply says is awaiting the caller, or null when the reply is not { result: 'ok', ... }.
   * verification: { expiresAt } (expiresAt '' when missing or over 64 characters) or null.
   * confirmation: { ref, action, summary } only when ref is a string of 1 to REF_MAX, action is one of BOOKING_ACTIONS and summary
   * is a non-blank string (cut to SUMMARY_MAX code points); else null. Pure.
   */
  function readPending(reply) {
    if (!isPlainObject(reply) || reply.result !== 'ok') return null
    var out = { verification: null, confirmation: null }
    if (isPlainObject(reply.verification)) {
      var expires = reply.verification.expires_at
      out.verification = { expiresAt: typeof expires === 'string' && expires.length <= 64 ? expires : '' }
    }
    var c = reply.confirmation
    if (isPlainObject(c) && typeof c.ref === 'string' && c.ref.length >= 1 && c.ref.length <= REF_MAX &&
      BOOKING_ACTIONS.indexOf(c.action) > -1 && typeof c.summary === 'string' && c.summary.trim() !== '') {
      out.confirmation = { ref: c.ref, action: c.action, summary: Array.from(c.summary).slice(0, SUMMARY_MAX).join('') }
    }
    return out
  }

  /** Whole seconds (ceil, at least 0) until an ISO time, or null when it does not parse. now: epoch ms. Pure. */
  function secondsLeft(expiresAt, now) {
    if (typeof expiresAt !== 'string' || expiresAt === '') return null
    var t = Date.parse(expiresAt)
    if (isNaN(t)) return null
    return Math.max(0, Math.ceil((t - now) / 1000))
  }

  /** The trimmed code to submit, or null when it is empty or longer than CODE_MAX. Pure. */
  function codeEntry(value) {
    if (typeof value !== 'string') return null
    var s = value.trim()
    return s.length >= 1 && s.length <= CODE_MAX ? s : null
  }

  /** Fixed copy for a submit result; anything unknown gives VERIFY_COPY.failed. Pure. */
  function verifyCopy(result) {
    return typeof result === 'string' && Object.prototype.hasOwnProperty.call(VERIFY_COPY, result) ? VERIFY_COPY[result] : VERIFY_COPY.failed
  }

  /** Fixed copy for an answer result; anything unknown gives CONFIRM_COPY.failed. Pure. */
  function confirmCopy(result) {
    return typeof result === 'string' && Object.prototype.hasOwnProperty.call(CONFIRM_COPY, result) ? CONFIRM_COPY[result] : CONFIRM_COPY.failed
  }

  /** The countdown line: 'Code expires in mm:ss' while seconds > 0, 'This code has expired.' at 0, '' when null. Pure. */
  function expiryText(seconds) {
    if (typeof seconds !== 'number' || !isFinite(seconds)) return ''
    if (seconds <= 0) return 'This code has expired.'
    return 'Code expires in ' + formatMmSs(seconds * 1000)
  }

  /** UTF-8 byte length of a string, counted without encoding it. JSON.stringify output is well-formed, so no lone surrogates. Pure. */
  function utf8Bytes(s) {
    var n = 0
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i)
      if (c < 0x80) n += 1
      else if (c < 0x800) n += 2
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length && (s.charCodeAt(i + 1) & 0xfc00) === 0xdc00) { n += 4; i += 1 }
      else n += 3
    }
    return n
  }

  /**
   * The token request body as serialised JSON, at most BODY_SAFE_BYTES (UTF-8) when the chat allows it. While it is over, the
   * oldest turn is dropped and dropped_turns is incremented, the same order the website accessor uses (chat-context.md section 2).
   * The chat passed in is not changed. A chat with no turns array is sent as given.
   */
  function tokenRequestBody(chat, page, admission) {
    function serialise(c) {
      var b = { v: 1, chat: c, page: page }
      if (typeof admission === 'string') b.admission = admission
      return JSON.stringify(b)
    }
    var json = serialise(chat)
    if (!chat || !Array.isArray(chat.turns) || utf8Bytes(json) <= BODY_SAFE_BYTES) return json
    var turns = chat.turns.slice()
    var dropped = Number(chat.dropped_turns) || 0
    while (turns.length && utf8Bytes(json) > BODY_SAFE_BYTES) {
      turns.shift()
      dropped += 1
      json = serialise(Object.assign({}, chat, { turns: turns, dropped_turns: dropped }))
    }
    return json
  }

  /**
   * A request function for the token endpoint: fn(chat) resolves { url, token }. The body is exactly { v: 1, chat, page } (an
   * admission is added only when opts.admission is a string), serialised and kept under BODY_SAFE_BYTES by tokenRequestBody.
   * opts: send (a fetch-like function, for tests), page, AbortCtor and timeoutMs (for tests). Credentials are omitted. Only a 201
   * is a success. Never logs or stores the reply.
   */
  function createTokenRequest(opts) {
    opts = opts || {}
    var send = opts.send
    var Abort = opts.AbortCtor || (typeof AbortController !== 'undefined' ? AbortController : null)
    var limit = opts.timeoutMs || TOKEN_TIMEOUT_MS
    return function (chat) {
      return new Promise(function (resolve, reject) {
        if (typeof send !== 'function') { reject(new Error('this browser cannot start a call')); return }
        var body = tokenRequestBody(chat, pagePath(opts.page), opts.admission)
        var controller = Abort ? new Abort() : null
        var finished = false
        var timer = setTimeout(function () {
          if (finished) return
          finished = true
          if (controller) controller.abort()
          reject(new Error(FAILED))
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
            body: body,
            signal: controller ? controller.signal : undefined,
          }))
        } catch (e) { end(reject, new Error(FAILED)); return }
        pending.then(function (res) {
          if (!res) throw new Error(FAILED)
          if (res.status === 201) return res.json().then(validateTokenReply)
          // Any other status: the body is { error: code } (call-token.error.schema.json), or nothing usable.
          return Promise.resolve().then(function () { return res.json() }).catch(function () { return null }).then(function (err) {
            throw new Error(callErrorFor(err && err.error, res.status))
          })
        }).then(function (mapped) {
          end(resolve, mapped)
        }).catch(function (e) {
          end(reject, e instanceof Error ? e : new Error(FAILED))
        })
      })
    }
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

  function nowMs() {
    return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()
  }

  function mountCall() {
    var core = null
    var panel = null
    var refs = {}
    var hold = null
    var holding = 'none' // the hold kind the panel shows: 'none', 'initial' or 'staff'
    var reassureTimer = null
    var holdTickTimer = null
    var holdBase = 0 // the hold's elapsed time from the metadata clock, and when it was read (clock.hold_elapsed_ms, room-metadata.md)
    var holdAt = 0
    var noticeSeq = 0
    var fields = fieldsOf(null) // the metadata fields; replaced on every accepted metadata document (the core's 'metadata' event)
    var live = false // a call is up (not ended, not idle): beforeunload warns
    var currentState = 'idle' // the core's last state (or 'connecting' when a start is under way): decides whether Close shows
    var audioUnlocked = false
    var coreState = 'idle' // the core's last state name (its connection and AI-speaking view); the label reads metadata first
    var callBase = 0 // the call's elapsed time from the last accepted metadata (clock.call_elapsed_ms), and when it was read
    var callAt = 0
    var callTick = null // the 1 s interval that drives the call timer between metadata documents
    var callFrozen = false // set at ended: the timer keeps its last value
    var d03Timer = null // the D-03 tick (state poll and expiry countdown), running only while a call is live
    var d03Busy = false // a state poll is in flight
    var startSeq = 0 // bumped by every join start(): a failure of an older join is not the newer call's failure
    var d03Seq = 0 // bumped by clearSensitive(); a D-03 reply from an older value is dropped
    var pendingRef = null // the ref of the shown proposal (never the server's confirmation token; the runtime never sends it)
    var verifyExpiresAt = '' // the ISO expiry of the shown code entry

    function build() {
      panel = el('section', {
        class: 'wren-call', id: 'wren-call-panel', 'aria-labelledby': 'wren-call-title', 'data-testid': TESTIDS.panel,
        'data-call-state': 'connecting', 'data-floor': 'none', 'data-hold': 'none', 'data-epoch': '0', hidden: '',
      })
      refs.title = el('h2', { class: 'wren-call__title', id: 'wren-call-title', tabindex: '-1', 'aria-describedby': 'wren-call-intro' }, PANEL_TITLE)
      panel.appendChild(refs.title)
      // Shown while a call is connecting or up (render): the core says 'connecting' before it asks for the token or the microphone.
      refs.intro = el('p', { class: 'wren-call__intro', id: 'wren-call-intro', hidden: '' }, INTRO_TEXT)
      panel.appendChild(refs.intro)
      // The one polite live region: the state label. The notice (role=status) sits inside it, as dom-contract.md section 1 says.
      refs.state = el('div', { class: 'wren-call__state', 'aria-live': 'polite', 'data-testid': TESTIDS.state })
      refs.label = el('span', { class: 'wren-call__label' }, STATE_COPY.idle)
      refs.notice = el('span', { class: 'wren-call__notice', role: 'status', 'data-testid': TESTIDS.notice })
      refs.state.appendChild(refs.label)
      refs.state.appendChild(refs.notice)
      panel.appendChild(refs.state)
      refs.timer = el('p', { class: 'wren-call__timer', role: 'timer', 'aria-label': 'Call time', 'aria-hidden': 'false', 'data-testid': TESTIDS.timer }, '00:00')
      panel.appendChild(refs.timer)
      refs.voice = el('div', { class: 'wren-call__voice', 'aria-hidden': 'true', 'data-testid': TESTIDS.voice, 'data-active': 'false', 'data-level': '0' })
      for (var i = 0; i < METER_BARS; i++) refs.voice.appendChild(el('span', { class: 'wren-call__bar' }))
      refs.voice.appendChild(el('span', { class: 'wren-call__dot' }))
      panel.appendChild(refs.voice)
      refs.banner = el('section', { class: 'wren-call__hold-banner', 'aria-label': 'On hold', 'data-testid': TESTIDS.holdBanner, hidden: '' })
      refs.banner.appendChild(el('p', { class: 'wren-call__hold-text' }, 'On hold. Time on hold: '))
      refs.holdTimer = el('span', { class: 'wren-call__hold-timer', role: 'timer', 'aria-label': 'Time on hold', 'data-testid': TESTIDS.holdTimer }, '00:00')
      refs.banner.firstChild.appendChild(refs.holdTimer)
      panel.appendChild(refs.banner)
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
      // D-03: the verify section (a code entry) and the confirm section (a booking proposal). Both start hidden.
      refs.verify = el('section', { class: 'wren-call__verify', 'aria-labelledby': 'wren-call-verify-title', 'data-testid': TESTIDS.verify, hidden: '' })
      refs.verify.appendChild(el('h3', { class: 'wren-call__d03-title', id: 'wren-call-verify-title' }, VERIFY_TITLE))
      refs.verify.appendChild(el('p', { class: 'wren-call__d03-hint', id: 'wren-call-verify-hint' }, VERIFY_HINT))
      refs.verifyForm = el('form', { class: 'wren-call__verify-form', novalidate: '' })
      refs.verifyForm.appendChild(el('label', { for: 'wren-call-verify-input' }, VERIFY_LABEL))
      refs.verifyInput = el('input', {
        id: 'wren-call-verify-input', class: 'wren-call__verify-input', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code',
        maxlength: String(CODE_MAX), spellcheck: 'false', autocapitalize: 'off', 'aria-describedby': 'wren-call-verify-hint',
        'data-sensitive': '', 'data-testid': TESTIDS.verifyInput,
      })
      refs.verifyForm.appendChild(refs.verifyInput)
      refs.verifySubmit = el('button', { type: 'submit', class: 'wren-call__verify-submit', 'data-testid': TESTIDS.verifySubmit }, 'Submit')
      refs.verifyForm.appendChild(refs.verifySubmit)
      refs.verify.appendChild(refs.verifyForm)
      refs.verifyExpires = el('p', { class: 'wren-call__verify-expires', role: 'timer', 'aria-label': 'Time left to enter the code', 'data-testid': TESTIDS.verifyExpires })
      refs.verify.appendChild(refs.verifyExpires)
      refs.verifyResult = el('p', { class: 'wren-call__verify-result', 'data-testid': TESTIDS.verifyResult })
      refs.verify.appendChild(refs.verifyResult)
      panel.appendChild(refs.verify)
      refs.confirm = el('section', { class: 'wren-call__confirm', 'aria-labelledby': 'wren-call-confirm-title', 'data-testid': TESTIDS.confirm, hidden: '' })
      refs.confirmTitle = el('h3', { class: 'wren-call__d03-title', id: 'wren-call-confirm-title' })
      refs.confirm.appendChild(refs.confirmTitle)
      refs.confirmSummary = el('p', { class: 'wren-call__confirm-summary', 'data-testid': TESTIDS.confirmSummary })
      refs.confirm.appendChild(refs.confirmSummary)
      var confirmActions = el('div', { class: 'wren-call__confirm-actions' })
      refs.confirmYes = el('button', { type: 'button', class: 'wren-call__confirm-yes', 'data-testid': TESTIDS.confirmYes }, 'Confirm')
      refs.confirmNo = el('button', { type: 'button', class: 'wren-call__confirm-no', 'data-testid': TESTIDS.confirmNo }, 'Decline')
      confirmActions.appendChild(refs.confirmYes)
      confirmActions.appendChild(refs.confirmNo)
      refs.confirm.appendChild(confirmActions)
      panel.appendChild(refs.confirm)
      // Assertive regions stay in the page (empty when there is nothing to say), so a change is announced.
      refs.ended = el('p', { class: 'wren-call__ended', 'aria-live': 'assertive', 'data-testid': TESTIDS.ended })
      panel.appendChild(refs.ended)
      refs.error = el('p', { class: 'wren-call__error', 'aria-live': 'assertive', 'data-testid': TESTIDS.error })
      panel.appendChild(refs.error)
      refs.audio = el('div', { class: 'wren-call__audio', id: 'audio-sink', 'data-testid': TESTIDS.audioSink, hidden: '' })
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
      // Hang up is immediate (dom-contract.md section 2).
      refs.hangup.addEventListener('click', function () {
        if (!core || !core.room) return
        Promise.resolve(core.hangUp()).catch(function () {})
      })
      // D-03: hang-up also clears the code, the typed input and the proposal, at once (even when no room is up).
      refs.hangup.addEventListener('click', function () { stopD03(); clearSensitive() })
      // Close leaves the panel only when no call is up. Mid-call the only way out is Hang up (the button is hidden then too).
      refs.close.addEventListener('click', function () {
        if (!canDismiss(currentState)) return
        dismiss()
      })

      window.addEventListener('beforeunload', function (ev) {
        if (!live) return
        ev.preventDefault()
        ev.returnValue = ''
        return ''
      })
      window.addEventListener('pagehide', function () { stopD03(); clearSensitive() })
      refs.verifyForm.addEventListener('submit', function (ev) { submitCode(ev) })
      refs.confirmYes.addEventListener('click', function () { answer(true) })
      refs.confirmNo.addEventListener('click', function () { answer(false) })
    }

    /** Hides and empties the code entry: the code, the typed input, the countdown and the result. Pure DOM, no request. */
    function clearVerify() {
      refs.verify.hidden = true
      refs.verifyInput.value = ''
      refs.verifyResult.textContent = ''
      refs.verifyExpires.textContent = ''
      verifyExpiresAt = ''
      refs.verifySubmit.disabled = false
    }

    /** Hides and empties the proposal: its title, its summary, the ref and both answer buttons. */
    function clearConfirm() {
      refs.confirm.hidden = true
      refs.confirmTitle.textContent = ''
      refs.confirmSummary.textContent = ''
      pendingRef = null
      refs.confirmYes.disabled = false
      refs.confirmNo.disabled = false
    }

    /** Every D-03 value goes: a new sequence number drops any reply still in flight. Safe before the panel is built. */
    function clearSensitive() {
      d03Seq += 1
      d03Busy = false
      if (!panel) return
      clearVerify()
      clearConfirm()
    }

    /** Starts the D-03 tick (the state poll and the countdown) for a live call, and runs it once at once. */
    function startD03() {
      if (d03Timer !== null) return
      d03Timer = setInterval(d03Tick, D03_TICK_MS)
      d03Tick()
    }

    function stopD03() {
      if (d03Timer !== null) clearInterval(d03Timer)
      d03Timer = null
    }

    function d03Tick() {
      showExpiry()
      pollPending()
    }

    /** The countdown line for the shown code entry (display only: the backend decides expired). */
    function showExpiry() {
      if (refs.verify.hidden) return
      refs.verifyExpires.textContent = expiryText(secondsLeft(verifyExpiresAt, Date.now()))
    }

    /** One receptionist.state poll, unless one is already in flight. A reply that is not ok, or a throw, changes nothing. */
    function pollPending() {
      if (d03Busy || !live || !core || typeof core.callAgent !== 'function') return
      d03Busy = true
      var seq = d03Seq
      Promise.resolve().then(function () {
        return core.callAgent(RPC.state, REQUEST.state())
      }).then(function (reply) {
        if (seq === d03Seq && live) {
          var p = readPending(reply)
          if (p) applyPending(p)
        }
      }, function () {
        // no change and no message: a poll with no agent in the room (staff hold) is not an error for the guest
      }).then(function () {
        if (seq === d03Seq) d03Busy = false
      })
    }

    /** Shows or hides the two D-03 sections from one state reply. The announcements are the fixed copy only. */
    function applyPending(p) {
      if (p.verification) {
        if (refs.verify.hidden) {
          refs.verifyInput.value = ''
          refs.verifyResult.textContent = ''
          refs.verifySubmit.disabled = false
          announceNotice(VERIFY_PROMPT)
        }
        verifyExpiresAt = p.verification.expiresAt
        refs.verify.hidden = false
        showExpiry()
      } else {
        clearVerify()
      }
      if (p.confirmation) {
        if (p.confirmation.ref !== pendingRef) {
          pendingRef = p.confirmation.ref
          refs.confirmTitle.textContent = CONFIRM_TITLE[p.confirmation.action]
          refs.confirmSummary.textContent = p.confirmation.summary
          refs.confirmYes.disabled = false
          refs.confirmNo.disabled = false
          announceNotice(CONFIRM_PROMPT)
        }
        refs.confirm.hidden = false
      } else {
        clearConfirm()
      }
    }

    /** Submit: the typed input is read and emptied before any await; the backend decides verified, rejected or expired. */
    function submitCode(ev) {
      if (ev && typeof ev.preventDefault === 'function') ev.preventDefault()
      var code = codeEntry(refs.verifyInput.value)
      refs.verifyInput.value = ''
      if (code === null) {
        refs.verifyResult.textContent = VERIFY_COPY.invalid
        return
      }
      if (!core || typeof core.callAgent !== 'function' || !live) return
      var seq = d03Seq
      refs.verifySubmit.disabled = true
      Promise.resolve().then(function () {
        return core.callAgent(RPC.submit, REQUEST.submit(code))
      }).then(function (reply) {
        if (seq !== d03Seq || !live) return
        var copy = verifyCopy(reply && reply.result)
        refs.verifyResult.textContent = copy
        announceNotice(copy)
      }, function () {
        if (seq !== d03Seq) return
        refs.verifyResult.textContent = VERIFY_COPY.failed
        announceNotice(VERIFY_COPY.failed)
      }).then(function () {
        if (seq !== d03Seq) return
        refs.verifySubmit.disabled = false
        pollPending()
      })
    }

    /** Confirm or Decline: an answer is sent only for the shown ref; a final result closes the proposal at once. */
    function answer(approved) {
      if (pendingRef === null || !core || typeof core.callAgent !== 'function' || !live) return
      var seq = d03Seq
      var ref = pendingRef
      refs.confirmYes.disabled = true
      refs.confirmNo.disabled = true
      Promise.resolve().then(function () {
        return core.callAgent(RPC.answer, REQUEST.answer(ref, approved))
      }).then(function (reply) {
        if (seq !== d03Seq || !live) return
        var result = reply && reply.result
        announceNotice(confirmCopy(result))
        if (CONFIRM_FINAL.indexOf(result) > -1) {
          clearConfirm()
        } else {
          refs.confirmYes.disabled = false
          refs.confirmNo.disabled = false
        }
        pollPending()
      }, function () {
        if (seq !== d03Seq) return
        announceNotice(CONFIRM_COPY.failed)
        refs.confirmYes.disabled = false
        refs.confirmNo.disabled = false
      })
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

    /** Sets the notice text. Cleared first and set on a later tick, so a repeat of the same line is announced again. */
    function announceNotice(text) {
      var seq = ++noticeSeq
      refs.notice.textContent = ''
      if (!text) return
      setTimeout(function () { if (seq === noticeSeq) refs.notice.textContent = text }, 100)
    }

    function setMuted(muted) {
      refs.mute.setAttribute('aria-pressed', muted ? 'true' : 'false')
    }

    function setVoice(level, active) {
      refs.voice.setAttribute('data-level', String(level))
      refs.voice.setAttribute('data-active', active ? 'true' : 'false')
    }

    function showError(text) {
      refs.error.textContent = text || ''
    }

    /** Re-reads the hold's elapsed time from the metadata clock (on hold start and on every accepted metadata while holding). */
    function rebaseHold() {
      holdBase = fields.holdElapsedMs
      holdAt = nowMs()
      refs.holdTimer.textContent = formatMmSs(holdBase)
    }

    function startHoldTimers() {
      rebaseHold()
      holdTickTimer = setInterval(function () {
        refs.holdTimer.textContent = formatMmSs(holdBase + nowMs() - holdAt)
      }, 1000)
      reassureTimer = setInterval(function () {
        if (!fields.notice) announceNotice(holdAnnouncement(holding, true)) // a metadata notice has its own copy
        if (hold) hold.chime()
      }, REASSURE_EVERY_MS)
    }

    /** Re-reads the call's elapsed time from the metadata clock (on every accepted metadata document). */
    function rebaseCall() {
      callBase = fields.callElapsedMs
      callAt = nowMs()
      refs.timer.textContent = formatMmSs(callBase)
    }

    /** Drives the call timer from the last metadata clock, once a second. Started by the first metadata, never by the core tick. */
    function startCallClock() {
      if (callTick !== null || callFrozen) return
      callTick = setInterval(function () {
        if (!callFrozen) refs.timer.textContent = formatMmSs(callBase + nowMs() - callAt)
      }, 1000)
    }

    /** Freezes the call timer at its last shown value (the call has ended). */
    function freezeCall() {
      if (callTick !== null) clearInterval(callTick)
      callTick = null
      callFrozen = true
    }

    /** A new call: the timer back to 00:00 and running again from the next metadata. */
    function resetCall() {
      freezeCall()
      callFrozen = false
      callBase = 0
      callAt = nowMs()
      refs.timer.textContent = '00:00'
    }

    function stopHoldTimers() {
      if (holdTickTimer) clearInterval(holdTickTimer)
      if (reassureTimer) clearInterval(reassureTimer)
      holdTickTimer = null
      reassureTimer = null
    }

    /**
     * Applies the hold kind from the core. The hold line is announced only when the kind changes, and only when the metadata
     * carries no notice (a notice has its own copy, set by applyMetadata, and is never overwritten by a hold line).
     */
    function applyHold(kind) {
      panel.setAttribute('data-hold', kind)
      if (kind === holding) return
      var was = holding
      holding = kind
      if (kind === 'none') {
        stopHoldTimers()
        refs.banner.hidden = true
        if (!fields.notice) announceNotice('')
        if (hold) hold.stop()
        return
      }
      refs.banner.hidden = false
      if (was === 'none') {
        startHoldTimers()
        if (hold) hold.start()
      }
      if (!fields.notice) announceNotice(holdAnnouncement(kind, false))
    }

    /** Puts the metadata state and floor on the panel root. */
    function applyFields() {
      panel.setAttribute('data-call-state', fields.state)
      panel.setAttribute('data-floor', fields.floor)
    }

    /** The state label: the core's connection states first (not started, ended, reconnecting), else the metadata state. */
    function refreshLabel() {
      var text
      if (coreState === 'idle') text = STATE_COPY.idle
      else if (coreState === 'ended' || fields.state === 'ended') text = STATE_COPY.ended
      else if (coreState === 'reconnecting') text = STATE_COPY.reconnecting
      else text = stateLabel(fields.state, fields.agentPhase, coreState === 'ai-speaking')
      refs.label.textContent = text
    }

    /**
     * One accepted metadata document (the core emits it on every higher epoch, and once more with the last one at the end).
     * The state, floor, timer and notice all come from this document; the notice is announced when its key changes.
     */
    function applyMetadata(doc) {
      var previousNotice = fields.notice
      fields = fieldsOf(doc)
      applyFields()
      panel.setAttribute('data-epoch', String(doc.epoch))
      if (fields.notice !== previousNotice) announceNotice(fields.notice ? noticeCopy(fields.notice) : holdAnnouncement(holding, false))
      if (holding !== 'none') rebaseHold()
      rebaseCall()
      if (fields.state === 'ended') freezeCall()
      else startCallClock()
      refreshLabel()
    }

    function render(snap) {
      var state = snap.state
      live = state !== 'idle' && state !== 'ended'
      refs.intro.hidden = !live
      if (live) startD03()
      else { stopD03(); clearSensitive() }
      coreState = state
      panel.setAttribute('data-epoch', String(snap.epoch || 0))
      syncClose(state)
      applyFields()
      refreshLabel()
      if (state === 'ended') {
        freezeCall()
        applyHold('none')
        setMuted(false)
        setVoice(0, false)
        refs.ended.textContent = endCopy(fields.endReason)
      } else {
        applyHold(normaliseHold(snap.holdKind))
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
      core.on('metadata', function (doc) { applyMetadata(doc) })
      core.on('state', function (snap) { render(snap) })
      core.on('hold', function (h) {
        panel.setAttribute('data-epoch', String(h.epoch || 0))
        applyHold(normaliseHold(h.holdKind))
      })
      // The call timer is not the core's tick: it runs on the metadata clock (applyMetadata, startCallClock).
      core.on('level', function (lv) {
        if (lv.key !== 'remote') return // the bars show the AI's voice, not the guest's microphone
        var bucket = levelBucket(lv.volume)
        var speaking = fields.agentPhase === 'live' && bucket > 0 // the AI's voice animates only while its session is live
        setVoice(speaking ? bucket : 0, speaking)
      })
      core.on('audio', function (a) { refs.enable.hidden = a.canPlayback === true || audioUnlocked })
      core.on('participants', function (list) {
        var mic = list.filter(function (p) { return p.isLocal })[0]
        if (mic) setMuted(!mic.micOn)
      })
      core.on('ended', function () { showError(''); stopD03(); clearSensitive() })
      return core
    }

    /**
     * The one line for a call that did not start. Raw text (SDK, browser, parser, developer) never reaches the guest: the
     * microphone is decided by the error's name only, and a message is shown only when it is one of our own copies. The core's
     * "needs https" text is for developers: a guest reads NOT_AVAILABLE.
     */
    function failureText(err) {
      var isObject = err !== null && typeof err === 'object'
      var name = isObject && typeof err.name === 'string' ? err.name : ''
      var message = isObject && typeof err.message === 'string' ? err.message : ''
      var api = window.AccCall
      var insecure = api && typeof api.secureContextError === 'function' ? api.secureContextError({ isSecureContext: false }) : null
      if (insecure && message === insecure) return NOT_AVAILABLE
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') return MIC_REFUSED
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return MIC_MISSING
      var ours = Object.keys(ERROR_COPY).some(function (k) { return ERROR_COPY[k] === message })
      return ours ? message : FAILED
    }

    function start(opts) {
      if (!panel) build()
      panel.hidden = false
      showError('')
      var c
      try {
        c = ensureCore()
      } catch (err) {
        showError(failureText(err))
        syncClose('idle') // nothing is up: the guest can close the panel
        return false
      }
      if (!hold) hold = createHoldMusic(window.AudioContext || window.webkitAudioContext)
      hold.prime() // inside the user's gesture, so the audio context may start
      if (c.state !== 'idle' && c.state !== 'ended') {
        refs.title.focus()
        return true // already in a call: show it
      }
      resetCall()
      refs.ended.textContent = ''
      clearSensitive()
      coreState = 'connecting'
      fields = fieldsOf(null) // a new call: no fields from the last one until its metadata arrives
      announceNotice('') // and the last call's notice (a staff line) does not stay on screen
      applyFields()
      refreshLabel()
      syncClose('connecting') // a call is starting: no Close until it ends or fails
      var request = createTokenRequest({
        send: function (u, init) { return AH.wrenAi && AH.wrenAi.postCallToken ? AH.wrenAi.postCallToken(u, init) : Promise.reject(new Error('this browser cannot start a call')) },
        page: window.location.pathname,
      })
      var chat = opts && opts.chat
      var seq = ++startSeq
      var joined = c.join(function () { return request(chat) })
      joined.catch(function (err) {
        if (seq !== startSeq) return // a newer call has started: this older join's refusal must not touch it
        showError(failureText(err))
        refs.ended.textContent = '' // the core announced 'ended' for this failed join: a failed start is not a call that ended
        announceNotice('') // a notice this join received before it failed is not for the guest to keep
        live = false
        refs.intro.hidden = true
        stopD03()
        clearSensitive()
        applyHold('none')
        resetCall() // a failed start is not a call that ended: the timer goes back to 00:00, not frozen
        coreState = 'idle' // a failed start is not a call that ended
        refreshLabel()
        applyFields()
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
    CONTRACT_VERSION: CONTRACT_VERSION,
    isCallRequest: isCallRequest,
    pagePath: pagePath,
    validateTokenReply: validateTokenReply,
    callErrorFor: callErrorFor,
    levelBucket: levelBucket,
    canDismiss: canDismiss,
    normaliseHold: normaliseHold,
    holdAnnouncement: holdAnnouncement,
    endCopy: endCopy,
    roomFields: roomFields,
    stateLabel: stateLabel,
    noticeCopy: noticeCopy,
    formatMmSs: formatMmSs,
    createTokenRequest: createTokenRequest,
    tokenRequestBody: tokenRequestBody,
    utf8Bytes: utf8Bytes,
    BODY_SAFE_BYTES: BODY_SAFE_BYTES,
    createHoldMusic: createHoldMusic,
    STATE_COPY: STATE_COPY,
    HOLD_COPY: HOLD_COPY,
    NOTICE_COPY: NOTICE_COPY,
    STATE_LABEL: STATE_LABEL,
    ERROR_COPY: ERROR_COPY,
    TESTIDS: TESTIDS,
    CALL_TOKEN_PATH: CALL_TOKEN_PATH,
    REASSURE_EVERY_MS: REASSURE_EVERY_MS,
    RPC: RPC,
    REQUEST: REQUEST,
    D03_TICK_MS: D03_TICK_MS,
    CODE_MAX: CODE_MAX,
    VERIFY_COPY: VERIFY_COPY,
    CONFIRM_COPY: CONFIRM_COPY,
    CONFIRM_TITLE: CONFIRM_TITLE,
    CONFIRM_FINAL: CONFIRM_FINAL,
    VERIFY_HINT: VERIFY_HINT,
    readPending: readPending,
    secondsLeft: secondsLeft,
    codeEntry: codeEntry,
    verifyCopy: verifyCopy,
    confirmCopy: confirmCopy,
    expiryText: expiryText,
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
