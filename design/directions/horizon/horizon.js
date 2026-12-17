/* Azure Haven, direction HORIZON. Classic deferred script, no modules, works from file://. */
(function () {
  "use strict";
  var root = document.documentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ---------- 1. The header takes the sky of whatever frame is beneath it ---------- */
  var BAR = {
    dawn: ['#e6d6d6', '#08324a'], noon: ['#d3e3ea', '#08324a'], afternoon: ['#dfddd4', '#08324a'],
    dusk: ['#1a2840', '#eef0ed'], night: ['#0a1726', '#e7ecee']
  };
  var day = document.getElementById('day'), dayBar = ['#e3cfd2', '#08324a'];
  var frames = Array.prototype.slice.call(document.querySelectorAll('[data-bar]'));
  var lastBar = '';
  function paint() {
    var probe = 40, bar = BAR.dawn;
    for (var i = 0; i < frames.length; i++) {
      var r = frames[i].getBoundingClientRect();
      if (r.top <= probe && r.bottom > probe) { var k = frames[i].getAttribute('data-bar'); bar = k === 'day' ? dayBar : BAR[k]; break; }
    }
    var key = bar.join();
    if (key !== lastBar) {
      lastBar = key;
      root.style.setProperty('--bar-bg', bar[0]);
      root.style.setProperty('--bar-ink', bar[1]);
    }
  }
  var ticking = false;
  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; requestAnimationFrame(function () { ticking = false; paint(); }); }
  }, { passive: true });
  window.addEventListener('resize', paint);

  /* ---------- 2. A day at the Haven ---------- */
  var H = [
    { st: "#e3cfd2", sl: "#f8dcc0", et: "#b4d4d0", el: "#9cc2c3", ink: "#08324a", sun: "#fff0d4", x: 10, y: 0,   g: .7 },
    { st: "#cfe1ea", sl: "#f1efe4", et: "#a8d2d1", el: "#90c0c4", ink: "#08324a", sun: "#fffaf0", x: 20, y: 38,  g: .4 },
    { st: "#bcd9e8", sl: "#e9f2f3", et: "#98cdd2", el: "#80b8c1", ink: "#062c42", sun: "#ffffff", x: 32, y: 70,  g: .25 },
    { st: "#b5d6e9", sl: "#e6f1f4", et: "#8fc9d0", el: "#79b3bf", ink: "#062c42", sun: "#ffffff", x: 43, y: 78,  g: .2 },
    { st: "#c9dce4", sl: "#f1ecdf", et: "#9fcacb", el: "#86b4b9", ink: "#08324a", sun: "#fff6e2", x: 53, y: 56,  g: .35 },
    { st: "#d9c3bd", sl: "#f3c9a0", et: "#a9c0c1", el: "#91aeb5", ink: "#08324a", sun: "#ffd7a3", x: 62, y: 13,  g: .75 },
    { st: "#1f2b47", sl: "#4a4660", et: "#1c3550", el: "#10263b", ink: "#eef0ed", sun: "#f0a57a", x: 68, y: -14, g: .25 },
    { st: "#07121e", sl: "#0f2133", et: "#0b2131", el: "#06141f", ink: "#e7ecee", sun: "#e7ecee", x: 70, y: -40, g: 0 }
  ];
  var tabs = Array.prototype.slice.call(document.querySelectorAll(".hours [role=tab]"));
  var panels = Array.prototype.slice.call(document.querySelectorAll(".panel"));
  var photos = Array.prototype.slice.call(document.querySelectorAll(".day-photos img"));
  var sun = day.querySelector(".sun"), moon = day.querySelector(".moon"), glint = day.querySelector(".glint");

  function select(i, focus) {
    var h = H[i], ds = day.style;
    tabs.forEach(function (t, j) {
      var on = j === i;
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.tabIndex = on ? 0 : -1;
    });
    panels.forEach(function (p, j) { p.hidden = j !== i; });
    photos.forEach(function (im) { im.style.opacity = +im.getAttribute("data-for") === i ? 1 : 0; });
    ds.setProperty("--d-sky-top", h.st); ds.setProperty("--d-sky-low", h.sl);
    ds.setProperty("--d-sea-top", h.et); ds.setProperty("--d-sea-low", h.el);
    ds.setProperty("--d-ink", h.ink); ds.setProperty("--d-sun", h.sun);
    sun.style.setProperty("--sx", h.x + "%"); sun.style.setProperty("--sy", h.y + "%");
    glint.style.setProperty("--gx", h.x + "%"); glint.style.setProperty("--go", h.g);
    moon.style.opacity = i === 7 ? 1 : 0;
    day.setAttribute("data-hour", i);
    dayBar = [h.st, h.ink]; lastBar = ""; paint();
    if (focus) {
      tabs[i].focus();
      tabs[i].scrollIntoView({ block: "nearest", inline: "nearest", behavior: reduce.matches ? "auto" : "smooth" });
    }
  }
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { select(i, false); });
    t.addEventListener("keydown", function (e) {
      var n = null;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") n = (i + 1) % tabs.length;
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") n = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === "Home") n = 0;
      else if (e.key === "End") n = tabs.length - 1;
      if (n !== null) { e.preventDefault(); select(n, true); }
    });
  });
  select(0, false);

  /* ---------- 3. Small-screen menu ---------- */
  var toggle = document.querySelector(".menu-toggle"), nav = document.getElementById("site-nav");
  toggle.addEventListener("click", function () {
    var open = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", open);
    toggle.textContent = open ? "Close" : "Menu";
    nav.classList.toggle("open", open);
  });
  nav.addEventListener("click", function (e) {
    if (e.target.closest("a") && toggle.getAttribute("aria-expanded") === "true") toggle.click();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") { toggle.click(); toggle.focus(); }
  });
})();
