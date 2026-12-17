/* chrome.js: window.AH, AH.data(), mobile menu, header state, phone Reserve bar, current year.
 *
 * Classic deferred script, no modules, no fetch. Load it first; other scripts only share window.AH.
 *
 * Markup hooks (the layout owns the markup, the skin owns the looks; this file sets attributes only):
 *   [data-site-header]      the <header>. Gets data-scrolled="true|false".
 *   [data-menu-toggle]      the menu <button>. Needs aria-controls = id of the panel. JS sets aria-expanded.
 *   [data-menu]             the navigation panel. On a narrow screen JS closes it (hidden + data-state="closed")
 *                           and opens it (data-state="open"). On a wide screen it is left alone and always visible.
 *                           Without JS it is never touched, so the links stay reachable.
 *                           "Collapsed" is not a breakpoint: initFit measures the header row and sets <html data-nav-collapsed>
 *                           (the links move into the panel), then data-nav-tight, data-nav-dot and data-nav-compact as the
 *                           row needs them (the Menu label, the Ask Wren label, the wordmark hide). See initFit.
 *   [data-reserve-bar]      optional phone-only bar. Created (link to reserve.html) if the layout did not render one.
 *                           JS sets data-state="visible|hidden" (+ hidden/inert when hidden). CSS decides phone-only.
 *   [data-hides-reserve-bar] on any region (a reservation form) that should hide the bar while it is on screen.
 *                           A form with class .reserve-form or id reserve-form also counts.
 *   [data-year]             text is replaced by the current year (America/Jamaica).
 *   <script type="application/json" id="ah-data">  public site data, read through AH.data().
 *
 * State attributes on <html>: data-js is set before first paint by the inline script in <head> (src/layout.mjs), which
 * removes it again at load if this file never set data-menu-ready; this file sets data-menu-ready, data-menu-open (while the menu is open),
 * data-scroll-locked (while the page is locked; "gutter" when a classic scrollbar took room), and
 * --reserve-bar-h (px height of the visible Reserve bar, 0 otherwise) so the skin can pad the footer.
 * --header-bottom (px bottom edge of the header, kept current by a ResizeObserver) is where the open menu panel starts,
 * and the page's top padding: the header is fixed (30-chrome.css), so the page starts below this much space.
 */
(function () {
  'use strict';

  var AH = (window.AH = window.AH || {});
  var doc = document;
  var root = doc.documentElement;

  /* ---------- AH.data() ---------- */
  var dataCache;
  AH.data = function () {
    if (dataCache !== undefined) return dataCache;
    var el = doc.getElementById('ah-data');
    var parsed = null;
    if (el) {
      try {
        parsed = JSON.parse(el.textContent);
      } catch (err) {
        if (window.console) console.error('AH.data(): #ah-data is not valid JSON', err);
      }
    } else if (window.console) {
      console.warn('AH.data(): no #ah-data element on this page');
    }
    dataCache = parsed || {};
    return dataCache;
  };

  AH.ready = function (fn) {
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', fn, { once: true });
    else fn();
  };

  var FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), ' +
    'textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

  // Only elements a person can reach: not hidden, not inert, rendered, and not visibility:hidden (which keeps its box).
  function focusables(scope) {
    return Array.prototype.filter.call(scope.querySelectorAll(FOCUSABLE), function (el) {
      return !el.closest('[hidden], [inert]') && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
    });
  }
  AH.focusables = focusables;

  function setHidden(el, hidden) {
    // hidden + inert: gone from layout, tab order and the accessibility tree.
    el.hidden = hidden;
    if (hidden) el.setAttribute('inert', '');
    else el.removeAttribute('inert');
  }

  /* ---------- current year ---------- */
  function currentYear() {
    try {
      var y = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Jamaica', year: 'numeric' }).format(new Date());
      if (/^\d{4}$/.test(y)) return y;
    } catch (err) { /* fall through */ }
    return String(new Date().getFullYear());
  }
  function initYear() {
    var year = currentYear();
    Array.prototype.forEach.call(doc.querySelectorAll('[data-year]'), function (el) {
      el.textContent = year;
    });
  }

  /* ---------- header state ---------- */
  function initHeader() {
    var header = doc.querySelector('[data-site-header]');
    if (!header) return;
    var ticking = false;
    var last = null;
    function apply() {
      ticking = false;
      var scrolled = (window.pageYOffset || root.scrollTop || 0) > 8;
      if (scrolled !== last) {
        last = scrolled;
        header.setAttribute('data-scrolled', scrolled ? 'true' : 'false');
      }
    }
    window.addEventListener(
      'scroll',
      function () {
        if (!ticking) {
          ticking = true;
          window.requestAnimationFrame(apply);
        }
      },
      { passive: true }
    );
    apply();
  }

  /* ---------- scroll lock without layout shift or jump ---------- */
  // CSS does the locking: html[data-scroll-locked] (10-base.css) is overflow hidden (with a stable gutter if a scrollbar took room) and
  // overflow-anchor none. JS saves scrollY on lock and puts it back on unlock (the Reserve bar and header can change
  // the page's height on the way out). restoreScroll() always uses behavior 'instant' (html:focus-within is smooth).
  // lockScroll() only reads before it writes, so call it before anything else changes the page: its reads are then free.
  var lock = { on: false, y: 0, paddingRight: null };
  function pageY() {
    return window.pageYOffset || root.scrollTop || 0;
  }
  function lockScroll() {
    if (lock.on) return;
    var gutter = Math.max(0, window.innerWidth - root.clientWidth);
    lock.on = true;
    lock.y = pageY();
    lock.paddingRight = root.style.paddingRight;
    // A scrollbar that took room keeps it: scrollbar-gutter (10-base.css, the "gutter" value), or the same width as
    // padding where scrollbar-gutter is not supported. No room taken (overlay scrollbars), no gutter.
    if (gutter && !(window.CSS && CSS.supports && CSS.supports('scrollbar-gutter', 'stable'))) {
      root.style.paddingRight = gutter + 'px';
    }
    root.setAttribute('data-scroll-locked', gutter ? 'gutter' : '');
  }
  function restoreScroll() {
    if (Math.abs(pageY() - lock.y) >= 0.5) window.scrollTo({ top: lock.y, behavior: 'instant' });
  }
  function unlockScroll(restore) {
    if (!lock.on) return;
    lock.on = false;
    root.style.paddingRight = lock.paddingRight;
    root.removeAttribute('data-scroll-locked');
    // Unlocking turns scroll anchoring back on, and its next layout can move the page. Flush that layout now and put
    // the position back after it.
    if (restore) {
      void root.offsetHeight;
      restoreScroll();
    }
  }

  /* ---------- header fit: one line, measured ---------- */
  // The header row is measured, not compared with a breakpoint. A media query cannot follow the root font size (text
  // zoom), so a 64rem breakpoint collapsed the row far too late at 200% text and too early at 100%. The flags on <html>:
  //   collapsed  data-nav-collapsed: the links move into the Menu panel
  //   tight      data-nav-tight: the Menu button is its icon (the button keeps "Menu" as its name)
  //   dot        data-nav-dot: the Ask Wren label is hidden and the launcher is its dot (it keeps "Ask Wren" as its name)
  //   compact    data-nav-compact: the wordmark is hidden and the mark keeps the name (the link's aria-label)
  // LAYOUTS lists the combinations in order of preference and the first one that fits is used. The wordmark is worth
  // the most, so both labels go before it; once the wordmark has gone, the labels come back if there is room for them.
  // This replaced two CSS thresholds (a 19rem container query for the Wren dot, a 26rem media query for the Menu icon)
  // that guessed at the same thing and could disagree with the measurement.
  // The row is measured with every child at its natural width (30-chrome.css keeps it on one line under data-js).
  var fitListeners = [];
  function isCollapsed() {
    return root.hasAttribute('data-nav-collapsed');
  }
  function setFlag(name, on) {
    if (on) root.setAttribute(name, '');
    else root.removeAttribute(name);
  }
  function setFit(f) {
    setFlag('data-nav-collapsed', !!f.collapsed);
    setFlag('data-nav-compact', !!f.compact);
    setFlag('data-nav-dot', !!f.dot);
    setFlag('data-nav-tight', !!f.tight);
  }
  var LAYOUTS = [
    {},
    { collapsed: true },
    { collapsed: true, tight: true },
    { collapsed: true, tight: true, dot: true },
    { collapsed: true, compact: true },
    { collapsed: true, compact: true, tight: true },
    { collapsed: true, compact: true, tight: true, dot: true }
  ];
  // True when the visible children, side by side at their natural widths, fit in the row's content box.
  function rowFits(row) {
    var cs = window.getComputedStyle(row);
    var room = row.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
    var kids = Array.prototype.filter.call(row.children, function (el) { return el.getClientRects().length > 0; });
    var need = Math.max(0, kids.length - 1) * (parseFloat(cs.columnGap) || 0);
    kids.forEach(function (el) { need += el.getBoundingClientRect().width; });
    return need <= room + 0.5;
  }
  function measureFit(row) {
    var wasCollapsed = isCollapsed();
    // The panel is hidden while the links are in the Menu panel. Inline, the links are part of the row, so they are
    // shown for the measurement (a hidden list has no width and would always look as if the row fits).
    // An open menu changes nothing in the row (30-chrome.css only hides Reserve and Wren with visibility, which keeps
    // their boxes), so the open header measures the same as the closed one. Nothing is painted in between.
    var list = row.querySelector('[data-menu]');
    var listWasHidden = list ? list.hidden : false;
    if (list) list.hidden = false;
    var fit = LAYOUTS[LAYOUTS.length - 1];
    for (var i = 0; i < LAYOUTS.length; i++) {
      setFit(LAYOUTS[i]);
      if (rowFits(row)) { fit = LAYOUTS[i]; break; }
    }
    setFit(fit);
    // Put the panel back as the menu wants it. A change of layout re-renders the menu below.
    if (list) list.hidden = listWasHidden;
    var collapsed = !!fit.collapsed;
    if (collapsed !== wasCollapsed) fitListeners.forEach(function (fn) { fn(collapsed, !!fit.compact); });
  }
  function initFit() {
    var header = doc.querySelector('[data-site-header]');
    var row = header && (header.querySelector('.site-header__inner') || header);
    if (!row) return;
    // Measure once per frame at most: a measurement can change the row's height, which the observer reports again.
    var queued = false;
    function run() { queued = false; measureFit(row); }
    function schedule() {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(run);
    }
    if (window.ResizeObserver) new ResizeObserver(schedule).observe(row);
    window.addEventListener('resize', schedule);
    // Fonts swap in after the first layout (font-display: swap), and the row's width depends on them. document.fonts.ready
    // can resolve before a late font has finished, so every font load that completes measures again.
    if (doc.fonts) {
      if (doc.fonts.addEventListener) doc.fonts.addEventListener('loadingdone', schedule);
      if (doc.fonts.ready) doc.fonts.ready.then(schedule);
    }
    window.addEventListener('load', schedule);
    run();
  }

  /* ---------- mobile menu ---------- */
  var menuApi = { isOpen: function () { return false; } };
  AH.menu = menuApi;

  function initMenu() {
    var toggle = doc.querySelector('[data-menu-toggle]');
    var panel = toggle && (doc.getElementById(toggle.getAttribute('aria-controls') || '') || doc.querySelector('[data-menu]'));
    if (!toggle || !panel) return;

    var header = toggle.closest('[data-site-header], header') || toggle.parentElement;
    var open = false;
    var inerted = [];

    // The open panel starts at the header's real bottom edge, and the page's top padding follows it. At large text the
    // header is taller than the --header-h token, so measure it (ResizeObserver). A custom property on <html> restyles the
    // whole page, so it is only written when the value changes.
    var headerBottom = '';
    function syncHeaderBottom() {
      var v = Math.ceil(header.getBoundingClientRect().bottom) + 'px';
      if (v === headerBottom) return;
      headerBottom = v;
      root.style.setProperty('--header-bottom', v);
    }
    if (window.ResizeObserver) new ResizeObserver(syncHeaderBottom).observe(header);
    else window.addEventListener('resize', syncHeaderBottom);

    function inertBackground() {
      // Everything on the page except the header (toggle + panel). Walk up from the header so any
      // wrappers are handled, and remember what we changed so nothing already inert is released.
      var keep = header;
      while (keep && keep !== doc.body) {
        var parent = keep.parentElement;
        if (!parent) break;
        Array.prototype.forEach.call(parent.children, function (sib) {
          if (sib === keep || sib.hasAttribute('inert') || /^(SCRIPT|STYLE|LINK|TEMPLATE|NOSCRIPT)$/.test(sib.tagName)) return;
          sib.setAttribute('inert', '');
          inerted.push(sib);
        });
        keep = parent;
      }
    }
    function releaseBackground() {
      inerted.forEach(function (el) { el.removeAttribute('inert'); });
      inerted = [];
    }

    function render() {
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (isCollapsed()) {
        panel.setAttribute('data-state', open ? 'open' : 'closed');
        setHidden(panel, !open);
      } else {
        panel.removeAttribute('data-state');
        setHidden(panel, false);
        panel.removeAttribute('inert');
      }
    }

    // One style and layout pass, not one per step: lockScroll() reads first (the layout is still clean from the last
    // frame), then everything is written, and only focus() at the end needs the new layout. The header keeps its size
    // and its row while the menu is open (30-chrome.css), so there is nothing to re-measure and the page does not move.
    function openMenu() {
      if (open || !isCollapsed()) return;
      lockScroll();
      // Wren is a dialog, not a second menu: close it first, and let the menu take focus without Wren handing it back to its launcher.
      if (AH.concierge && AH.concierge.close) AH.concierge.close({ restoreFocus: false });
      open = true;
      render();
      inertBackground();
      root.setAttribute('data-menu-open', '');
      if (menuApi.onChange) menuApi.onChange(true);
      // The first link is at the top of the fixed panel, already in view: preventScroll keeps the page where it is.
      var first = focusables(panel)[0];
      if (first) first.focus({ preventScroll: true });
    }

    // restore: put the page back where it was when the menu opened. false when the link leads to another page.
    // Every close path (Escape, the toggle, a panel link, pageshow, leaving the breakpoint) comes through here, in this order:
    // the layout comes back first (header, then the Reserve bar and its bottom padding), the layout is read, and only then
    // is scrollY put back. Restoring before the bar is back would clamp the position on a short page (WCAG 2.4.11 drift).
    function closeMenu(returnFocus, restore) {
      if (!open) return;
      open = false;
      releaseBackground();
      root.removeAttribute('data-menu-open');
      render();
      // The header keeps its size while the menu is open, so this normally changes nothing. If it did change (text zoom
      // while open), sync it now: the ResizeObserver would catch up a frame later, after the position was restored.
      syncHeaderBottom();
      if (menuApi.onChange) menuApi.onChange(false);
      unlockScroll(restore !== false);
      if (returnFocus) toggle.focus({ preventScroll: true });
    }

    // True when a link leads to another page (or a different query), so the reader is leaving this page.
    function leavesPage(a) {
      var url = new URL(a.href, location.href);
      return url.origin !== location.origin || url.pathname !== location.pathname || url.search !== location.search;
    }

    menuApi.isOpen = function () { return open; };
    menuApi.close = closeMenu;

    toggle.addEventListener('click', function () {
      if (open) closeMenu(true);
      else openMenu();
    });

    doc.addEventListener('keydown', function (e) {
      if (!open) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu(true);
        return;
      }
      if (e.key !== 'Tab') return;
      // Contain focus in toggle + panel (the rest of the page is inert, so this only wraps the ends).
      var items = focusables(header);
      if (!items.length) return;
      var firstEl = items[0];
      var lastEl = items[items.length - 1];
      var active = doc.activeElement;
      if (e.shiftKey && (active === firstEl || !header.contains(active))) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && (active === lastEl || !header.contains(active))) {
        e.preventDefault();
        firstEl.focus();
      }
    });

    // A tap on the dimmed page (inert elements retarget clicks to <html>/<body>) or on a link in the panel closes it.
    doc.addEventListener('click', function (e) {
      if (!open) return;
      var t = e.target;
      if (!(t instanceof Element)) return;
      if (!header.contains(t)) {
        closeMenu(false);
      } else {
        var link = t.closest('a[href]');
        if (link && panel.contains(t)) closeMenu(false, !leavesPage(link));
      }
    });

    // The header fit changed: an open menu closes once the links fit inline again; otherwise the panel follows the layout.
    fitListeners.push(function (collapsed) {
      if (!collapsed && open) closeMenu(false);
      else render();
    });

    // Back/forward cache can restore the page with the menu open.
    window.addEventListener('pageshow', function (e) {
      if (e.persisted && open) closeMenu(false, false);
    });

    render();
    // Only now is the menu wired. Until this is set, the inline script in <head> treats the enhancement as unconfirmed.
    root.setAttribute('data-menu-ready', '');
  }

  /* ---------- phone Reserve bar ---------- */
  function initReserveBar() {
    var formSelector = '[data-hides-reserve-bar], form.reserve-form, #reserve-form';
    var targets = Array.prototype.slice.call(doc.querySelectorAll(formSelector));
    var bar = doc.querySelector('[data-reserve-bar]');
    var onReservePage = /(^|\/)reserve(\.html)?$/.test(location.pathname);

    if (!bar) {
      if (onReservePage || targets.length || doc.querySelector('[data-no-reserve-bar]')) return;
      bar = doc.createElement('div');
      bar.className = 'reserve-bar';
      bar.setAttribute('data-reserve-bar', '');
      var a = doc.createElement('a');
      a.className = 'reserve-bar__link';
      a.href = 'reserve.html';
      a.innerHTML = '<span class="reserve-bar__long">Request a reservation</span><span class="reserve-bar__short">Reserve<span class="visually-hidden">: request a reservation</span></span>';
      bar.appendChild(a);
      doc.body.appendChild(bar);
    }

    var formVisible = false;
    var menuOpen = false;
    var state = null;

    // Three states. A form takes the bar out of layout (as before). An open menu does NOT: the bar keeps its box, so the
    // body's bottom padding (--reserve-bar-h) and therefore the page height never change while the menu is open. The bar
    // is only hidden from sight, tab order and the accessibility tree (visibility + inert). Otherwise, closing the menu
    // on a page scrolled to its end would clamp scrollY and leave the footer behind the bar.
    // The body's bottom padding follows the bar's real height. Text zoom changes that height without any state change,
    // so it is re-measured by a ResizeObserver as well (a stale value leaves the footer's last line under the bar).
    var barHeight = '';
    function setBarHeight() {
      var v = formVisible ? '0px' : Math.ceil(bar.getBoundingClientRect().height) + 'px';
      if (v === barHeight) return;
      barHeight = v;
      root.style.setProperty('--reserve-bar-h', v);
    }
    if (window.ResizeObserver) new ResizeObserver(setBarHeight).observe(bar);

    function apply() {
      var key = formVisible ? 'form' : menuOpen ? 'menu' : 'visible';
      if (key === state) return;
      var prev = state;
      state = key;
      if (formVisible) {
        bar.setAttribute('data-state', 'hidden');
        setHidden(bar, true);
        setBarHeight();
        return;
      }
      var visible = !menuOpen;
      setHidden(bar, false);
      bar.setAttribute('data-state', visible ? 'visible' : 'hidden');
      bar.style.visibility = visible ? '' : 'hidden';
      if (visible) bar.removeAttribute('inert');
      else bar.setAttribute('inert', '');
      // Between visible and menu the bar keeps its box, so its height is already right (and the ResizeObserver follows
      // text zoom). Reading it here would force a layout in the middle of opening the menu.
      if (!((prev === 'visible' && key === 'menu') || (prev === 'menu' && key === 'visible'))) setBarHeight();
    }

    if (targets.length && 'IntersectionObserver' in window) {
      var seen = new Set();
      var io = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (en) {
            if (en.isIntersecting) seen.add(en.target);
            else seen.delete(en.target);
          });
          formVisible = seen.size > 0;
          apply();
        },
        { threshold: 0.05 }
      );
      targets.forEach(function (t) { io.observe(t); });
    } else if (targets.length) {
      formVisible = true; // no observer support: stay out of the way of the form
    }

    menuApi.onChange = function (isOpen) {
      menuOpen = isOpen;
      apply();
    };

    apply();
  }

  /* ---------- start ---------- */
  // data-js is not set here: the inline script in <head> sets it before first paint, so the enhanced layout is the first
  // one drawn. Setting it again this late could only undo the layout.mjs fallback for a menu that never got wired.
  AH.ready(function () {
    initYear();
    initHeader();
    // initFit before initMenu: the menu draws its panel for the layout the row has been measured into.
    initFit();
    initMenu();
    initReserveBar();
  });
})();
