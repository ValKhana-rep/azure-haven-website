/* Azure Haven, MARKET direction. Classic deferred script, no modules, works from file:// */
(function () {
  'use strict';

  /* Mobile menu */
  var toggle = document.querySelector('.menu-toggle');
  var nav = document.getElementById('site-nav');
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!open));
      nav.classList.toggle('is-open', !open);
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) { toggle.setAttribute('aria-expanded', 'false'); nav.classList.remove('is-open'); }
    });
  }

  /* A day at the Haven: tabs that recolour the whole section */
  var day = document.getElementById('day');
  if (day) {
    var tablist = day.querySelector('[role="tablist"]');
    var tabs = Array.prototype.slice.call(day.querySelectorAll('[role="tab"]'));
    var panels = Array.prototype.slice.call(day.querySelectorAll('[role="tabpanel"]'));
    var steps = day.querySelector('.day__steps');
    var body = day.querySelector('.day__body');
    var current = 0;
    tablist.hidden = false;
    steps.hidden = false;

    function place(i) {
      var t = 0.05 + (i / (tabs.length - 1)) * 0.9;
      var x = (1 - t) * (1 - t) * 10 + 2 * (1 - t) * t * 400 + t * t * 790;
      var y = (1 - t) * (1 - t) * 116 + 2 * (1 - t) * t * -60 + t * t * 116;
      body.style.setProperty('--x', (x / 8) + '%');
      body.style.setProperty('--y', (y / 1.2) + '%');
    }

    function select(i, focus) {
      current = Math.max(0, Math.min(tabs.length - 1, i));
      tabs.forEach(function (tab, n) {
        var on = n === current;
        tab.setAttribute('aria-selected', String(on));
        tab.tabIndex = on ? 0 : -1;
        panels[n].hidden = !on;
      });
      day.setAttribute('data-slot', String(current));
      place(current);
      steps.querySelector('[data-step="-1"]').disabled = current === 0;
      steps.querySelector('[data-step="1"]').disabled = current === tabs.length - 1;
      if (focus) tabs[current].focus();
    }

    tabs.forEach(function (tab, n) {
      tab.addEventListener('click', function () { select(n, false); });
    });
    tablist.addEventListener('keydown', function (e) {
      var k = e.key, next = null;
      if (k === 'ArrowRight' || k === 'ArrowDown') next = (current + 1) % tabs.length;
      else if (k === 'ArrowLeft' || k === 'ArrowUp') next = (current - 1 + tabs.length) % tabs.length;
      else if (k === 'Home') next = 0;
      else if (k === 'End') next = tabs.length - 1;
      if (next !== null) { e.preventDefault(); select(next, true); }
    });
    steps.addEventListener('click', function (e) {
      var b = e.target.closest('[data-step]');
      if (b) select(current + Number(b.getAttribute('data-step')), false);
    });
    select(0, false);
  }

  /* Stays: the ledger chooses which stay is described beside it */
  var ledger = document.querySelector('.ledger');
  if (ledger) {
    var rows = Array.prototype.slice.call(ledger.querySelectorAll('tbody tr'));
    var details = Array.prototype.slice.call(document.querySelectorAll('.stay'));
    function show(key) {
      rows.forEach(function (r) {
        var on = r.getAttribute('data-stay') === key;
        r.classList.toggle('is-current', on);
        var a = r.querySelector('.stay-link');
        if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      });
      details.forEach(function (d) { d.hidden = d.getAttribute('data-stay') !== key; });
    }
    rows.forEach(function (r) {
      r.addEventListener('click', function (e) {
        e.preventDefault();
        show(r.getAttribute('data-stay'));
      });
    });
    show('seagrape');
  }
})();
