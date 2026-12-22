(function () {
  'use strict'
  var AH = (window.AH = window.AH || {})
  var root = document.getElementById('my-stays')
  if (!root) return
  var hub = root.getAttribute('data-delivery') === 'hub' // the connected build: chooses texts only

  var $ = function (sel) { return root.querySelector(sel) }
  var role = function (r) { return $('[data-role="' + r + '"]') }
  var data = AH.data ? AH.data() : null
  var B = AH.booking
  var KIND = { stay: 'Stay', package: 'Package', treatment: 'Treatment', table: 'Table', experience: 'Experience' }
  var lastFocus = null

  function show(el, on) { if (el) el.hidden = !on }
  function say(msg) { var s = role('status'); if (s) s.textContent = msg }
  function el(tag, cls, text) {
    var e = document.createElement(tag)
    if (cls) e.className = cls
    if (text != null) e.textContent = text
    return e
  }

  function parseISO(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN
  }
  /** "Sunday 20 December 2026": the same long date the reservation flow shows (booking-core longDate). */
  function fmtDate(iso) {
    if (B && B.longDate) return B.longDate(iso)
    var t = parseISO(iso)
    if (isNaN(t)) return ''
    return new Date(t).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  }
  function money(n) { return 'US$' + Math.round(n).toLocaleString('en-US') }
  // Saved records are data this page did not write itself (another tab, an older version, a curious guest with
  // devtools): every value is checked for its type and only ever reaches the page through textContent.
  function str(v) { return typeof v === 'string' ? v : '' }
  function iso(v) { return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '' }
  function own(map, key) { return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : '' }
  function startOf(r) { return iso(r.arrive) || iso(r.date) }
  function clock(hm) {
    var m = /^(\d{2}):(\d{2})$/.exec(str(hm))
    if (!m || +m[1] > 23 || +m[2] > 59) return ''
    var h = +m[1]
    // a no-break space keeps "7:00 pm" on one line
    return (h % 12 || 12) + ':' + m[2] + '\u00a0' + (h < 12 ? 'am' : 'pm')
  }
  function todayISO() {
    try { if (B && B.today) return B.today() } catch (e) {}
    return new Date().toISOString().slice(0, 10)
  }
  function itemName(r) {
    var item = null
    try { item = B && data ? B.getItem(data, r.itemId) : null } catch (e) {}
    return (item && item.name) || str(r.itemName) || 'Reservation request'
  }
  function isWithdrawn(r) { return r.status === 'withdrawn' || r.status === 'cancelled' } // 'cancelled' from older saves

  function when(r) {
    if (iso(r.arrive) && iso(r.depart)) {
      var n = ''
      try { n = B.nights(r.arrive, r.depart) } catch (e) {}
      return fmtDate(r.arrive) + ' to ' + fmtDate(r.depart) + (n > 0 ? ' (' + n + (n === 1 ? ' night)' : ' nights)') : '')
    }
    if (iso(r.date)) {
      var t = clock(r.time)
      return fmtDate(r.date) + (t ? ', ' + t + (r.timeStatus === 'to-be-confirmed' ? ' (preferred time, to be confirmed)' : '') : '')
    }
    return ''
  }

  function facts(r) {
    var rows = []
    var w = when(r)
    if (w) rows.push([r.arrive ? 'Dates' : 'Date', w])
    var g = Number(r.guests)
    if (Number.isInteger(g) && g >= 1) rows.push([r.kind === 'stay' || r.kind === 'package' ? 'Guests' : 'People', g + (g === 1 ? ' guest' : ' guests')])
    if (r.kind === 'treatment' && (r.staying === 'yes' || r.staying === 'no')) rows.push(['Staying at the Haven', r.staying === 'yes' ? 'Yes' : 'No, day guest'])
    if (r.transfer === true) rows.push(['Airport transfer', 'Requested from Montego Bay (MBJ), price to be confirmed'])
    rows.push(['Name', str(r.name)])
    rows.push(['Email', str(r.email)])
    rows.push(['Phone', str(r.phone)])
    if (str(r.notes)) rows.push(['Note', str(r.notes)])
    var est = estimateText(r)
    if (est) rows.push(['Estimate', est])
    rows.push(['Saved', iso(str(r.createdAt).slice(0, 10)) ? fmtDate(str(r.createdAt).slice(0, 10)) + (hub ? ' (saved in this browser)' : ' (this browser only)') : hub ? 'Saved in this browser' : 'This browser only'])
    return rows.filter(function (x) { return x[1] })
  }

  /** The estimate is worked out again from today's price list, never read back from storage, so an edited
      or stale saved number cannot show a wrong total. */
  function estimateText(r) {
    var q = null
    try { q = B && data ? B.quote(data, r) : null } catch (e) { q = null }
    if (!q || typeof q.total !== 'number' || !isFinite(q.total)) return ''
    return (q.estimate ? 'From ' : '') + money(q.total) + (q.totalNote ? ' — ' + q.totalNote : '') + '. Not a quote or a charge.'
  }

  /** The same mailto the saved screen offers, built from the stored request. The inbox is an example address in this
      demo, so the button says so and is not the primary action. */
  function emailLink(r) {
    var email = data && data.contact && data.contact.email
    if (!email || !B || !B.requestMailto) return null
    var rec = {}
    Object.keys(r).forEach(function (k) { rec[k] = r[k] })
    try { rec.quote = B.quote(data, r) } catch (e) { rec.quote = null }
    var a = el('a', 'button button--secondary stay-record__email', 'Email this request (example address)')
    a.href = B.requestMailto(rec, email, hub)
    a.setAttribute('data-testid', 'email-request')
    a.setAttribute('aria-label', 'Email this request (example address), reference ' + r.ref)
    return a
  }

  function build(r, past) {
    var li = el('li', 'my-stays__item')
    var art = el('article', 'stay-record')
    art.setAttribute('data-testid', 'stay-record')
    art.setAttribute('data-ref', r.ref)
    art.setAttribute('data-state', isWithdrawn(r) ? 'withdrawn' : past ? 'past' : 'upcoming')
    var hid = 'rec-' + String(r.ref).replace(/[^\w-]/g, '')
    art.setAttribute('aria-labelledby', hid)

    var h = el('h3', 'stay-record__title', itemName(r))
    h.id = hid
    art.appendChild(h)
    var kind = el('p', 'stay-record__kind', (own(KIND, r.kind) || 'Request') + ', reference ' + r.ref + (isWithdrawn(r) ? '. Withdrawn in this browser.' : hub ? '. Requested, saved in this browser.' : '. Requested, saved in this browser only.'))
    art.appendChild(kind)

    var dl = el('dl', 'stay-record__facts')
    facts(r).forEach(function (f) {
      var wrap = el('div', 'stay-record__fact')
      wrap.appendChild(el('dt', null, f[0]))
      wrap.appendChild(el('dd', null, f[1]))
      dl.appendChild(wrap)
    })
    art.appendChild(dl)

    var actions = el('div', 'stay-record__actions')
    if (!isWithdrawn(r)) {
      var mail = emailLink(r)
      if (mail) actions.appendChild(mail)
    }
    var print = el('button', 'stay-record__print', 'Print request')
    print.type = 'button'
    print.setAttribute('data-action', 'print')
    print.setAttribute('aria-label', 'Print request ' + r.ref)
    actions.appendChild(print)
    if (!isWithdrawn(r)) {
      var w = el('button', 'stay-record__withdraw', 'Withdraw request')
      w.type = 'button'
      w.setAttribute('data-testid', 'withdraw')
      w.setAttribute('data-action', 'withdraw')
      w.setAttribute('aria-label', 'Withdraw request ' + r.ref)
      actions.appendChild(w)
    }
    var del = el('button', 'stay-record__delete', 'Delete from this browser')
    del.type = 'button'
    del.setAttribute('data-testid', 'delete')
    del.setAttribute('data-action', 'delete')
    del.setAttribute('aria-label', 'Delete request ' + r.ref + ' from this browser')
    actions.appendChild(del)
    art.appendChild(actions)
    li.appendChild(art)
    return li
  }

  function render() {
    var ok = true
    try { ok = !!(B && B.storageAvailable()) } catch (e) { ok = false }
    show(role('unavailable'), !ok)
    show(role('empty'), false)
    show(role('lists'), false)
    var st = ok ? damageState() : null
    var damaged = !!st && (st.corrupt || st.unreadable > 0)
    showDamage(ok ? st : null)
    if (!ok) { root.setAttribute('data-state', 'unavailable'); return }

    var all = []
    try { all = B.list() || [] } catch (e) { all = [] }
    if (!all.length) {
      // Saving is refused until the unreadable data is removed, so the new-request link would lead to a dead end.
      show(role('empty'), true)
      show(role('cta-wrap'), !damaged)
      show(role('blocked'), damaged)
      root.setAttribute('data-state', 'empty')
      return
    }

    var today = todayISO()
    var up = [], past = []
    all.forEach(function (r) {
      var s = startOf(r)
      var end = iso(r.depart) || s
      ;(!isWithdrawn(r) && end >= today ? up : past).push(r)
    })
    up.sort(function (a, b) { return startOf(a) < startOf(b) ? -1 : startOf(a) > startOf(b) ? 1 : 0 })
    past.sort(function (a, b) { return startOf(a) < startOf(b) ? 1 : startOf(a) > startOf(b) ? -1 : 0 })

    ;[['upcoming', up, false], ['past', past, true]].forEach(function (g) {
      var list = role('list-' + g[0])
      list.textContent = ''
      g[1].forEach(function (r) { list.appendChild(build(r, g[2])) })
      show($('[data-group="' + g[0] + '"]'), g[1].length > 0)
    })
    show(role('lists'), true)
    root.setAttribute('data-state', 'list')
  }

  /** What is in storage that this page could not read (BOOKING-SPEC 11). Read only: nothing is removed here. */
  function damageState() {
    try { return B && B.readState ? B.readState() : null } catch (e) { return null }
  }
  function showDamage(st) {
    var bad = !!st && (st.corrupt || st.unreadable > 0)
    show(role('damaged'), bad)
    if (!bad) return
    role('damaged-count').textContent = st.corrupt
      ? 'The saved data in this browser is not in a form this page can read, so none of it can be shown.'
      : (st.unreadable === 1 ? '1 saved item could not be read.' : st.unreadable + ' saved items could not be read.') + ' Readable requests are listed below.'
  }

  /** Removal is only ever started by the guest, and only the unreadable part is deleted, after a confirm. */
  function askClear(trigger) {
    var st = damageState()
    if (!st || !(st.corrupt || st.unreadable > 0)) { render(); return }
    var dlg = role('clear-dialog')
    var what = st.corrupt ? 'The saved data in this browser cannot be read.' : (st.unreadable === 1 ? '1 saved item' : st.unreadable + ' saved items') + ' cannot be read.'
    role('clear-what').textContent = what

    function done() {
      dlg.removeEventListener('close', done)
      if (dlg.returnValue === 'remove') {
        var n = null
        try { n = B.removeUnreadable() } catch (e) { n = null }
        render()
        say(n === null ? 'The unreadable items could not be removed. Try again.' : 'Unreadable items removed from this browser. Readable requests are unchanged.')
        var h1 = $('#my-stays-title')
        if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus() }
      } else if (trigger && document.contains(trigger)) {
        trigger.focus()
      }
    }

    if (typeof dlg.showModal === 'function') {
      dlg.returnValue = ''
      dlg.addEventListener('close', done)
      dlg.showModal()
    } else if (window.confirm(what + ' Remove them? Readable requests stay.')) {
      dlg.returnValue = 'remove'
      done()
    }
  }

  function recordFor(ref) {
    try { return B.get(ref) } catch (e) { return null }
  }

  function askWithdraw(ref, trigger) {
    var r = recordFor(ref)
    if (!r) { render(); return }
    var name = itemName(r)
    var policy = ''
    var dlg = role('withdraw-dialog')
    role('dialog-what').textContent = name + (when(r) ? ', ' + when(r) : '') + '. Reference ' + r.ref + '.'
    role('dialog-policy').textContent = policy
    show(role('dialog-policy'), !!policy)

    function done() {
      dlg.removeEventListener('close', done)
      if (dlg.returnValue === 'withdraw') {
        var res
        try { res = B.withdraw(ref) } catch (e) { res = false }
        render()
        say(res === false ? 'The request could not be withdrawn. Try again.' : 'Request ' + ref + ' withdrawn from this browser.')
        var h1 = $('#my-stays-title')
        if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus() }
      } else if (trigger && document.contains(trigger)) {
        trigger.focus()
      }
    }

    if (typeof dlg.showModal === 'function') {
      dlg.returnValue = ''
      dlg.addEventListener('close', done)
      dlg.showModal()
    } else if (window.confirm('Withdraw this request? ' + name + '. It stays listed here, marked as withdrawn. This does not cancel anything with the Haven.')) {
      dlg.returnValue = 'withdraw'
      done()
    }
  }

  /** Deleting is always started by the guest. The default button is "Keep it"; only "Delete from this browser" removes. */
  function askDelete(ref, trigger) {
    var r = recordFor(ref)
    if (!r) { render(); return }
    var dlg = role('delete-dialog')
    role('delete-what').textContent = itemName(r) + (when(r) ? ', ' + when(r) : '') + '. Reference ' + r.ref + '.'

    function done() {
      dlg.removeEventListener('close', done)
      if (dlg.returnValue === 'delete') {
        var removed = false
        try { removed = B.remove(ref) } catch (e) { removed = false }
        render()
        say(removed ? 'Request ' + ref + ' deleted from this browser.' : 'The request could not be deleted. Try again.')
        var h1 = $('#my-stays-title')
        if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus() }
      } else if (trigger && document.contains(trigger)) {
        trigger.focus()
      }
    }

    if (typeof dlg.showModal === 'function') {
      dlg.returnValue = ''
      dlg.addEventListener('close', done)
      dlg.showModal()
    } else if (window.confirm('Delete this request from this browser? ' + role('delete-note').textContent)) {
      dlg.returnValue = 'delete'
      done()
    }
  }

  function printOne(art) {
    var hidden = []
    function hide(node) { if (!node.hidden) { node.hidden = true; hidden.push(node) } }
    Array.prototype.forEach.call(document.body.children, function (c) {
      if (c.tagName === 'SCRIPT' || c.contains(art)) return
      hide(c)
    })
    // Inside the ancestors of the record, hide everything that is not on the path. The page head stays: it carries
    // the front desk's phone and email, the lines a guest needs on paper. So does the cancellation footnote.
    var keep = function (c) { return c.tagName === 'SCRIPT' || c.classList.contains('my-stays__head') || c.classList.contains('my-stays__footnote') }
    var node = art
    while (node && node !== document.body) {
      var p = node.parentNode
      if (!p || p === document.body) break
      Array.prototype.forEach.call(p.children, function (c) { if (c !== node && !keep(c)) hide(c) })
      node = p
    }
    Array.prototype.forEach.call(art.querySelectorAll('.stay-record__actions'), hide)
    function restore() {
      window.removeEventListener('afterprint', restore)
      hidden.forEach(function (n) { n.hidden = false })
    }
    window.addEventListener('afterprint', restore)
    window.print()
    // Some browsers do not fire afterprint; print() blocks, so restore here too.
    restore()
  }

  root.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('button[data-action]') : null
    if (!btn) return
    if (btn.getAttribute('data-action') === 'clear-damaged') { askClear(btn); return }
    var art = btn.closest('[data-ref]')
    if (!art) return
    var action = btn.getAttribute('data-action')
    if (action === 'withdraw') askWithdraw(art.getAttribute('data-ref'), btn)
    else if (action === 'delete') askDelete(art.getAttribute('data-ref'), btn)
    else if (action === 'print') printOne(art)
  })

  // Another tab may add or withdraw a request.
  window.addEventListener('storage', render)

  function start() {
    if (!B) { show(role('unavailable'), true); root.setAttribute('data-state', 'unavailable'); return }
    render()
  }
  start()
})()
