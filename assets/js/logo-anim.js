/* Web Surfaces logo animation.
   Static mark normally. Plays the 10-second animation on click,
   and automatically every 30 seconds unless the visitor prefers
   reduced motion. The animation file is fetched once as a blob,
   so repeats restart cleanly without re-downloading. */
(function () {
  "use strict";
  var DURATION = 10000; /* ms, matches the animation */
  var INTERVAL = 30000; /* ms between automatic plays */
  var imgs = Array.prototype.slice.call(
    document.querySelectorAll("img[data-logo-anim]"));
  if (!imgs.length) return;

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  var blob = null;      /* fetched animation, webp preferred */
  var loading = null;   /* in-flight fetch promise */
  var playing = false;
  var timer = null;
  var heroVisible = true;

  function load() {
    if (blob) return Promise.resolve(blob);
    if (loading) return loading;
    var webp = imgs[0].getAttribute("data-logo-anim-webp");
    var gif = imgs[0].getAttribute("data-logo-anim-gif");
    loading = fetch(webp)
      .then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.blob();
      })
      .catch(function () {
        return fetch(gif).then(function (r) { return r.blob(); });
      })
      .then(function (b) { blob = b; return b; })
      .catch(function () { loading = null; return null; });
    return loading;
  }

  function play() {
    if (playing) return;
    load().then(function (b) {
      if (!b || playing) return;
      playing = true;
      var url = URL.createObjectURL(b);
      var failed = false;
      imgs.forEach(function (img) {
        img.onerror = function () {
          /* Browser cannot decode this format: fall back to the GIF. */
          if (failed) return;
          failed = true;
          blob = null;
          imgs.forEach(function (i) {
            i.src = i.getAttribute("data-logo-anim-gif") +
              "?t=" + Date.now();
          });
        };
        img.src = url;
      });
      setTimeout(function () {
        imgs.forEach(function (img) {
          img.onerror = null;
          img.src = img.getAttribute("data-logo-static");
        });
        URL.revokeObjectURL(url);
        playing = false;
      }, DURATION);
    });
  }

  function schedule() {
    clearInterval(timer);
    if (reduced.matches) return; /* no automatic motion */
    timer = setInterval(function () {
      if (!document.hidden && heroVisible) play();
    }, INTERVAL);
  }

  /* Click (or Enter/Space) on the hero mark plays it and resets
     the 30-second clock so plays never overlap. */
  imgs.forEach(function (img) {
    if (!img.hasAttribute("data-logo-click")) return;
    img.addEventListener("click", function () { play(); schedule(); });
    img.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        play();
        schedule();
      }
    });
  });

  /* Only auto-play while the hero mark is on screen. */
  var hero = document.querySelector("img[data-logo-click]");
  if (hero && "IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      heroVisible = entries[0].isIntersecting;
    }).observe(hero);
  }

  if (reduced.addEventListener) {
    reduced.addEventListener("change", schedule);
  }

  /* Preload once the page has settled, ready for click or the
     first automatic play. Skipped for reduced-motion visitors
     until they click. */
  if (!reduced.matches) {
    if ("requestIdleCallback" in window) {
      requestIdleCallback(function () { load(); }, { timeout: 4000 });
    } else {
      setTimeout(load, 2000);
    }
  }
  schedule();
})();
