// One canvas draws all three paintings. Each painting has a single point its
// light comes from. Moving between pages carries that point across the screen
// from where it sits in one painting to where it sits in the next.
(() => {
  const ROOT = new URL("../", document.currentScript.src);

  // sun:  the light source, as a fraction of the painting's width and height
  // at:   where on screen the source should sit, if the crop leaves room
  // glow: colour of the light
  // dark: true when the text is dark, so the painting is lifted behind it
  const PAINTINGS = {
    ulysses:            { file: "ulysses.jpg",            sun: [.783, .742], at: [.74, .74], glow: [1, .91, .62],  dark: true },
    sonzondergang:      { file: "sonzondergang.jpg",      sun: [.4775, .575], at: [.5, .5], glow: [1, .93, .66],  dark: true },
    "sonzondergang-cool": { file: "sonzondergang-cool.jpg", sun: [.4775, .575], at: [.5, .5], glow: [1, .93, .66], dark: true },
    blastfurnace:       { file: "blastfurnace.jpg",       sun: [.497, .222], at: [.5, .33],  glow: [1, .74, .36],  dark: false },
  };
  const TRAVEL = 2000, DAWN = 1900, FADE = 900;   // milliseconds

  const html = document.documentElement;
  const canvas = document.getElementById("light");
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false });
  if (!gl) return;
  html.classList.add("js");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const nav = document.querySelector("nav");
  let main = document.querySelector("main");
  main.classList.add("away");

  // ---------------------------------------------------------------- shader

  const VERT = `#version 300 es
  void main(){ vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1); gl_Position = vec4(p * 4. - 1., 0., 1.); }`;

  const FRAG = `#version 300 es
  precision highp float;
  out vec4 color;
  uniform sampler2D texA, texB;
  uniform vec2 res, lightA, lightB, sunA, sunB, perPxA, perPxB, aim;
  uniform float lodA, lodB, blurA, blurB, front, flare, plain, ratio;
  uniform vec3 glow;
  uniform vec4 words;          // text block: centre, half size
  uniform float bar, feather, veil, lift, beam;

  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
    return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
  }
  float rays(vec2 dir){ return .5*noise(dir*5. + 9.) + .32*noise(dir*15. + 31.) + .18*noise(dir*44. + 77.); }
  vec2 mirror(vec2 u){ return 1. - abs(1. - mod(u, 2.)); }

  // The painting seen from its light source. Taps run along the line back to
  // the source (streaks) and over a small disc (softening behind text).
  vec3 paint(sampler2D t, vec2 d, vec2 sun, vec2 perPx, float lod, float streak, float soft, float jit){
    if (streak < .002 && soft < .01) return textureLod(t, mirror(sun + d*perPx), lod).rgb;
    vec3 sum = vec3(0.); float total = 0.;
    for (int i = 0; i < 22; i++) {
      float k = (float(i) + jit) / 22.;
      float a = float(i)*2.39996 + jit*6.283;
      vec2 q = d*(1. - streak*k) + vec2(cos(a), sin(a))*sqrt(k)*soft*13.*ratio;
      float w = 1. - .6*k*step(.002, streak);
      sum += w*textureLod(t, mirror(sun + q*perPx), lod + soft*2.2).rgb; total += w;
    }
    return sum/total;
  }

  void main(){
    vec2 p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
    float jit = hash(p*.731);

    // How strongly this pixel sits behind text.
    vec2 e = max(abs(p - words.xy) - words.zw, 0.);
    float behind = (1. - smoothstep(0., feather, length(e)))*veil;
    behind = max(behind, 1. - smoothstep(bar*.7, bar*1.9, p.y));

    vec2 dA = p - lightA, dB = p - lightB;
    float reach = length(max(lightB, res - lightB));
    float r = length(dB)/reach;
    vec2 dir = dB/max(length(dB), 1.);
    float ray = rays(dir);

    // The next painting opens outward from the light, along its rays.
    float open = smoothstep(0., .22 + .25*r, front*(.45 + 1.1*ray) - r);
    open = mix(open, front, plain);

    vec3 c = vec3(0.);
    float soft = behind*mix(.3, .8, lift);
    if (open < .999) c = paint(texA, dA, sunA, perPxA, lodA, blurA, soft, jit);
    if (open > .001) c = mix(c, paint(texB, dB, sunB, perPxB, lodB, blurB, soft, jit), open);

    float burst = flare*(exp(-r*5.)*.85 + exp(-r*1.7)*smoothstep(.35, .75, ray)*.75);

    // A single beam from the source to the current word.
    vec2 to = aim - lightB; float len = length(to); to /= len;
    float along = dot(dB, to), off = abs(dB.x*to.y - dB.y*to.x);
    float width = ratio*3. + along*.055;
    float shaft = along > 0. ? pow(1. - smoothstep(0., width*1.25, off), 1.4)*(1. - smoothstep(len*.8, len*1.25, along)) : 0.;
    shaft *= beam*(.2 + .7*exp(-along/(len*.22)) + .16*smoothstep(.75, 1., along/len))*smoothstep(0., len*.06, along);

    // Behind text, cap the brightness under light ink or raise it under dark ink.
    vec3 lin = pow(c, vec3(2.2));
    float lum = dot(lin, vec3(.2126, .7152, .0722));
    vec3 low = lin*.062/(lum + .045);
    vec3 pale = pow(vec3(1., .915, .74), vec3(2.2));
    vec3 high = mix(lin, pale, clamp((.47 - lum)/(.82 - lum), 0., 1.));
    lin = mix(lin, mix(low, high, lift), behind);
    c = pow(lin, vec3(1./2.2));

    float shine = clamp(burst + shaft*(1. - behind*.55*(1. - lift)), 0., 1.);
    c = 1. - (1. - c)*(1. - shine*glow);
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
  let aim = null, hover = null;
  let veil = 0;
  let swapping = false;       // true until the new page's words are in place
  let last = 0, queued = false;

  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const step = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

  // Cover the window with the painting, sliding the crop to favour the light.
  function frame({ art, zoom }, W, H) {
    const s = Math.max(W / art.w, H / art.h) * 1.015;   // trims the frame edges in the photos
    const place = (size, view, sun, at) => clamp(at * view - sun * size, view - size, 0) + sun * size;
    return {
      light: [place(art.w * s, W, art.sun[0], art.at[0]), place(art.h * s, H, art.sun[1], art.at[1])],
      scale: s * zoom,
    };
  }

  // The widest line of text, so the softened area hugs the words.
  let inkWidth = null;
  function measure(box) {
    const range = document.createRange(), walk = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    let right = box.left + 40;
    while (walk.nextNode()) {
      if (!walk.currentNode.data.trim()) continue;
      range.selectNodeContents(walk.currentNode);
      for (const r of range.getClientRects()) right = Math.max(right, r.right);
    }
    return right - box.left;
  }
  function relayout() { inkWidth = null; redraw(); }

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
    const a = frame(from, W, H), b = frame(to, W, H);
    const quiet = !trip || trip.quiet;

    const go = quiet ? 1 : step(.08, .82, t);
    const light = [mix(a.light[0], b.light[0], go), mix(a.light[1], b.light[1], go)];
    const lightA = quiet ? a.light : light, lightB = quiet ? b.light : light;
    const scaleA = a.scale * (quiet ? 1 : 1 + .35 * step(0, .8, t));
    const scaleB = b.scale * (quiet ? 1 : 1 + .3 * (1 - step(.25, 1, t)));

    u("res", W, H); u("ratio", ratio);
    u("lightA", ...lightA); u("lightB", ...lightB);
    u("sunA", ...from.art.sun); u("sunB", ...to.art.sun);
    u("perPxA", 1 / (from.art.w * scaleA), 1 / (from.art.h * scaleA));
    u("perPxB", 1 / (to.art.w * scaleB), 1 / (to.art.h * scaleB));
    u("lodA", Math.max(0, -Math.log2(scaleA))); u("lodB", Math.max(0, -Math.log2(scaleB)));
    u("blurA", quiet ? 0 : .5 * step(0, .5, t)); u("blurB", quiet ? 0 : .5 * (1 - step(.4, .95, t)));
    u("plain", quiet ? 1 : 0);
    u("front", quiet ? step(0, 1, t) : trip ? 3.6 * Math.pow(step(.1, .95, t), 1.3) : 9);
    u("flare", quiet ? 0 : Math.sin(Math.PI * Math.pow(t, .8)));
    u("glow", ...to.art.glow.map((g, i) => mix(from.art.glow[i], g, t)));

    // Text block and navigation.
    const box = main.querySelector("article").getBoundingClientRect(), port = main.getBoundingClientRect();
    inkWidth ??= measure(box);
    const top = Math.max(box.top, port.top), bottom = Math.max(top, Math.min(box.bottom, port.bottom));
    u("words", (box.left + inkWidth / 2) * ratio, (top + bottom) / 2 * ratio, (inkWidth / 2 + 14) * ratio, ((bottom - top) / 2 + 6) * ratio);
    u("feather", Math.min(150, cssW * .16) * ratio);
    u("bar", nav.offsetHeight * ratio);
    const wantVeil = main.classList.contains("away") ? 0 : 1;
    veil += clamp(wantVeil - veil, -dt / 450, dt / 450);
    u("veil", veil * veil * (3 - 2 * veil));
    u("lift", mix(+from.art.dark, +to.art.dark, step(.35, .65, t)));

    // The beam leans toward whichever word is hovered, else the current page.
    const word = hover || nav.querySelector("[aria-current]");
    const w = word.getBoundingClientRect(), want = [w.left + w.width / 2, w.bottom - 4];
    aim ??= want.slice();
    const ease = calm.matches ? 1 : 1 - Math.exp(-dt / 130);
    aim = aim.map((v, i) => v + (want[i] - v) * ease);
    u("aim", aim[0] * ratio, aim[1] * ratio);
    u("beam", trip?.dawn ? step(.6, 1, t) : 1);

    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from.art.tex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, to.art.tex);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (trip) {
      if (t >= trip.reveal && !swapping) main.classList.remove("away");
      if (t >= 1) { const done = trip.done; now = trip.to; trip = null; done(); }
      redraw();
    } else if (veil !== wantVeil || Math.hypot(want[0] - aim[0], want[1] - aim[1]) > .3) redraw();
  }
  function redraw() { if (!queued) { queued = true; requestAnimationFrame(draw); } }

  function travel(to, { quiet = calm.matches, length = quiet ? FADE : TRAVEL, dawn = false, from = now } = {}) {
    return new Promise((done) => {
      now ??= from;
      trip = { from, to, quiet, length, dawn, reveal: quiet ? .4 : .66, done };
      redraw();
    });
  }

  // ----------------------------------------------------------------- pages

  // The branch keeps both versions of Zonsondergang while the A/B choice is open.
  let version = "sonzondergang-cool";
  try { version = localStorage.getItem("sonzondergang") || version; } catch {}
  if (!PAINTINGS[version]) version = "sonzondergang-cool";

  const pick = (scene) => scene === "sonzondergang" ? version : scene;
  const zoomOf = (doc) => +(doc.body.dataset.zoom || 1);

  function wire() {
    main.addEventListener("scroll", redraw, { passive: true });
    for (const input of main.querySelectorAll("[name=version]")) {
      input.checked = input.value === version;
      input.addEventListener("change", () => {
        version = input.value;
        try { localStorage.setItem("sonzondergang", version); } catch {}
        visit(location.href, { swap: false });
      });
    }
  }

  let busy = false, next = null;
  async function visit(url, { push = false, swap = true } = {}) {
    if (busy) { next = [url, { push, swap }]; return; }
    busy = true;
    try {
      if (!swap) {
        const art = await load(pick(document.body.dataset.scene));
        if (art !== now.art) await travel({ art, zoom: now.zoom }, { quiet: true });
      } else {
        const reply = await fetch(url);
        if (!reply.ok) throw new Error(reply.status);
        const doc = new DOMParser().parseFromString(await reply.text(), "text/html");
        const art = await load(pick(doc.body.dataset.scene));
        if (push) history.pushState(null, "", url);
        here = bare(url);
        swapping = true;
        main.classList.add("away");
        hover = null;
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
        inkWidth = null; swapping = false;
        wire();
        await trip;
        main.classList.remove("away");
        main.querySelector("h1").focus({ preventScroll: true });
      }
    } catch (e) {
      if (swap) { location.href = url; return; }
      console.error(e);
    }
    busy = false;
    if (next) { const n = next; next = null; visit(...n); }
  }

  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href]");
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target) return;
    if (a.origin !== location.origin || !a.hasAttribute("data-page")) return;
    e.preventDefault();
    if (bare(a.href) !== here) visit(a.href, { push: true });
  });
  // Ignore jumps within a page, which only change the hash.
  const bare = (href) => href.split("#")[0];
  let here = bare(location.href);
  addEventListener("popstate", () => { if (bare(location.href) !== here) visit(location.href); });

  // Left and right arrows step through the three paintings.
  addEventListener("keydown", (e) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.target.closest("input, textarea, select")) return;
    const links = [...nav.querySelectorAll("a")];
    links[links.findIndex((a) => a.hasAttribute("aria-current")) + by]?.click();
  });

  for (const a of nav.querySelectorAll("a")) {
    const on = () => { hover = a; redraw(); }, off = () => { hover = null; redraw(); };
    a.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && on());
    a.addEventListener("pointerleave", off);
    a.addEventListener("focus", () => a.matches(":focus-visible") && on());
    a.addEventListener("blur", off);
  }
  addEventListener("resize", relayout);
  document.fonts?.ready.then(relayout);
  canvas.addEventListener("webglcontextlost", () => { html.classList.remove("js"); main.classList.remove("away"); });

  // First visit: the light comes up out of the dark.
  wire();
  load(pick(document.body.dataset.scene)).then(async (art) => {
    const night = { ...art, tex: texture(new ImageData(new Uint8ClampedArray([27, 19, 13, 255]), 1, 1)) };
    const zoom = zoomOf(document);
    busy = true;
    await travel({ art, zoom }, { from: { art: night, zoom }, length: calm.matches ? FADE : DAWN, dawn: true });
    busy = false;
    if (next) { const n = next; next = null; visit(...n); }
    // Fetch the other paintings now so the first click does not wait.
    for (const name of ["ulysses", "sonzondergang", "blastfurnace"]) load(pick(name)).catch(() => {});
  }).catch(() => { html.classList.remove("js"); main.classList.remove("away"); });
})();
