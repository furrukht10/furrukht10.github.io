// Terminal typing intro + scroll reveals. Content is fully readable without JS;
// these only add motion, and are skipped when the visitor prefers reduced motion.
(function () {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var root = document.documentElement;

  document.getElementById('year').textContent = new Date().getFullYear();

  // ---- Scroll reveals -------------------------------------------------------
  var reveals = document.querySelectorAll('.reveal');
  if (!reduce && 'IntersectionObserver' in window) {
    root.classList.add('has-reveal');
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add('is-in');
          io.unobserve(e.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveals.forEach(function (el) { io.observe(el); });
  }

  // ---- Active nav link -------------------------------------------------------
  var links = {};
  document.querySelectorAll('.nav__links a[href^="#"]').forEach(function (a) {
    links[a.getAttribute('href').slice(1)] = a;
  });
  if ('IntersectionObserver' in window) {
    var navIo = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var a = links[e.target.id];
        if (a) a.classList.toggle('is-active', e.isIntersecting);
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(links).forEach(function (id) {
      var s = document.getElementById(id);
      if (s) navIo.observe(s);
    });
  }

  // Nav gets a backdrop once you scroll past the top.
  var nav = document.querySelector('.nav');
  function onScroll() { nav.classList.toggle('is-scrolled', window.scrollY > 20); }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // ---- Typing intro ----------------------------------------------------------
  if (reduce) return;
  var term = document.querySelector('.hero__term');
  var cmds = term.querySelectorAll('.cmd[data-type]');
  var lines = Array.prototype.slice.call(term.querySelectorAll('.reveal-line'));
  root.classList.add('is-typing');
  cmds.forEach(function (c) { c.textContent = ''; });

  function type(el, text, done) {
    var i = 0;
    el.classList.add('is-active');
    (function step() {
      el.textContent = text.slice(0, ++i);
      if (i < text.length) setTimeout(step, 45 + Math.random() * 55);
      else { el.classList.remove('is-active'); setTimeout(done, 220); }
    })();
  }
  function show(el) { el.classList.add('is-shown'); }

  // Sequence: type whoami → name; type cat highlights.txt → tagline, highlights, actions, prompt.
  setTimeout(function () {
    type(cmds[0], cmds[0].getAttribute('data-type'), function () {
      show(lines[0]);
      show(lines[1]);
      setTimeout(function () {
        type(cmds[1], cmds[1].getAttribute('data-type'), function () {
          lines.slice(2).forEach(function (l, i) { setTimeout(function () { show(l); }, i * 140); });
          setTimeout(function () { root.classList.remove('is-typing'); }, 900);
        });
      }, 250);
    });
  }, 350);
})();
