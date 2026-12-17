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
 *                           (the links move into the panel) and data-nav-compact (the wordmark hides). See initFit.
 *   [data-reserve-bar]      optional phone-only bar. Created (link to reserve.html) if the layout did not render one.
 *                           JS sets data-state="visible|hidden" (+ hidden/inert when hidden). CSS decides phone-only.
 *   [data-hides-reserve-bar] on any region (a reservation form) that should hide the bar while it is on screen.
 *                           A form with class .reserve-form or id reserve-form also counts.
 *   [data-year]             text is replaced by the current year (America/Jamaica).
 *   <script type="application/json" id="ah-data">  public site data, read through AH.data().
 *
 * State attributes set on <html>: data-js (always), data-menu-open (while the menu is open),
 * data-scroll-locked (while the page is locked), and --ah-scrollbar (px width of the scrollbar gutter) plus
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
  // CSS does the locking: html[data-scroll-locked] (10-base.css) is overflow hidden, scrollbar-gutter stable and
  // overflow-anchor none. JS saves scrollY on lock and puts it back on unlock, because two things move it while
  // the menu is open: the header shrinks (which moves the content below it), and focus() on a panel link scrolls
  // the page (smooth under html:focus-within). restoreScroll() always uses behavior 'instant' for that reason.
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
    root.style.setProperty('--ah-scrollbar', gutter + 'px');
    // Browsers without scrollbar-gutter keep the scrollbar's width as padding instead.
    if (gutter && !(window.CSS && CSS.supports && CSS.supports('scrollbar-gutter', 'stable'))) {
      root.style.paddingRight = gutter + 'px';
    }
    root.setAttribute('data-scroll-locked', '');
  }
  function restoreScroll() {
    if (Math.abs(pageY() - lock.y) >= 0.5) window.scrollTo({ top: lock.y, behavior: 'instant' });
  }
  function unlockScroll(restore) {
    if (!lock.on) return;
    lock.on = false;
    root.style.paddingRight = lock.paddingRight;
    root.removeAttribute('data-scroll-locked');
    root.style.removeProperty('--ah-scrollbar');
    // Unlocking turns scroll anchoring back on, and its next layout can move the page. Flush that layout now and put
    // the position back after it.
    if (restore) {
      void root.offsetHeight;
      restoreScroll();
    }
  }

  /* ---------- header fit: one line, measured ---------- */
  // The header row is measured, not compared with a breakpoint. A media query cannot follow the root font size (text
  // zoom), so a 64rem breakpoint collapsed the row far too late at 200% text and too early at 100%. The layouts, widest first
  // (each step is tried only when the one before it does not fit):
  //   inline     (no attribute): brand, links, Reserve and Wren on one line
  //   collapsed  data-nav-collapsed on <html>: the links move into the Menu panel
  //   compact    data-nav-compact as well: the wordmark is hidden and the mark keeps the name (the link's aria-label)
  //   dot        data-nav-dot as well: the Ask Wren label is hidden and the launcher is its dot (the name stays)
  //   tight      data-nav-tight as well: the Menu button is its icon (the name stays)
  // The row is measured with every child at its natural width (30-chrome.css keeps it on one line under data-js).
  var fitListeners = [];
  function isCollapsed() {
    return root.hasAttribute('data-nav-collapsed');
  }
  function setFlag(name, on) {
    if (on) root.setAttribute(name, '');
    else root.removeAttribute(name);
  }
  function setFit(collapsed, compact, dot, tight) {
    setFlag('data-nav-collapsed', collapsed);
    setFlag('data-nav-compact', compact);
    setFlag('data-nav-dot', dot);
    setFlag('data-nav-tight', tight);
  }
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
    var menuWasOpen = root.hasAttribute('data-menu-open');
    var wasCollapsed = isCollapsed();
    // The panel is hidden while the links are in the Menu panel. Inline, the links are part of the row, so they are
    // shown for the measurement (a hidden list has no width and would always look as if the row fits).
    var list = row.querySelector('[data-menu]');
    var listWasHidden = list ? list.hidden : false;
    if (list) list.hidden = false;
    // Measure the closed header (an open menu hides the brand and Reserve). Nothing is painted in between.
    root.removeAttribute('data-menu-open');
    setFit(false, false, false, false);
    var collapsed = !rowFits(row);
    var compact = false;
    if (collapsed) {
      // Each step is tried in turn and the last one applied is the layout (every setFit call sets all the flags).
      setFit(true, false, false, false);
      if (!rowFits(row)) {
        compact = true;
        setFit(true, true, false, false);
        if (!rowFits(row)) {
          setFit(true, true, true, false);
          if (!rowFits(row)) setFit(true, true, true, true);
        }
      }
    }
    if (menuWasOpen && collapsed) root.setAttribute('data-menu-open', '');
    // Put the panel back as the menu wants it. A change of layout re-renders the menu below.
    if (list) list.hidden = listWasHidden;
    if (collapsed !== wasCollapsed) fitListeners.forEach(function (fn) { fn(collapsed, compact); });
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

    // The open panel starts at the header's real bottom edge. At large text the header wraps and is taller than
    // the --header-h token, so measure it. Set on resize, and again on open (the header shrinks as the menu opens).
    function syncHeaderBottom() {
      root.style.setProperty('--header-bottom', Math.ceil(header.getBoundingClientRect().bottom) + 'px');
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

    function openMenu() {
      if (open || !isCollapsed()) return;
      // Wren is a dialog, not a second menu: close it first, and let the menu take focus without Wren handing it back to its launcher.
      if (AH.concierge && AH.concierge.close) AH.concierge.close({ restoreFocus: false });
      open = true;
      render();
      inertBackground();
      lockScroll();
      root.setAttribute('data-menu-open', '');
      syncHeaderBottom();
      // The header shrinks as the menu opens (and scroll anchoring would move the page with it): put the page back.
      restoreScroll();
      // The panel is fixed, so focusing its first link scrolls only the panel (to show the link in full), not the page.
      var first = focusables(panel)[0];
      if (first) first.focus();
      if (menuApi.onChange) menuApi.onChange(true);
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
      // The header grows back here, and the body padding follows --header-bottom. Sync it now (the ResizeObserver
      // would catch up a frame later, after the position was restored), so the restore sees the final layout.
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
      a.textContent = 'Request a reservation';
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
    function setBarHeight() {
      root.style.setProperty('--reserve-bar-h', formVisible ? '0px' : Math.ceil(bar.getBoundingClientRect().height) + 'px');
    }
    if (window.ResizeObserver) new ResizeObserver(setBarHeight).observe(bar);

    function apply() {
      var key = formVisible ? 'form' : menuOpen ? 'menu' : 'visible';
      if (key === state) return;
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
      setBarHeight();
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
  root.setAttribute('data-js', '');
  AH.ready(function () {
    initYear();
    initHeader();
    // initFit before initMenu: the menu draws its panel for the layout the row has been measured into.
    initFit();
    initMenu();
    initReserveBar();
  });
})();
