// The top bar is the path of the sun: one shallow arc from edge to edge, with
// the pages set along it. A small sun rides the arc and rests over the page you
// are on. Any number of pages fits: they space themselves out, shrink a little
// when there are many, and past that the arc turns like a dial as you scroll.
(() => {
  const nav = document.querySelector("nav");
  const links = [...nav.querySelectorAll("a")];
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const RIDE = 1700;                                     // milliseconds

  const NS = "http://www.w3.org/2000/svg";
  const make = (tag, id) => { const e = document.createElementNS(NS, tag); e.id = id; return e; };
  const svg = make("svg", "arc");
  svg.setAttribute("aria-hidden", "true");
  const line = make("path", "arc-line"), marks = make("path", "arc-marks");
  const ring = make("circle", "arc-ring"), sun = make("g", "arc-sun");
  sun.append(make("circle", "arc-halo"), make("circle", "arc-disc"));
  svg.append(line, marks, ring, sun);
  nav.before(svg);

  // Height and slope of the arc at x.
  let width = 0, top = 0, sag = 0, drop = 0;
  const across = (x) => (x - width / 2) / (width / 2);
  const height = (x) => top + sag * across(x) ** 2;
  const slope = (x) => Math.atan(4 * sag * across(x) / width);
  const at = (a) => a.offsetLeft + a.offsetWidth / 2 - nav.scrollLeft;
  const current = () => links.find((a) => a.hasAttribute("aria-current"));

  let place = null;            // where the sun is, as a position among the links
  let ride = null, hover = null;

  // The sun moves from word to word, so it stays right while the dial turns.
  function where(p) {
    const i = Math.min(links.length - 1, Math.floor(p)), j = Math.min(links.length - 1, i + 1);
    return at(links[i]) + (at(links[j]) - at(links[i])) * (p - i);
  }

  function draw() {
    for (const a of links) {
      const x = at(a);
      a.style.translate = `0 ${(height(x) + drop).toFixed(2)}px`;
      a.style.rotate = `${slope(x).toFixed(4)}rad`;
    }
    // A tall mark over each page, small ones between, as on a sundial.
    let d = "";
    const mark = (x, size) => {
      if (x < 0 || x > width) return;
      const y = height(x), s = slope(x);
      d += `M${x.toFixed(1)} ${y.toFixed(1)}l${(-Math.sin(s) * size).toFixed(1)} ${(Math.cos(s) * size).toFixed(1)}`;
    };
    links.forEach((a, i) => {
      const x = at(a), next = links[i + 1] && at(links[i + 1]);
      mark(x, a.classList.contains("under") ? 5 : 8);
      const parts = next && Math.max(2, Math.round((next - x) / 28));
      for (let k = 1; k < parts; k++) mark(x + (next - x) * k / parts, 3);
    });
    marks.setAttribute("d", d);
    if (place !== null) { const x = where(place); sun.setAttribute("transform", `translate(${x} ${height(x)})`); }
    if (hover) { const x = at(hover); ring.setAttribute("transform", `translate(${x} ${height(x)})`); }
    ring.classList.toggle("on", !!hover && hover !== current());
  }

  function layout() {
    width = innerWidth;
    nav.classList.remove("many");
    if (nav.scrollWidth > nav.clientWidth + 1) nav.classList.add("many");
    nav.classList.toggle("turns", nav.scrollWidth > nav.clientWidth + 1);
    const wide = width > 720;
    top = wide ? 16 : 14; sag = Math.min(30, Math.max(12, width * .022)); drop = wide ? 5 : 3;
    svg.setAttribute("viewBox", `0 0 ${width} 120`);
    line.setAttribute("d", `M0 ${top + sag}Q${width / 2} ${top - sag} ${width} ${top + sag}`);
    draw();
  }

  const centre = (a) => a.offsetLeft + a.offsetWidth / 2 - width / 2;
  const ease = (t) => t * t * (3 - 2 * t);
  function go(instant) {
    const to = links.indexOf(current());
    if (to < 0) return;
    if (instant || calm.matches || place === null) { place = to; ride = null; nav.scrollLeft = centre(links[to]); draw(); return; }
    ride = { from: place, to, scroll: nav.scrollLeft, start: null };
    requestAnimationFrame(step);
  }
  function step(time) {
    if (!ride) return;
    ride.start ??= time;
    const t = Math.min(1, (time - ride.start) / RIDE), e = ease(t);
    place = ride.from + (ride.to - ride.from) * e;
    if (!ride.free) nav.scrollLeft = ride.scroll + (centre(links[ride.to]) - ride.scroll) * e;
    draw();
    if (t < 1) requestAnimationFrame(step); else ride = null;
  }

  for (const a of links) {
    a.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { hover = a; draw(); } });
    a.addEventListener("pointerleave", () => { hover = null; draw(); });
    a.addEventListener("focus", () => { if (a.matches(":focus-visible")) { hover = a; draw(); } });
    a.addEventListener("blur", () => { hover = null; draw(); });
  }
  nav.addEventListener("scroll", draw, { passive: true });
  nav.addEventListener("pointerdown", () => { if (ride) ride.free = true; });
  // A plain mouse wheel turns the dial too.
  nav.addEventListener("wheel", (e) => {
    if (!nav.classList.contains("turns") || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault(); if (ride) ride.free = true;
    nav.scrollLeft += e.deltaY;
  }, { passive: false });
  new MutationObserver(() => go()).observe(nav, { subtree: true, attributes: true, attributeFilter: ["aria-current"] });
  const fit = () => { layout(); go(true); };
  addEventListener("resize", fit);
  document.fonts?.ready.then(fit);
  fit();
})();
