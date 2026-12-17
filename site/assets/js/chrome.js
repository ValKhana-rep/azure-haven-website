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
 *   [data-menu-query]       optional, on the toggle: media query for "menu is collapsed". Default (max-width: 60rem).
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
 * --header-bottom (px bottom edge of the header, kept current by a ResizeObserver) is where the open menu panel starts.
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

  /* ---------- scroll lock without layout shift ---------- */
  var lock = { on: false, y: 0, prev: null };
  function lockScroll() {
    if (lock.on) return;
    var gutter = Math.max(0, window.innerWidth - root.clientWidth);
    lock.on = true;
    lock.prev = {
      overflow: root.style.overflow,
      paddingRight: root.style.paddingRight,
      gutter: root.style.scrollbarGutter
    };
    root.style.setProperty('--ah-scrollbar', gutter + 'px');
    root.setAttribute('data-scroll-locked', '');
    // Keep the gutter where the scrollbar was so nothing moves. scrollbar-gutter where supported,
    // padding-right otherwise (padding on <html> shifts fixed children less than a wider body would).
    if (window.CSS && CSS.supports && CSS.supports('scrollbar-gutter', 'stable')) {
      root.style.scrollbarGutter = 'stable';
    } else if (gutter) {
      root.style.paddingRight = gutter + 'px';
    }
    root.style.overflow = 'hidden';
  }
  function unlockScroll() {
    if (!lock.on) return;
    lock.on = false;
    root.style.overflow = lock.prev.overflow;
    root.style.paddingRight = lock.prev.paddingRight;
    root.style.scrollbarGutter = lock.prev.gutter;
    root.removeAttribute('data-scroll-locked');
    root.style.removeProperty('--ah-scrollbar');
  }

  /* ---------- mobile menu ---------- */
  var menuApi = { isOpen: function () { return false; } };
  AH.menu = menuApi;

  function initMenu() {
    var toggle = doc.querySelector('[data-menu-toggle]');
    var panel = toggle && (doc.getElementById(toggle.getAttribute('aria-controls') || '') || doc.querySelector('[data-menu]'));
    if (!toggle || !panel) return;

    var header = toggle.closest('[data-site-header], header') || toggle.parentElement;
    var mq = window.matchMedia(toggle.getAttribute('data-menu-query') || '(max-width: 60rem)');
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
      if (mq.matches) {
        panel.setAttribute('data-state', open ? 'open' : 'closed');
        setHidden(panel, !open);
      } else {
        panel.removeAttribute('data-state');
        setHidden(panel, false);
        panel.removeAttribute('inert');
      }
    }

    function openMenu() {
      if (open || !mq.matches) return;
      // Wren is a dialog, not a second menu: close it first, and let the menu take focus without Wren handing it back to its launcher.
      if (AH.concierge && AH.concierge.close) AH.concierge.close({ restoreFocus: false });
      open = true;
      render();
      inertBackground();
      lockScroll();
      root.setAttribute('data-menu-open', '');
      syncHeaderBottom();
      var first = focusables(panel)[0];
      if (first) first.focus();
      if (menuApi.onChange) menuApi.onChange(true);
    }

    function closeMenu(returnFocus) {
      if (!open) return;
      open = false;
      releaseBackground();
      unlockScroll();
      root.removeAttribute('data-menu-open');
      render();
      if (returnFocus) toggle.focus();
      if (menuApi.onChange) menuApi.onChange(false);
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
      } else if (t.closest('a[href]') && panel.contains(t)) {
        closeMenu(false);
      }
    });

    function onQueryChange() {
      if (!mq.matches && open) closeMenu(false);
      else render();
    }
    if (mq.addEventListener) mq.addEventListener('change', onQueryChange);
    else if (mq.addListener) mq.addListener(onQueryChange);

    // Back/forward cache can restore the page with the menu open.
    window.addEventListener('pageshow', function (e) {
      if (e.persisted && open) closeMenu(false);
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

    function apply() {
      var visible = !formVisible && !menuOpen;
      var next = visible ? 'visible' : 'hidden';
      if (next === state) return;
      state = next;
      bar.setAttribute('data-state', next);
      setHidden(bar, !visible);
      root.style.setProperty('--reserve-bar-h', visible ? Math.ceil(bar.getBoundingClientRect().height) + 'px' : '0px');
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
    initMenu();
    initReserveBar();
  });
})();
