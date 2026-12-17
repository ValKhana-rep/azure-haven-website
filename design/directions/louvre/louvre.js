/* Azure Haven, direction LOUVRE. Classic deferred script, no modules, works from file://. */
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function setAngle(win, deg) { win.style.setProperty('--angle', deg + 'deg'); }

  /* Hero: the one orchestrated moment. Shutters start closed and open to the morning. */
  var hero = document.querySelector('.hero__window');
  if (hero) {
    var open = hero.getAttribute('data-angle');
    if (reduce) { setAngle(hero, open); }
    else {
      setAngle(hero, 2);
      requestAnimationFrame(function () { requestAnimationFrame(function () {
        setTimeout(function () { setAngle(hero, open); }, 250);
      }); });
    }
  }

  /* A day at the Haven: tabs choose the hour, the shutters follow the sun. */
  var day = document.querySelector('.day');
  if (day) {
    var tabs = Array.prototype.slice.call(day.querySelectorAll('[role="tab"]'));
    var panels = tabs.map(function (t) { return document.getElementById(t.getAttribute('aria-controls')); });
    var win = day.querySelector('.day__window');
    var imgs = Array.prototype.slice.call(win.querySelectorAll('.window__img'));

    function select(i, focus) {
      tabs.forEach(function (t, j) {
        var on = i === j;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        panels[j].hidden = !on;
      });
      imgs.forEach(function (im) { im.classList.toggle('is-on', +im.getAttribute('data-for') === i); });
      setAngle(win, tabs[i].getAttribute('data-angle'));
      day.setAttribute('data-hour', String(i));
      if (focus) {
        tabs[i].focus();
        tabs[i].scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
      }
    }

    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { select(i, false); t.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduce ? 'auto' : 'smooth' }); });
      t.addEventListener('keydown', function (e) {
        var k = e.key, n = tabs.length, to = null;
        if (k === 'ArrowDown' || k === 'ArrowRight') to = (i + 1) % n;
        else if (k === 'ArrowUp' || k === 'ArrowLeft') to = (i - 1 + n) % n;
        else if (k === 'Home') to = 0;
        else if (k === 'End') to = n - 1;
        if (to !== null) { e.preventDefault(); select(to, true); }
      });
    });
    select(0, false);
  }

  /* Stays: open a row like a slat. */
  Array.prototype.forEach.call(document.querySelectorAll('.stay__toggle'), function (b) {
    b.addEventListener('click', function () {
      var row = b.closest('.stay');
      var open = b.getAttribute('aria-expanded') !== 'true';
      b.setAttribute('aria-expanded', open ? 'true' : 'false');
      row.classList.toggle('is-open', open);
    });
  });

  /* Small-screen menu */
  var mb = document.querySelector('.menu-btn'), nav = document.getElementById('primary-nav');
  if (mb && nav) {
    mb.addEventListener('click', function () {
      var open = mb.getAttribute('aria-expanded') !== 'true';
      mb.setAttribute('aria-expanded', open ? 'true' : 'false');
      nav.classList.toggle('is-open', open);
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) { mb.setAttribute('aria-expanded', 'false'); nav.classList.remove('is-open'); }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) { mb.setAttribute('aria-expanded', 'false'); nav.classList.remove('is-open'); mb.focus(); }
    });
  }
})();
