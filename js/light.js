// One canvas draws all the paintings. Each painting has a single point its
// light comes from. Moving between pages carries that point across the screen
// from where it sits in one painting to where it sits in the next.
(() => {
  const ROOT = new URL("../", document.currentScript.src);

  // sun:  the light source, as a fraction of the painting's width and height
  // at:   where on screen the source should sit, if the crop leaves room
  // glow: colour of the light
  // mist: the tint used to lift the painting behind dark text
  // tone: how bright paint must be behind text, how much of its own colour to
  //       keep when lifting it, and how strongly to lift
  // halo: how far the lift reaches around a letter, then fades, in CSS pixels
  // dark: true when the text is dark, so the painting is lifted behind it
  // narrow: what changes on a phone, whose crop cannot hold both moon and fires
  // beam: false when nothing in the painting gives off light, so none follows
  //       the cursor. The sun point still guides the transitions.
  const PAINTINGS = {
    ulysses:            { file: "ulysses.jpg",            sun: [.785, .741], at: [.74, .74], glow: [1, .87, .54], tone: [.225, .6, 1], halo: [3, 5], mist: [1, .92, .74],  dark: true },
    sonzondergang:      { file: "sonzondergang.jpg",      sun: [.4775, .575], at: [.5, .5],  glow: [1, .84, .46], tone: [.28, 0, .94], halo: [5, 9], mist: [1, .92, .74],  dark: true },
    keelmen:            { file: "keelmen.jpg",            sun: [.359, .367], at: [.36, .36],  glow: [.86, .94, 1],  tone: [.225, .6, 1], halo: [3, 5], mist: [.82, .92, 1],  dark: true,
                          narrow: { sun: [.885, .655], at: [.64, .655], glow: [1, .72, .46] } },
    thanatopsis:        { file: "thanatopsis.jpg",        sun: [.123, .478], at: [.12, .48],  glow: [1, .9, .6],    tone: [.225, .6, 1], halo: [3, 5], mist: [1, .92, .74],  dark: true },
    "juan-de-pareja":   { file: "juan-de-pareja.jpg",     sun: [.45, .25],   at: [.45, .36],  glow: [1, .86, .7],   tone: [.225, .6, 1], halo: [3, 5], mist: [1, .92, .74],  dark: false, beam: false },
  };
  const TRAVEL = 2000, DAWN = 1900, FADE = 900, LOOK = 1100;   // milliseconds
  // On a page with several paintings: how long each one stays, how still the
  // visitor must have been before it changes by itself, and how long that takes.
  const STAY = 45000, STILL = 6000, DRIFT = 3800;

  const html = document.documentElement;
  const canvas = document.getElementById("light");
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false });
  if (!gl) return;
  html.classList.add("js");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const nav = document.querySelector("nav");
  const close = document.getElementById("close");
  let main = document.querySelector("main");
  main.classList.add("away");

  // ---------------------------------------------------------------- shader

  const VERT = `#version 300 es
  void main(){ vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1); gl_Position = vec4(p * 4. - 1., 0., 1.); }`;

  const FRAG = `#version 300 es
  precision highp float;
  out vec4 color;
  uniform sampler2D texA, texB, mask, bar;
  uniform float barHigh;
  uniform vec2 res, lightA, lightB, sunA, sunB, perPxA, perPxB, aim;
  uniform float lodA, lodB, blurA, blurB, front, flare, plain;
  uniform vec3 glow, mist, tone;
  uniform float veil, lift, beam, look;

  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
    return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
  }
  float rays(vec2 dir){ return .5*noise(dir*5. + 9.) + .32*noise(dir*15. + 31.) + .18*noise(dir*44. + 77.); }
  vec2 mirror(vec2 u){ return 1. - abs(1. - mod(u, 2.)); }

  // The painting seen from its light source, streaked along the line back to it.
  // Past its edge the painting continues in mirror image, or, when the whole
  // canvas is on show, gives way to a dark wall that catches a little colour.
  vec3 paint(sampler2D t, vec2 d, vec2 sun, vec2 perPx, float lod, float streak, float jit){
    vec2 at = sun + d*perPx;
    vec3 c;
    if (streak < .002) c = textureLod(t, mirror(at), lod).rgb;
    else {
      vec3 sum = vec3(0.); float total = 0.;
      for (int i = 0; i < 22; i++) {
        float k = (float(i) + jit) / 22., w = 1. - .6*k;
        sum += w*textureLod(t, mirror(sun + d*(1. - streak*k)*perPx), lod).rgb; total += w;
      }
      c = sum/total;
    }
    if (look < .001) return c;
    vec2 past = max(abs(at - .5) - .5, 0.)/perPx;
    vec3 wall = vec3(.055, .042, .034) + .1*textureLod(t, clamp(at, 0., 1.), 6.5).rgb*exp(-length(past)*look/(.12*res.y));
    return mix(c, wall, look*smoothstep(0., 1.5, length(past)));
  }

  void main(){
    vec2 p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
    float jit = hash(p*.731);

    // How strongly this pixel sits behind text: first for the page, then for
    // the top bar, both drawn from where the letters really are.
    vec2 m = vec2(texture(mask, p/res).r, p.y < barHigh ? texture(bar, p/vec2(res.x, barHigh)).r : 0.);
    float behind = max(smoothstep(0., .5, m.r)*veil, smoothstep(0., .5, m.g))*(1. - look);

    vec2 dA = p - lightA, dB = p - lightB;
    float reach = length(max(lightB, res - lightB));
    float r = length(dB)/reach;
    vec2 dir = dB/max(length(dB), 1.);
    float ray = rays(dir);

    // The next painting opens outward from the light, along its rays.
    float open = smoothstep(0., .22 + .25*r, front*(.45 + 1.1*ray) - r);
    open = mix(open, front, plain);

    vec3 c = vec3(0.);
    if (open < .999) c = paint(texA, dA, sunA, perPxA, lodA, blurA, jit);
    if (open > .001) c = mix(c, paint(texB, dB, sunB, perPxB, lodB, blurB, jit), open);

    float burst = flare*(exp(-r*5.)*.85 + exp(-r*1.7)*smoothstep(.35, .75, ray)*.75);

    // Light thrown from the source to the cursor. The source is an area, not a
    // point, so the beam gathers gradually. It widens with distance, and as the
    // same light covers more canvas it dims: by width along the beam, by area
    // in the pool where it lands.
    float unit = min(res.x, res.y) + .25*abs(res.x - res.y);
    vec2 to = aim - lightB; float len = max(length(to), 1.); to /= len;
    float along = dot(dB, to), off = abs(dB.x*to.y - dB.y*to.x);
    float pool = unit*.05 + len*.115;
    float wide = mix(unit*.035, pool*.85, clamp(along/len, 0., 1.));
    float shaft = exp(-1.6*off*off/(wide*wide));
    shaft *= smoothstep(-.12*len, .42*len, along)*(1. - smoothstep(len - .2*pool, len + pool, along));
    shaft *= .42*min(1.5, unit*.105/wide);
    vec2 q = p - aim;
    float spot = exp(-1.5*dot(q, q)/(pool*pool))*.2*min(1.6, pow(unit*.105/pool, 2.));
    float shine = .35*(shaft + spot)*beam*(1. - look)*(1. - .6*behind*(1. - lift));

    // It lights the paint, so dark strokes stay dark and the picture shows through.
    vec3 lin = pow(c, vec3(2.2));
    // Highlights ease toward white instead of clipping.
    vec3 gain = 4.*shine*glow;
    lin = (lin + .03*shine*glow)*(1. + gain)/(1. + gain*lin);
    lin = 1. - (1. - min(lin, 1.))*(1. - clamp(burst, 0., 1.)*pow(glow, vec3(2.2)));

    // Behind text only the tones that would swallow the words are moved.
    float lum = dot(lin, vec3(.2126, .7152, .0722));
    // Shade by deepening the paint's own colour, the way a glaze would.
    vec3 deep = pow(lin, vec3(1.3));
    vec3 low = deep/max(dot(deep, vec3(.2126, .7152, .0722)), .0001)*lum*.13/(lum + .13);
    low = mix(lin, low, smoothstep(.02, .09, lum));
    vec3 pale = pow(mist, vec3(2.2));
    pale = mix(pale, min(lin*.82/max(lum, .02), 1.2), tone.y);
    vec3 high = mix(lin, pale, max(tone.x - lum, 0.)/(.82 - tone.x)*tone.z);
    lin = mix(lin, mix(low, high, lift), behind);
    c = pow(lin, vec3(1./2.2));
    color = vec4(c + (jit - .5)/255., 1.);
  }`;

  const program = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(program, s);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(program));
    html.classList.remove("js");
    return;
  }
  gl.useProgram(program);
  const loc = {};
  const u = (name, ...v) => gl["uniform" + v.length + "f"](loc[name] ??= gl.getUniformLocation(program, name), ...v);
  gl.uniform1i(gl.getUniformLocation(program, "texA"), 0);
  gl.uniform1i(gl.getUniformLocation(program, "texB"), 1);
  gl.uniform1i(gl.getUniformLocation(program, "mask"), 2);
  gl.uniform1i(gl.getUniformLocation(program, "bar"), 3);

  // -------------------------------------------------------------- textures

  function texture(source) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  const loading = {};
  function load(name) {
    return loading[name] ??= (async () => {
      const img = new Image();
      img.src = new URL("paintings/" + PAINTINGS[name].file, ROOT);
      await img.decode();
      return { ...PAINTINGS[name], name, tex: texture(img), w: img.naturalWidth, h: img.naturalHeight };
    })().catch((e) => { delete loading[name]; throw e; });
  }

  // --------------------------------------------------------------- drawing

  let now;                    // { art, zoom } on screen
  let trip = null;            // the transition under way
  let aim = null, pointer = null, focus = null;
  let looking = false, look = 0;   // whole canvas on show, and how far along
  let veil = 0;
  let swapping = false;       // true until the new page's words are in place
  let last = 0, queued = false;

  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const step = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

  // Cover the window with the painting, sliding the crop to favour the light.
  // As look goes to 1, pull back until the whole canvas fits.
  const seen = (art) => art.narrow && innerWidth < innerHeight * .8 ? { ...art, ...art.narrow } : art;
  function frame({ art: whole, zoom }, W, H, open) {
    const art = seen(whole);
    const s = Math.max(W / art.w, H / art.h) * 1.015;   // trims the frame edges in the photos
    const place = (size, view, sun, at) => clamp(at * view - sun * size, view - size, 0) + sun * size;
    const x = place(art.w * s, W, art.sun[0], art.at[0]), y = place(art.h * s, H, art.sun[1], art.at[1]);
    const edge = Math.min(W, H) * .05, foot = H * 72 / innerHeight;
    const f = Math.min((W - 2 * edge) / art.w, (H - edge - foot) / art.h);
    return {
      light: [mix(x, W / 2 + (art.sun[0] - .5) * art.w * f, open), mix(y, (H + edge - foot) / 2 + (art.sun[1] - .5) * art.h * f, open)],
      scale: Math.pow(s * zoom, 1 - open) * Math.pow(f, open),
    };
  }

  // A picture of the words themselves, thickened and softened a little. The
  // shader uses it to adjust only the paint that touches the letters.
  // The top bar has its own, much smaller, because it moves so often.
  const BAR = 150;
  const sheet = (unit) => {
    const pad = document.createElement("canvas"), tex = gl.createTexture();
    return { pad, pen: pad.getContext("2d"), tex, unit };
  };
  const pageSheet = sheet(2), barSheet = sheet(3);
  const range = document.createRange();
  let stale = true, turned = true;
  function drawMask({ pad, pen, tex, unit }, W, H) {
    const k = .5, far = 9999, [reach, fade] = PAINTINGS[document.body.dataset.scene].halo;
    pad.width = Math.ceil(W * k); pad.height = Math.ceil(H * k);
    pen.fillStyle = "#000"; pen.fillRect(0, 0, pad.width, pad.height);
    pen.globalCompositeOperation = "lighter";
    pen.scale(k, k);
    // Only the shadows land on the canvas; the shapes themselves are far off it.
    pen.shadowBlur = fade * 2 * k; pen.shadowOffsetX = far * k;
    pen.lineWidth = reach * 2; pen.lineJoin = "round";
    const port = main.getBoundingClientRect();
    const disc = (x, y, radius) => { pen.beginPath(); pen.arc(x - far, y, radius, 0, 7); pen.fill(); };
    // The words in the top bar follow its curve, so theirs are drawn at an angle.
    const along = (color) => {
      pen.strokeStyle = pen.shadowColor = color;
      for (const a of nav.querySelectorAll("a")) {
        const css = getComputedStyle(a), r = a.getBoundingClientRect();
        if (r.right < 0 || r.left > W) continue;
        pen.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
        const m = pen.measureText(a.textContent);
        pen.save(); pen.globalAlpha = +a.style.opacity || (a.style.opacity === "" ? 1 : 0);
        pen.translate((r.left + r.right) / 2 - far, (r.top + r.bottom) / 2);
        pen.rotate(parseFloat(a.style.rotate) || 0);
        pen.strokeText(a.textContent, -m.width / 2, (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2);
        pen.restore();
      }
    };
    const lines = (root, color, clip) => {
      const seen = (r) => !clip || (r.bottom > port.top && r.top < port.bottom);
      pen.strokeStyle = pen.fillStyle = pen.shadowColor = color;
      const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const node = walk.currentNode;
        if (!node.data.trim()) continue;
        // Closed entries and the shelves' own headings have a place but no ink.
        if (node.parentElement.closest(".shelf > h2, details:not([open]) > .notes")) continue;
        const css = getComputedStyle(node.parentElement);
        pen.font = `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
        const rise = pen.measureText("x").fontBoundingBoxAscent;
        for (const word of node.data.matchAll(/\S+/g)) {
          range.setStart(node, word.index); range.setEnd(node, word.index + word[0].length);
          const r = range.getBoundingClientRect();
          if (seen(r)) pen.strokeText(word[0], r.left - far, r.top + rise);
        }
      }
      for (const icon of root.querySelectorAll("svg")) {
        const r = icon.getBoundingClientRect();
        if (r.width && seen(r)) disc(r.left + r.width / 2, r.top + r.height / 2, r.width * .5 + reach + 4);
      }
      for (const entry of root.querySelectorAll("summary")) {      // the small suns
        const r = entry.getBoundingClientRect();
        if (r.width && seen(r)) disc(r.left + 6, r.top + 20, 6 + reach);
      }
    };
    if (unit === 3) along("#f00"); else lines(main, "#f00", true);
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pad);
    for (const [k, v] of [["MIN_FILTER", "LINEAR"], ["MAG_FILTER", "LINEAR"], ["WRAP_S", "CLAMP_TO_EDGE"], ["WRAP_T", "CLAMP_TO_EDGE"]])
      gl.texParameteri(gl.TEXTURE_2D, gl["TEXTURE_" + k], gl[v]);
  }
  function relayout() { stale = true; redraw(); }

  function draw(time) {
    queued = false;
    if (!now) return;
    const dt = Math.min(50, time - last || 16); last = time;

    // Fewer pixels while moving, full sharpness at rest.
    const cssW = innerWidth, cssH = innerHeight;
    const budget = Math.sqrt((trip ? 1.8e6 : 5e6) / (cssW * cssH));
    const ratio = Math.min(devicePixelRatio || 1, 2, budget);
    const W = Math.round(cssW * ratio), H = Math.round(cssH * ratio);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; gl.viewport(0, 0, W, H); }

    let t = 1;
    if (trip) { trip.start ??= time; t = clamp((time - trip.start) / trip.length); }
    const from = trip ? trip.from : now, to = trip ? trip.to : now;
    look = clamp(look + (looking ? 1 : -1) * (calm.matches ? 1 : dt / LOOK));
    const open = step(0, 1, look);
    const a = frame(from, W, H, open), b = frame(to, W, H, open);
    const quiet = !trip || trip.quiet;

    const go = quiet ? 1 : step(.08, .82, t);
    const light = [mix(a.light[0], b.light[0], go), mix(a.light[1], b.light[1], go)];
    const lightA = quiet ? a.light : light, lightB = quiet ? b.light : light;
    const scaleA = a.scale * (quiet ? 1 : 1 + .35 * step(0, .8, t));
    const scaleB = b.scale * (quiet ? 1 : 1 + .3 * (1 - step(.25, 1, t)));

    u("res", W, H); u("look", open);
    u("lightA", ...lightA); u("lightB", ...lightB);
    u("sunA", ...seen(from.art).sun); u("sunB", ...seen(to.art).sun);
    u("perPxA", 1 / (from.art.w * scaleA), 1 / (from.art.h * scaleA));
    u("perPxB", 1 / (to.art.w * scaleB), 1 / (to.art.h * scaleB));
    u("lodA", Math.max(0, -Math.log2(scaleA))); u("lodB", Math.max(0, -Math.log2(scaleB)));
    u("blurA", quiet ? 0 : .5 * step(0, .5, t)); u("blurB", quiet ? 0 : .5 * (1 - step(.4, .95, t)));
    u("plain", quiet ? 1 : 0);
    u("front", quiet ? step(0, 1, t) : trip ? 3.6 * Math.pow(step(.1, .95, t), 1.3) : 9);
    u("flare", quiet ? 0 : trip.flare * Math.sin(Math.PI * Math.pow(t, .8)));
    const blend = (key) => seen(to.art)[key].map((v, i) => mix(seen(from.art)[key][i], v, t));
    u("glow", ...blend("glow")); u("mist", ...blend("mist")); u("tone", ...blend("tone"));

    if (stale) drawMask(pageSheet, cssW, cssH);
    if (stale || turned) drawMask(barSheet, cssW, BAR);
    stale = turned = false;
    u("barHigh", BAR * ratio);
    const wantVeil = main.classList.contains("away") ? 0 : 1;
    veil += clamp(wantVeil - veil, -dt / 450, dt / 450);
    u("veil", veil * veil * (3 - 2 * veil));
    u("lift", mix(+from.art.dark, +to.art.dark, step(.35, .65, t)));

    // The light follows the cursor. Until there is one, it rests on the current word.
    const word = (focus || nav.querySelector("[aria-current]")).getBoundingClientRect();
    const want = !focus && pointer || [word.left + word.width / 2, word.bottom - 4];
    aim ??= want.slice();
    const ease = calm.matches ? 1 : 1 - Math.exp(-dt / 110);
    aim = aim.map((v, i) => v + (want[i] - v) * ease);
    u("aim", aim[0] * ratio, aim[1] * ratio);
    const shines = (art) => art.beam === false ? 0 : 1;
    u("beam", trip?.dawn ? step(.6, 1, t) * shines(to.art) : mix(shines(from.art), shines(to.art), step(.2, .8, t)));

    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from.art.tex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, to.art.tex);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (trip) {
      if (t >= trip.reveal && !swapping) main.classList.remove("away");
      if (t >= 1) { const done = trip.done; now = trip.to; trip = null; done(); }
      redraw();
    } else if (veil !== wantVeil || look !== +looking || Math.hypot(want[0] - aim[0], want[1] - aim[1]) > .3) redraw();
  }
  function redraw() { if (!queued) { queued = true; requestAnimationFrame(draw); } }

  function travel(to, { quiet = calm.matches, length = quiet ? FADE : TRAVEL, dawn = false, flare = 1, from = now } = {}) {
    return new Promise((done) => {
      now ??= from;
      trip = { from, to, quiet, length, dawn, flare, reveal: quiet ? .4 : .66, done };
      redraw();
    });
  }

  // ----------------------------------------------------------------- pages

  const zoomOf = (doc) => +(doc.body.dataset.zoom || 1);

  const wire = () => main.addEventListener("scroll", relayout, { passive: true });

  let busy = false, next = null;
  async function visit(url, { push = false } = {}) {
    if (busy) { next = () => visit(url, { push }); return; }
    busy = true;
    try {
      const reply = await fetch(url);
      if (!reply.ok) throw new Error(reply.status);
      const doc = new DOMParser().parseFromString(await reply.text(), "text/html");
      const art = await load(doc.body.dataset.scene);
      if (push) history.pushState(null, "", url);
      here = bare(url); held = false;
      swapping = true;
      main.classList.add("away");
      // Links are relative, so resolve them against the page they came from.
      for (const a of doc.querySelectorAll("a[href]")) a.href = new URL(a.getAttribute("href"), url);
      [...nav.querySelectorAll("a")].forEach((a, i) => {
        const other = doc.querySelectorAll("nav a")[i];
        a.href = other.href;
        if (other.hasAttribute("aria-current")) a.setAttribute("aria-current", other.getAttribute("aria-current"));
        else a.removeAttribute("aria-current");
      });
      const trip = travel({ art, zoom: zoomOf(doc) });
      await new Promise((r) => setTimeout(r, 450));       // old words fade first
      const fresh = document.adoptNode(doc.querySelector("main"));
      fresh.classList.add("away");
      main.replaceWith(fresh); main = fresh;
      document.title = doc.title;
      document.body.dataset.scene = doc.body.dataset.scene;
      if (doc.body.dataset.art) document.body.dataset.art = doc.body.dataset.art; else delete document.body.dataset.art;
      document.getElementById("credit").replaceWith(document.adoptNode(doc.getElementById("credit")));
      shelve(main);
      stale = true; swapping = false;
      wire();
      await trip;
      main.classList.remove("away");
      if (!looking) main.querySelector("h1").focus({ preventScroll: true });
    } catch (e) {
      location.href = url;
      return;
    }
    settle();
  }
  function settle() {
    busy = false; hung = performance.now();
    if (next) { const go = next; next = null; go(); return; }
    const set = hangings();
    if (set.length > 1) load(set[(set.indexOf(document.body.dataset.scene) + 1) % set.length]).catch(() => {});
  }

  // ------------------------------------------------- several paintings, one page

  // The words fade, the light crosses to the next painting, and the words come
  // back in its ink, where it has room for them.
  let hung = 0, stirred = 0, held = false;
  const hangings = () => (document.body.dataset.art || "").split(" ").filter((name) => name in PAINTINGS);
  async function hang(name, { drift = false } = {}) {
    if (busy) { if (!drift) next = () => hang(name); return; }
    if (!hangings().includes(name) || name === document.body.dataset.scene) return;
    busy = true;
    try {
      const art = await load(name);
      swapping = true;
      main.classList.add("away");
      const trip = travel({ art, zoom: now.zoom }, drift && !calm.matches ? { length: DRIFT, flare: .35 } : {});
      await new Promise((r) => setTimeout(r, drift ? 900 : 450));
      document.body.dataset.scene = name;
      for (const label of document.querySelectorAll("#credit [data-of]")) label.hidden = label.dataset.of !== name;
      if (!next) mark(main, name);
      // The words may have moved, so keep the chosen entry in sight.
      if (!drift) main.querySelector(".art.on")?.scrollIntoView({ block: "nearest" });
      stale = true; swapping = false;
      await trip;
    } catch (e) { console.error(e); }
    swapping = false;
    main.classList.remove("away");
    settle();
  }
  addEventListener("hang", (e) => { held = e.detail.chosen; if (held) hang(e.detail.name); });
  addEventListener("reflow", relayout);
  addEventListener("turned", () => { turned = true; redraw(); });
  for (const kind of ["pointermove", "pointerdown", "keydown", "wheel", "touchmove"])
    addEventListener(kind, () => { stirred = performance.now(); }, { passive: true });
  // They change by themselves, but never once someone has chosen one, or while
  // they read an entry, look at a whole canvas, select text, work from the
  // keyboard or move about.
  setInterval(() => {
    const t = performance.now();
    const set = hangings();
    if (held || busy || looking || calm.matches || document.hidden || set.length < 2 || t - hung < STAY || t - stirred < STILL) return;
    if (main.querySelector("details[open]:not(.art)") || String(getSelection()) || main.querySelector(":focus-visible:not(h1)")) return;
    hang(set[(set.indexOf(document.body.dataset.scene) + 1) % set.length], { drift: true });
  }, 1000);

  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href]");
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target) return;
    // The site's own pages end in a slash. Files and jumps within a page are left alone.
    if (a.origin !== location.origin || !a.pathname.endsWith("/") || a.getAttribute("href").includes("#")) return;
    e.preventDefault();
    if (bare(a.href) !== here) visit(a.href, { push: true });
  });
  // Ignore jumps within a page, which only change the hash.
  const bare = (href) => href.split("#")[0];
  let here = bare(location.href);
  addEventListener("popstate", () => { if (bare(location.href) !== here) visit(location.href); });

  // Left and right arrows step around the compass.
  addEventListener("keydown", (e) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.target.closest("input, textarea, select")) return;
    const links = [...nav.querySelectorAll("a")];
    links.at((links.findIndex((a) => a.hasAttribute("aria-current")) + by) % links.length).click();
  });

  const follow = (e) => { pointer = [e.clientX, e.clientY]; focus = null; redraw(); };
  addEventListener("pointermove", follow, { passive: true });
  addEventListener("pointerdown", follow, { passive: true });
  html.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { pointer = null; redraw(); } });
  nav.addEventListener("focusin", (e) => { if (e.target.matches(":focus-visible")) { focus = e.target; redraw(); } });
  nav.addEventListener("focusout", () => { focus = null; redraw(); });

  // Step back to see the whole canvas. The arrows still walk between paintings.
  let eye = null;
  function show(on, byKey = false) {
    looking = on;
    html.classList.toggle("looking", on);
    stale = true; redraw();
    if (byKey) (on ? close : eye?.isConnected ? eye : main.querySelector(".look")).focus({ preventScroll: true });
  }
  // The eye is part of each page, so listen for it from above.
  document.addEventListener("click", (e) => {
    const hit = e.target.closest(".look");
    if (hit) { eye = hit; show(true, !e.detail); }
  });
  close.addEventListener("click", (e) => show(false, !e.detail));
  canvas.addEventListener("click", () => looking && show(false));
  addEventListener("keydown", (e) => e.key === "Escape" && looking && show(false, true));

  addEventListener("resize", relayout);
  document.fonts?.ready.then(relayout);
  canvas.addEventListener("webglcontextlost", () => { html.classList.remove("js"); main.classList.remove("away"); });

  // First visit: the light comes up out of the dark.
  wire();
  load(document.body.dataset.scene).then(async (art) => {
    const night = { ...art, tex: texture(new ImageData(new Uint8ClampedArray([27, 19, 13, 255]), 1, 1)) };
    const zoom = zoomOf(document);
    busy = true;
    await travel({ art, zoom }, { from: { art: night, zoom }, length: calm.matches ? FADE : DAWN, dawn: true });
    settle();
    // Fetch the other paintings now so the first click does not wait.
    for (const name of ["ulysses", "sonzondergang", "keelmen", "thanatopsis"]) load(name).catch(() => {});
  }).catch(() => { html.classList.remove("js"); main.classList.remove("away"); });
})();
