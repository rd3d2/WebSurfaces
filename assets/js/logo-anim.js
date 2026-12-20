/* Web Surfaces logo animation.
   Static mark normally. Plays the 10-second animation on click,
   and automatically every 30 seconds unless the visitor prefers
   reduced motion. The animation file is fetched once as a blob,
   so repeats restart cleanly without re-downloading.

   Local files: fetch() is blocked under file://, so when the page
   is opened from disk (or the fetch fails for any other reason)
   the animation is played by swapping the img src directly.
   No cache-busting query string under file:// - some browsers
   treat it as part of the filename and fail to find the file.
   Returning to the static mark between plays means the next
   swap is a real src change, so the animation restarts. */
(function () {
  "use strict";
  var DURATION = 10000; /* ms, matches the animation */
  var INTERVAL = 30000; /* ms between automatic plays */
  var imgs = Array.prototype.slice.call(
    document.querySelectorAll("img[data-logo-anim]"));
  if (!imgs.length) return;

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  var isFile = window.location.protocol === "file:";
  var blob = null;      /* fetched animation, webp preferred */
  var loading = null;   /* in-flight fetch promise */
  var direct = isFile;  /* play by src swap, not blob */
  var playing = false;
  var timer = null;
  var heroVisible = true;

  function load() {
    if (direct) return Promise.resolve(null);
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
        return fetch(gif).then(function (r) {
          if (!r.ok) throw new Error(r.status);
          return r.blob();
        });
      })
      .then(function (b) { blob = b; return b; })
      .catch(function () {
        /* Fetch unavailable (file://, offline, blocked):
           fall back to direct src swaps from now on. */
        loading = null;
        direct = true;
        return null;
      });
    return loading;
  }

  function restoreStatic() {
    imgs.forEach(function (img) {
      img.onerror = null;
      img.src = img.getAttribute("data-logo-static");
    });
    playing = false;
  }

  /* Direct src swap: webp first, gif if the browser cannot
     decode it, static again after the animation duration. */
  function playDirect() {
    playing = true;
    var triedGif = false;
    var done = setTimeout(restoreStatic, DURATION);
    /* Error handling on the first mark only: both marks load
       the same file, and a single handler avoids the second
       mark's stale webp error being read as a gif failure. */
    imgs[0].onerror = function () {
      if (triedGif) {
        /* Neither format loads: give up quietly. */
        clearTimeout(done);
        restoreStatic();
        return;
      }
      triedGif = true;
      imgs.forEach(function (i) {
        i.src = i.getAttribute("data-logo-anim-gif") +
          (isFile ? "" : "?t=" + Date.now());
      });
    };
    imgs.forEach(function (img) {
      img.src = img.getAttribute("data-logo-anim-webp") +
        (isFile ? "" : "?t=" + Date.now());
    });
  }

  function play() {
    if (playing) return;
    if (direct) { playDirect(); return; }
    load().then(function (b) {
      if (playing) return;
      if (!b) { playDirect(); return; }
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
        restoreStatic();
        URL.revokeObjectURL(url);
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
     until they click, and under file:// where fetch cannot
     work and the local file loads instantly on swap anyway. */
  if (!reduced.matches && !isFile) {
    if ("requestIdleCallback" in window) {
      requestIdleCallback(function () { load(); }, { timeout: 4000 });
    } else {
      setTimeout(load, 2000);
    }
  }
  schedule();
})();
