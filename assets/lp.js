// Advances the hero's REC clock (minutes:seconds, like the app's timer). Static when the viewer prefers reduced motion.
(function () {
  var clock = document.querySelector("[data-rec-clock]");
  if (!clock || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var parts = clock.textContent.split(":");
  var seconds = Number(parts[0]) * 60 + Number(parts[1]);
  setInterval(function () {
    seconds += 1;
    var s = seconds % 60;
    clock.textContent = Math.floor(seconds / 60) + ":" + (s < 10 ? "0" : "") + s;
  }, 1000);
})();

// Carries the mark in ?from= into the store links, so a post or QR that links to this page is counted apart from the page itself.
// Marks and their rules: hiralin/damareco-promotion docs/links.md. Checked by `node _check/from.js`.
(function () {
  var from = new URLSearchParams(location.search).get("from");
  if (!from || from.length > 30 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(from)) return;
  var source = from.split("-")[0];
  document.querySelectorAll("a.badge").forEach(function (a) {
    a.setAttribute("href", a.getAttribute("href")
      .replace(/([?&]ct=)[^&]*/, "$1" + from)
      .replace(/(utm_source%3D)[^%&]*/, "$1" + source)
      .replace(/(utm_campaign%3D)[^%&]*/, "$1" + from));
  });
})();

// How it works: swaps the static tape and steps for the three.js guide. The HTML stays as it is when any condition fails.
(function () {
  var section = document.getElementById("how");
  if (!section || !section.querySelector(".guide")) return;
  var motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (motion.matches || !("IntersectionObserver" in window)) return;
  try {
    var gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return;
    var lose = gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();
  } catch (e) { return; }

  // The static tape and steps stay until the stage is ready; .guide already holds the rest of the height, so the swap moves nothing
  // and in-page links below land where they aim. Meanwhile the steps stick on screen (lp.css) so the reserved height is not blank.
  var tape = section.querySelector(".tape"), before = tape.previousElementSibling, steps = section.querySelector(".steps");
  var reserve = function () {
    if (section.classList.contains("guide-ready")) return;
    // Measured from the tape, because a stuck .steps reports where it is drawn, not where it sits.
    var bottom = tape.offsetTop + tape.offsetHeight + parseFloat(getComputedStyle(steps).marginTop) + steps.offsetHeight;
    section.style.setProperty("--guide-static", bottom - before.offsetTop - before.offsetHeight + "px");
    // Centered when the list fits the screen; otherwise its end stays 24px above the bottom edge.
    var room = window.innerHeight - steps.offsetHeight;
    section.style.setProperty("--steps-top", (room >= 48 ? room / 2 : room - 24) + "px");
  };
  reserve();
  window.addEventListener("resize", reserve, { passive: true });
  // A fallback removes the reserved height; a reader already below the section keeps their place.
  var next = section.nextElementSibling;
  var keepPlace = function (change) {
    var past = next && section.getBoundingClientRect().bottom <= 0, top = past ? next.getBoundingClientRect().top : 0;
    change();
    if (past) window.scrollBy(0, next.getBoundingClientRect().top - top);
  };
  section.classList.add("guide-on");

  var stage = null;
  var off = function () {
    keepPlace(function () { section.classList.remove("guide-on", "guide-ready"); });
    if (stage) stage.stop();
    stage = null;
  };
  motion.addEventListener("change", function (e) { if (e.matches) off(); });

  var watch = function () {
    var seen = new IntersectionObserver(function (entries) {
      if (!entries.some(function (e) { return e.isIntersecting; })) return;
      seen.disconnect();
      if (!section.classList.contains("guide-on")) return;
      import("./guide.js").then(function (m) { return m.start(section, off); }).then(function (started) {
        if (!started) return;
        stage = started;
        section.classList.add("guide-ready");
      }).catch(off);
    }, { rootMargin: "800px 0px" });
    seen.observe(section);
  };
  // three.js waits for the first scroll, so it never competes with the hero's LCP and stays unloaded for anyone who doesn't scroll.
  if (window.scrollY > 0) watch();
  else window.addEventListener("scroll", watch, { once: true, passive: true });
})();
