/* day.js: the day at the Haven as tabs set on the curve of the day (owner: illustrator / interaction designer).
   Markup from src/lib/chart.mjs dayCurve(). Without this script the day is a complete ordered list.
   Classic deferred script, IIFE, no dependencies. Colour lives in CSS (data-tone); nothing here paints. */
(function () {
  'use strict'
  var FLARE = '<svg viewBox="-14 -40 28 40" aria-hidden="true" focusable="false"><path d="M0 0C-9-14-12-26 0-38C12-26 9-14 0 0Z" transform="rotate(-8)"/></svg>'
  // Same frame as DAY in chart.mjs: minutes 270..1500 across the width.
  var FROM = 270, TO = 1500

  function jamaicaNow() {
    try {
      var parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Jamaica', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date())
      var get = function (t) { for (var i = 0; i < parts.length; i++) if (parts[i].type === t) return +parts[i].value; return 0 }
      var shown = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Jamaica', hour: 'numeric', minute: '2-digit' })
        .format(new Date()).replace(/\s?AM$/, '\u00a0am').replace(/\s?PM$/, '\u00a0pm') // no-break: the time never wraps from its am/pm
      return { minutes: (get('hour') % 24) * 60 + get('minute'), shown: shown }
    } catch (e) { return null }
  }

  function setUp(root) {
    var list = root.querySelector('.daychart__list')
    var plate = root.querySelector('[data-daychart-plate]')
    var hours = Array.prototype.slice.call(root.querySelectorAll('.daychart__hour'))
    if (!list || !plate || !hours.length) return
    var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false }
    var uid = root.id || 'day'

    // Tabs: one per hour, under the curve, at the hour's place on it.
    var tabs = document.createElement('div')
    tabs.className = 'daychart__tabs'
    tabs.setAttribute('role', 'tablist')
    tabs.setAttribute('aria-label', 'Hours of the day at the Haven')
    var marks = plate.querySelector('.daychart__marks')
    var light = document.createElement('div')
    light.className = 'daychart__light'
    light.innerHTML = FLARE
    var buttons = [], dots = []

    // The list keeps its list semantics; each hour's text is the tabpanel, inside its <li> (a <li> cannot be a tabpanel).
    hours.forEach(function (li, i) {
      var x = li.getAttribute('data-x') + '%', y = li.getAttribute('data-y') + '%'
      var b = document.createElement('button')
      b.type = 'button'
      b.className = 'daychart__tab'
      b.id = uid + '-tab-' + i
      b.setAttribute('role', 'tab')
      b.setAttribute('aria-controls', li.id + '-panel')
      b.style.setProperty('--x', x)
      var title = li.querySelector('.daychart__title')
      b.textContent = li.getAttribute('data-label')
      if (title) {
        var vh = document.createElement('span')
        vh.className = 'visually-hidden'
        vh.textContent = ': ' + title.textContent
        b.appendChild(vh)
      }
      b.addEventListener('click', function () { select(i, false) })
      b.addEventListener('keydown', onKey)
      tabs.appendChild(b)
      buttons.push(b)

      // Pointer convenience on the curve itself; the keyboard uses the tabs.
      var d = document.createElement('span')
      d.className = 'daychart__mark'
      d.style.setProperty('--x', x)
      d.style.setProperty('--y', y)
      d.addEventListener('click', function () { select(i, false); buttons[i].focus({ preventScroll: true }) })
      marks.appendChild(d)
      dots.push(d)

      var panel = li.querySelector('.daychart__text')
      panel.id = li.id + '-panel'
      panel.setAttribute('role', 'tabpanel')
      panel.setAttribute('aria-labelledby', b.id)
      panel.tabIndex = 0
      // Photos stay lazy (the markup's default). select() makes the open hour's photo and its neighbours' eager on interaction.
    })
    marks.appendChild(light)
    plate.insertAdjacentElement('afterend', tabs)

    var step = document.createElement('div')
    step.className = 'daychart__step'
    step.innerHTML = '<button type="button" data-step="-1">Earlier</button><button type="button" data-step="1">Later</button>'
    var prev = step.children[0], next = step.children[1]
    prev.addEventListener('click', function () { select(cur - 1, false) })
    next.addEventListener('click', function () { select(cur + 1, false) })

    var cur = -1
    function select(i, focus) {
      if (i < 0 || i >= hours.length || i === cur) { if (focus && buttons[i]) buttons[i].focus(); return }
      var first = cur < 0
      // Earlier/Later moves into the newly open panel, and moving a node drops focus. Remember which control had it.
      var stepFocus = step.contains(document.activeElement) ? document.activeElement.getAttribute('data-step') : null
      cur = i
      hours.forEach(function (li, k) {
        var on = k === i
        li.hidden = !on
        if (on && !first && !reduce.matches) {
          li.setAttribute('data-entering', '')
          setTimeout(function () { li.removeAttribute('data-entering') }, 500)
        }
        buttons[k].setAttribute('aria-selected', on ? 'true' : 'false')
        buttons[k].tabIndex = on ? 0 : -1
        dots[k].setAttribute('data-state', on ? 'on' : 'off')
      })
      // Images: at start-up the open hour's photo stays lazy (the chart sits below the fold at every width, so it loads as
      // the reader scrolls to it). Once the reader moves, the open hour and its neighbours load now. Every other photo
      // stays lazy, so a phone fetches one or three photos, not nine.
      hours.forEach(function (li, k) {
        var im = li.querySelector('img')
        if (!im) return
        if (k === i) im.loading = first ? 'lazy' : 'eager'
        else if (!first && Math.abs(k - i) === 1) im.loading = 'eager'
        else im.loading = 'lazy'
      })
      root.setAttribute('data-tone', hours[i].getAttribute('data-tone'))
      light.style.setProperty('--x', hours[i].getAttribute('data-x') + '%')
      light.style.setProperty('--y', hours[i].getAttribute('data-y') + '%')
      hours[i].querySelector('.daychart__text').appendChild(step)
      prev.disabled = i === 0
      next.disabled = i === hours.length - 1
      if (stepFocus !== null) {
        // Keep focus on the same control; if it is now disabled (first or last hour), use the other one, else the hour's tab.
        var same = stepFocus === '-1' ? prev : next, other = stepFocus === '-1' ? next : prev
        if (!same.disabled) same.focus()
        else if (!other.disabled) other.focus()
        else buttons[i].focus()
      } else if (focus) buttons[i].focus()
    }
    function onKey(e) {
      var n = null
      if (e.key === 'ArrowRight') n = (cur + 1) % hours.length
      else if (e.key === 'ArrowLeft') n = (cur - 1 + hours.length) % hours.length
      else if (e.key === 'Home') n = 0
      else if (e.key === 'End') n = hours.length - 1
      if (n === null) return
      e.preventDefault()
      select(n, true)
    }

    // Now in Negril: mark the time on the curve and open the hour that has most recently begun.
    var start = 0, now = jamaicaNow(), nowEl = plate.querySelector('[data-daychart-now]')
    if (now) {
      var m = now.minutes < FROM ? now.minutes + 1440 : now.minutes
      var pct = Math.max(0, Math.min(100, ((m - FROM) / (TO - FROM)) * 100))
      nowEl.style.setProperty('--x', pct + '%')
      if (pct > 85) nowEl.setAttribute('data-edge', 'end')
      nowEl.querySelector('.daychart__now-label').textContent = 'Now in Negril, ' + now.shown
      nowEl.hidden = false
      start = hours.length - 1
      var firstMin = +hours[0].getAttribute('data-minutes')
      if (now.minutes >= firstMin) hours.forEach(function (li, k) { if (+li.getAttribute('data-minutes') <= now.minutes) start = k })
    }

    plate.hidden = false
    var key = root.querySelector('[data-daychart-key]')
    if (key) key.hidden = false
    root.setAttribute('data-enhanced', '')
    select(start, false)
  }

  function init() { Array.prototype.forEach.call(document.querySelectorAll('[data-daychart]'), setUp) }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init)
  else init()
})()
