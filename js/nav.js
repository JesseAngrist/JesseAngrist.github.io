// The top bar is the near edge of a compass. You stand at its centre and face
// the page you are on. The other pages lie around the horizon in a circle, so
// there is no first or last, and going to one turns the horizon until you face
// it. The card swings and settles the way a real one does. It can also be
// turned by hand, to look around without going anywhere.
(() => {
  const nav = document.querySelector("nav");
  const links = [...nav.querySelectorAll("a")];
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const PULL = 3.4, DAMP = .74;     // how briskly the card turns, and how soon it settles
  const LEAN = 9;                   // how far it leans toward a page under the cursor

  const NS = "http://www.w3.org/2000/svg";
  const make = (tag, props, ...kids) => {
    const e = document.createElementNS(NS, tag);
    for (const k in props) e.setAttribute(k, props[k]);
    e.append(...kids); return e;
  };
  // The rose: each point is half ink, half the light of the painting.
  const points = [];
  for (let i = 0; i < 8; i++) {
    const long = i % 2 ? 9 : 17, w = i % 2 ? 2.6 : 3.6, turn = `rotate(${i * 45})`;
    const pair = [make("path", { class: "lit", transform: turn, d: `M0 0V${-long}L${-w} ${-w}Z` }), make("path", { class: "ink", transform: turn, d: `M0 0V${-long}L${w} ${-w}Z` })];
    if (i % 2) points.unshift(...pair); else points.push(...pair);
  }
  const rim = make("path", { id: "rim" }), inner = make("path", { id: "rim-inner" });
  const ticks = make("path", { id: "rim-ticks" }), course = make("path", { id: "course" });
  const lit = make("path", { id: "marks-lit" }), ink = make("path", { id: "marks-ink" });
  const rose = make("g", { id: "rose" }, ...points, make("circle", { id: "rose-heart", r: 2.6 }));
  const halo = make("circle", { id: "rose-halo", r: 21 });
  const svg = make("svg", { id: "compass", "aria-hidden": "true" }, inner, rim, ticks, lit, ink, course, halo, rose);
  nav.before(svg);
  nav.classList.add("compass");

  const mod = (a, b) => ((a % b) + b) % b;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

  // The horizon, seen as a shallow arc. x is measured from straight ahead.
  let W = 0, top = 0, sag = 0, drop = 0, depth = 0;
  const height = (x) => top + sag * (x / (W / 2)) ** 2;
  const slope = (x) => Math.atan(8 * sag * x / (W * W));

  // Along the card, in pixels: where each page is, and the length all the way round.
  let spots = [], wide = [], gap = 0, round = 1;
  // Where the card is turned to, how fast, and where it is headed.
  let facing = 0, speed = 0, goal = 0, free = false;
  // Directly behind you the circle closes. Pages fade across that seam. It rests
  // between two pages, so none is ever hidden there.
  let seam = 0, rest = 0;
  let tilt = 0, whirl = 0, upright = 0;                       // the same three for the rose
  let hover = null, reach = 0, running = false, last = 0;

  const current = () => Math.max(0, links.findIndex((a) => a.hasAttribute("aria-current")));
  const nearest = (spot) => facing + mod(spot - facing + round / 2, round) - round / 2;
  const behind = (i) => {
    let best = 0, off = Infinity;
    links.forEach((_, k) => {
      const next = (k + 1) % links.length;
      const middle = spots[k] + wide[k] / 2 + gap / 2, from = mod(middle - spots[i], round);
      if (next !== i && k !== i && Math.abs(from - round / 2) < off) { off = Math.abs(from - round / 2); best = from; }
    });
    return best || round / 2;
  };
  const ahead = (i) => mod(spots[i] - facing - seam, round) + seam - round;    // from straight ahead

  function place() {
    const size = (g) => {
      gap = g; let x = 0;
      wide.forEach((w, i) => { spots[i] = x; x += w / 2 + g + wide[(i + 1) % wide.length] / 2; });
      round = x;
    };
    // The widest gap that still leaves every page in view, whichever one is ahead.
    const fits = () => links.every((_, i) => { const s = behind(i); return s - gap / 2 < W / 2 - edge && round - s - gap / 2 < W / 2 - edge; });
    const edge = W > 720 ? 36 : 10, most = Math.max(28, W * .1), least = W > 720 ? 26 : 18;
    const measure = () => { wide = links.map((a) => a.offsetWidth); };
    nav.classList.remove("many"); measure();
    let g = most;
    for (size(g); g > least && !fits(); size(g)) g -= 2;
    if (!fits()) { nav.classList.add("many"); measure(); size(least); }
    nav.classList.toggle("turns", !fits());
  }

  function draw() {
    let lits = "", inks = "", small = "";
    const dot = (x, y) => `${x.toFixed(1)} ${y.toFixed(1)}`;
    // From a point on the rim at x, go along it and away from the centre.
    const on = (x) => { const s = slope(x), c = Math.cos(s), n = Math.sin(s), y = height(x) + 0; return (a, b) => dot(W / 2 + x + a * c + b * n, y + a * n - b * c); };
    links.forEach((a, i) => {
      const x = ahead(i), u = mod(spots[i] - facing - seam, round);
      const show = smooth((Math.min(u, round - u) - wide[i] / 2) / (gap * .4));
      a.style.translate = `${(W / 2 + x - wide[i] / 2).toFixed(2)}px ${(height(x) + drop).toFixed(2)}px`;
      a.style.rotate = `${slope(x).toFixed(4)}rad`;
      a.style.opacity = show.toFixed(3);
      a.style.pointerEvents = show < .3 ? "none" : "";
      if (Math.abs(x) > W / 2 + 40) return;
      // A compass point for each page, folded away as the rose reaches it.
      const s = show * smooth((Math.abs(x) - 14) / 22), k = (links[i].classList.contains("under") ? 6 : 10) * s, w = 2.7 * s, p = on(x);
      if (s > .02) { lits += `M${p(0, k)}L${p(-w, 0)}L${p(0, -k)}Z`; inks += `M${p(0, k)}L${p(w, 0)}L${p(0, -k)}Z`; }
    });
    // Degrees: they belong to the card, so they turn with it.
    const n = Math.round(round / 9 / links.length) * links.length;
    for (let k = 0; k < n; k++) {
      const x = mod(k * round / n - facing + round / 2, round) - round / 2;
      for (const far of [x - round, x, x + round]) {          // the rim runs on past the last page
        if (Math.abs(far) > W / 2 || Math.abs(far) < 22) continue;
        const p = on(far); small += `M${p(0, 0)}L${p(0, k % 5 ? -3 : -5.5)}`;
      }
    }
    lit.setAttribute("d", lits); ink.setAttribute("d", inks); ticks.setAttribute("d", small);
    halo.setAttribute("transform", `translate(${W / 2} ${top})`);
    rose.setAttribute("transform", `translate(${W / 2} ${top}) rotate(${tilt.toFixed(2)})`);
    // The way from where you face to the page you are considering.
    let way = "";
    if (reach > .01 && hover) {
      const to = ahead(links.indexOf(hover)) * reach;
      for (let k = 0; k <= 24; k++) way += `${k ? "L" : "M"}${on(to * k / 24)(0, 0)}`;
    }
    course.setAttribute("d", way);
    dispatchEvent(new Event("turned"));                       // js/light.js shades the words where they are
  }

  function step(time) {
    const dt = clamp((time - last) / 1000, .001, .25); last = time;
    const lean = hover && !free && !calm.matches ? Math.sign(ahead(links.indexOf(hover))) * LEAN * (Math.abs(ahead(links.indexOf(hover))) > 20) : 0;
    if (dragging) { /* the hand has it */ }
    else if (free) { facing += speed * dt; tilt -= speed * dt * .3; speed *= Math.exp(-2.6 * dt); }
    else {
      const n = Math.ceil(dt / .004), d = dt / n;              // small steps keep the swing true
      for (let k = 0; k < n; k++) {
        speed += (PULL * PULL * (goal + lean - facing) - 2 * DAMP * PULL * speed) * d;
        facing += speed * d;
        whirl += (PULL * PULL * (upright - lean * .8 - tilt) - 2 * DAMP * PULL * whirl) * d;
        tilt += whirl * d;
      }
    }
    // A lean moves the card a little, but not the place where it closes.
    const close = free ? round / 2 : rest + clamp(goal - facing, -LEAN * 1.5, LEAN * 1.5);
    seam += (close - seam) * (1 - Math.exp(-4 * dt));
    reach += ((hover ? 1 : 0) - reach) * (1 - Math.exp(-9 * dt));
    if (!hover) reach = 0;
    const still = Math.abs(speed) < .4 && (free || Math.abs(goal + lean - facing) + Math.abs(upright - lean * .8 - tilt) + Math.abs(whirl) < .1) && Math.abs(close - seam) < .3 && (!hover || reach > .995);
    if (still && !dragging) { speed = 0; whirl = 0; if (!free) { facing = goal + lean; tilt = upright - lean * .8; seam = rest - lean; } running = false; }
    draw();
    if (running) requestAnimationFrame(step);
  }
  function run() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(step); } }

  function face(i, instant = calm.matches) {
    free = false; goal = nearest(spots[i]); rest = behind(i);
    const way = facing - goal;
    // The rose makes a quarter turn or more on the way, and comes to rest upright.
    upright = 90 * Math.round(tilt / 90);
    if (Math.abs(way) > 40) upright += 90 * Math.max(1, Math.round(Math.abs(way) / 260)) * Math.sign(way);
    if (instant) { facing = goal; speed = whirl = 0; tilt = upright; seam = rest; if (hover) reach = 1; draw(); } else run();
  }

  // -------------------------------------------------------------- by hand

  let dragging = null, moved = false;
  nav.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    dragging = { id: e.pointerId, x: e.clientX, from: facing, at: e.clientX, time: e.timeStamp }; moved = false;
  });
  addEventListener("pointermove", (e) => {
    if (!dragging || e.pointerId !== dragging.id) return;
    if (!moved && Math.abs(e.clientX - dragging.x) < 6) return;
    if (!moved) { moved = true; free = true; hover = null; speed = 0; nav.classList.add("held"); run(); }
    const dt = Math.max(1, e.timeStamp - dragging.time) / 1000;
    speed = speed * .6 + .4 * (dragging.at - e.clientX) / dt;
    dragging.at = e.clientX; dragging.time = e.timeStamp;
    const to = dragging.from + dragging.x - e.clientX;
    tilt -= (to - facing) * .3; facing = to;
  });
  const drop_ = (e) => {
    if (!dragging || e.pointerId !== dragging.id) return;
    if (e.timeStamp - dragging.time > 90) speed = 0;
    dragging = null; nav.classList.remove("held");
    if (moved) { if (calm.matches) speed = 0; run(); }
  };
  addEventListener("pointerup", drop_); addEventListener("pointercancel", drop_);
  // Letting go over a word is not a click on it.
  nav.addEventListener("click", (e) => { if (moved && e.detail) { e.preventDefault(); e.stopPropagation(); } moved = false; }, true);
  nav.addEventListener("dragstart", (e) => e.preventDefault());
  nav.addEventListener("wheel", (e) => {
    e.preventDefault();
    free = true; hover = null; speed = 0;
    const by = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    facing += by; tilt -= by * .3;
    run();
  }, { passive: false });

  for (const a of links) {
    const i = links.indexOf(a), consider = () => { hover = i === current() && !free ? null : a; reach = 0; run(); };
    const leave = () => { if (hover === a) hover = null; run(); };
    a.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse" && !dragging) consider(); });
    a.addEventListener("pointerleave", leave);
    // From the keyboard, turn far enough to see a page that is out of view.
    a.addEventListener("focus", () => {
      if (!a.matches(":focus-visible")) return;
      if (Math.abs(ahead(i)) + wide[i] / 2 > W / 2) face(i);
      consider();
    });
    a.addEventListener("blur", () => { leave(); if (!free && goal !== nearest(spots[current()])) face(current()); });
  }
  new MutationObserver(() => { hover = null; face(current()); }).observe(nav, { subtree: true, attributes: true, attributeFilter: ["aria-current"] });

  function fit() {
    W = innerWidth;
    const big = W > 720;
    top = big ? 21 : 20; sag = clamp(W * .024, 13, 36); drop = big ? 9 : 8; depth = big ? 50 : 44;
    place();
    svg.setAttribute("viewBox", `0 0 ${W} 120`);
    const arc = (y) => `M0 ${y + sag}Q${W / 2} ${y - sag} ${W} ${y + sag}`;
    rim.setAttribute("d", arc(top)); inner.setAttribute("d", arc(top + depth));
    face(current(), true);
  }
  addEventListener("resize", fit);
  document.fonts?.ready.then(fit);
  fit();
})();
