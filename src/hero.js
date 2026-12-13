// "Particle OS": one fixed WebGL scene behind the whole page. ~14k glowing
// points assemble from a chaotic cloud into a ringed planet (hero), then morph
// as you scroll: a DNA double helix (experience), a torus knot (skills), and
// finally a spiral galaxy (contact). The pointer pushes particles away and a
// click sends out a shockwave.
// Built into assets/js/hero.js with esbuild (see README).
import {
  WebGLRenderer,
  Scene,
  PerspectiveCamera,
  BufferGeometry,
  BufferAttribute,
  Points,
  Group,
  ShaderMaterial,
  AdditiveBlending,
  Color,
  Vector2,
  Vector3,
  Raycaster,
  Plane,
} from 'three';

const canvas = document.getElementById('scene');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function supportsWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) {
    return false;
  }
}


// ----------------------------------------------------------------- shapes --
const TAU = Math.PI * 2;

function rand(seed) {
  // small deterministic PRNG so shapes are stable across reloads
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function chaos(n, r) {
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = r(), v = r(), w = r();
    const th = u * TAU, ph = Math.acos(2 * v - 1), rad = 9 + Math.cbrt(w) * 22;
    a[i * 3] = rad * Math.sin(ph) * Math.cos(th);
    a[i * 3 + 1] = rad * Math.sin(ph) * Math.sin(th);
    a[i * 3 + 2] = rad * Math.cos(ph) - 6;
  }
  return a;
}

// Ringed planet: Fibonacci sphere + a tilted, banded ring.
function planet(n, r, meta) {
  const a = new Float32Array(n * 3);
  const sphereN = Math.floor(n * 0.62);
  const golden = Math.PI * (3 - Math.sqrt(5));
  const tilt = 0.42, cosT = Math.cos(tilt), sinT = Math.sin(tilt);
  for (let i = 0; i < n; i++) {
    let x, y, z;
    if (i < sphereN) {
      const yy = 1 - (i / (sphereN - 1)) * 2;
      const rr = Math.sqrt(1 - yy * yy);
      const th = golden * i;
      const R = 2.6 + (r() - 0.5) * 0.05;
      x = Math.cos(th) * rr * R; y = yy * R; z = Math.sin(th) * rr * R;
      meta[i] = 0;
    } else {
      const band = r();
      const R = band < 0.7 ? 3.6 + r() * 1.1 : 5.0 + r() * 0.35;
      const th = r() * TAU;
      const rx = Math.cos(th) * R, rz = Math.sin(th) * R, ry = (r() - 0.5) * 0.06;
      x = rx; y = ry * cosT - rz * sinT; z = ry * sinT + rz * cosT;
      meta[i] = 1;
    }
    a[i * 3] = x; a[i * 3 + 1] = y; a[i * 3 + 2] = z;
  }
  return a;
}

// DNA double helix with rungs, standing upright.
function helix(n, r, meta) {
  const a = new Float32Array(n * 3);
  const H = 13, turns = 3.2, R = 1.9;
  for (let i = 0; i < n; i++) {
    const t = r();
    const ang = t * turns * TAU;
    const y = (t - 0.5) * H;
    const k = r();
    let x, z;
    if (k < 0.78) {
      const strand = k < 0.39 ? 0 : 1;
      const ph = ang + strand * Math.PI;
      const jitter = 0.12;
      x = Math.cos(ph) * R + (r() - 0.5) * jitter;
      z = Math.sin(ph) * R + (r() - 0.5) * jitter;
      meta[i] = strand; // 0 green strand, 1 pink strand
    } else {
      // rung: only at discrete steps
      const steps = 46;
      const tt = Math.round(t * steps) / steps;
      const aa = tt * turns * TAU;
      const s = r() * 2 - 1;
      x = Math.cos(aa) * R * s;
      z = Math.sin(aa) * R * s;
      a[i * 3 + 1] = (tt - 0.5) * H;
      meta[i] = 2;
      a[i * 3] = x; a[i * 3 + 2] = z;
      continue;
    }
    a[i * 3] = x; a[i * 3 + 1] = y; a[i * 3 + 2] = z;
  }
  return a;
}

// (2,3) torus knot, thickened into a tube of points.
function knot(n, r) {
  const a = new Float32Array(n * 3);
  const p = 2, q = 3, s = 1.25, tube = 0.42;
  const pt = (t) => {
    const rr = Math.cos(q * t) + 2;
    return new Vector3(rr * Math.cos(p * t) * s, rr * Math.sin(p * t) * s, -Math.sin(q * t) * s);
  };
  const T = new Vector3(), N = new Vector3(), B = new Vector3();
  for (let i = 0; i < n; i++) {
    const t = r() * TAU;
    const c = pt(t);
    T.copy(pt(t + 0.001)).sub(c).normalize();
    N.copy(pt(t + 0.001)).add(pt(t - 0.001)).sub(c).sub(c).normalize();
    B.crossVectors(T, N).normalize();
    N.crossVectors(B, T);
    const th = r() * TAU, rad = tube * Math.sqrt(r());
    a[i * 3] = c.x + (N.x * Math.cos(th) + B.x * Math.sin(th)) * rad;
    a[i * 3 + 1] = c.y + (N.y * Math.cos(th) + B.y * Math.sin(th)) * rad;
    a[i * 3 + 2] = c.z + (N.z * Math.cos(th) + B.z * Math.sin(th)) * rad;
  }
  return a;
}

// Spiral galaxy: bright core plus four logarithmic arms, seen at an angle.
function galaxy(n, r, meta) {
  const a = new Float32Array(n * 3);
  const arms = 4;
  for (let i = 0; i < n; i++) {
    let x, y, z;
    if (r() < 0.18) {
      const rad = Math.pow(r(), 2.2) * 1.6;
      const th = r() * TAU, ph = Math.acos(2 * r() - 1);
      x = rad * Math.sin(ph) * Math.cos(th);
      y = rad * Math.cos(ph) * 0.55;
      z = rad * Math.sin(ph) * Math.sin(th);
      meta[i] = 0;
    } else {
      const d = 1.2 + Math.pow(r(), 0.8) * 8.5;
      const arm = Math.floor(r() * arms);
      const th = arm * (TAU / arms) + Math.log(d) * 2.4 + (r() - 0.5) * (0.9 / Math.sqrt(d));
      const spread = 0.25 + d * 0.06;
      x = Math.cos(th) * d + (r() - 0.5) * spread;
      z = Math.sin(th) * d + (r() - 0.5) * spread;
      y = (r() - 0.5) * (0.5 - d * 0.03);
      meta[i] = d / 9.7;
    }
    a[i * 3] = x; a[i * 3 + 1] = y; a[i * 3 + 2] = z;
  }
  return a;
}

// ------------------------------------------------------------------- init --
function init() {
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));

  const scene = new Scene();
  const camera = new PerspectiveCamera(50, 1, 0.1, 200);
  camera.position.set(0, 0, 13);

  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const N = small ? 7000 : 14000;
  const r = rand(7);
  const meta = new Float32Array(N);
  const helixMeta = new Float32Array(N);
  const galaxyMeta = new Float32Array(N);
  const seeds = new Float32Array(N);
  for (let i = 0; i < N; i++) seeds[i] = r();

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(chaos(N, r), 3));
  geo.setAttribute('aPlanet', new BufferAttribute(planet(N, r, meta), 3));
  geo.setAttribute('aHelix', new BufferAttribute(helix(N, r, helixMeta), 3));
  geo.setAttribute('aKnot', new BufferAttribute(knot(N, r), 3));
  geo.setAttribute('aGalaxy', new BufferAttribute(galaxy(N, r, galaxyMeta), 3));
  geo.setAttribute('aGal', new BufferAttribute(galaxyMeta, 1));
  geo.setAttribute('aSeed', new BufferAttribute(seeds, 1));
  geo.setAttribute('aRing', new BufferAttribute(meta, 1));
  geo.setAttribute('aStrand', new BufferAttribute(helixMeta, 1));

  const uniforms = {
    uTime: { value: 0 },
    uStage: { value: 0 },
    uPixelRatio: { value: renderer.getPixelRatio() },
    uMouse: { value: new Vector3(999, 999, 0) },
    uPulseOrigin: { value: new Vector3() },
    uPulseTime: { value: 100 },
    uSize: { value: small ? 1.25 : 1 },
    uGreen: { value: new Color('#00ff66') },
    uCyan: { value: new Color('#00d5e6') },
    uPink: { value: new Color('#ff0096') },
    uYellow: { value: new Color('#ffee33') },
  };

  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime, uStage, uPixelRatio, uPulseTime, uSize;
      uniform vec3 uMouse, uPulseOrigin;
      attribute vec3 aPlanet, aHelix, aKnot, aGalaxy;
      attribute float aSeed, aRing, aStrand, aGal;
      varying float vSeed, vRing, vStrand, vGlow, vDepth, vGal;

      float ease(float x) {
        // stagger by seed so the morph ripples through the swarm
        float t = clamp(x * 1.5 - aSeed * 0.5, 0.0, 1.0);
        return t * t * (3.0 - 2.0 * t);
      }

      void main() {
        vec3 p = position;
        p = mix(p, aPlanet, ease(uStage));
        p = mix(p, aHelix,  ease(uStage - 1.0));
        p = mix(p, aKnot,   ease(uStage - 2.0));
        p = mix(p, aGalaxy, ease(uStage - 3.0));

        // mid-morph: particles swirl outward a little, like they're in flight
        float flight = sin(fract(uStage) * 3.14159);
        flight *= step(1.0, uStage);
        p += normalize(p + 0.001) * flight * (0.4 + aSeed * 1.2);

        // idle shimmer
        float t = uTime;
        p += 0.045 * vec3(sin(t * 1.3 + aSeed * 40.0), cos(t * 1.1 + aSeed * 31.0), sin(t * 0.9 + aSeed * 17.0));

        vec4 world = modelMatrix * vec4(p, 1.0);

        // pointer repulsion (in world space, on the view plane)
        vec3 d = world.xyz - uMouse;
        float dist = length(d.xy);
        float push = exp(-dist * dist * 0.9) * 1.3;
        world.xy += normalize(d.xy + 0.0001) * push;
        world.z += push * 0.8;
        vGlow = push;

        // click shockwave
        float pd = length(world.xyz - uPulseOrigin);
        float wave = exp(-pow(pd - uPulseTime * 9.0, 2.0) * 0.6) * exp(-uPulseTime * 1.8);
        world.xyz += normalize(world.xyz - uPulseOrigin + 0.0001) * wave * 1.4;
        vGlow += wave * 2.0;

        vec4 mv = viewMatrix * world;
        vSeed = aSeed; vRing = aRing; vStrand = aStrand; vGal = aGal;
        vDepth = smoothstep(-24.0, -6.0, mv.z);
        gl_PointSize = uSize * (1.3 + aSeed * 2.2 + vGlow * 2.0) * uPixelRatio * (13.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uStage;
      uniform vec3 uGreen, uCyan, uPink, uYellow;
      varying float vSeed, vRing, vStrand, vGlow, vDepth, vGal;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float r = length(c);
        if (r > 0.5) discard;

        // palette per shape, blended by stage
        vec3 cChaos  = mix(uGreen, uCyan, vSeed);
        vec3 cPlanet = mix(mix(uGreen, uCyan, vSeed * 0.8), uCyan, vRing * 0.7);
        cPlanet = mix(cPlanet, uPink, step(0.985, vSeed));
        vec3 cHelix  = vStrand < 0.5 ? uGreen : (vStrand < 1.5 ? uPink : mix(uCyan, uGreen, vSeed));
        vec3 cKnot   = mix(uCyan, uGreen, vSeed);
        cKnot = mix(cKnot, uPink, step(0.97, vSeed));
        vec3 cGal    = mix(mix(vec3(1.0, 0.97, 0.8), uYellow, 0.3), mix(uGreen, uCyan, vSeed), smoothstep(0.0, 0.4, vGal));
        cGal = mix(cGal, uPink, step(0.975, vSeed) * step(0.2, vGal));

        vec3 col = cChaos;
        col = mix(col, cPlanet, clamp(uStage, 0.0, 1.0));
        col = mix(col, cHelix,  clamp(uStage - 1.0, 0.0, 1.0));
        col = mix(col, cKnot,   clamp(uStage - 2.0, 0.0, 1.0));
        col = mix(col, cGal,    clamp(uStage - 3.0, 0.0, 1.0));
        col = mix(col, vec3(1.0), clamp(vGlow * 0.5, 0.0, 0.7));

        float core = 1.0 - smoothstep(0.0, 0.5, r);
        float a = pow(core, 1.6) * (0.35 + vDepth * 0.65);
        gl_FragColor = vec4(col * (0.9 + vGlow), a);
      }
    `,
  });

  const points = new Points(geo, material);
  points.frustumCulled = false;
  const group = new Group();
  group.add(points);
  scene.add(group);

  // ------------------------------------------------------------- layout --
  let wide = false;
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    wide = w / h > 1.15 && w > 900;
  }
  resize();
  window.addEventListener('resize', resize, { passive: true });

  // Scroll → stage. Each section's centre reaching the viewport centre is one
  // whole stage; the hero is stage 1.
  const anchors = ['experience', 'skills', 'contact'].map((id) => document.getElementById(id));
  function scrollStage() {
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    if (maxScroll > 0 && window.scrollY >= maxScroll - 2) return 4;
    let stage = 1;
    for (let i = 0; i < anchors.length; i++) {
      const el = anchors[i];
      if (!el) continue;
      const top = el.getBoundingClientRect().top;
      const start = top + Math.min(el.offsetHeight, window.innerHeight) * 0.1;
      // progress: 0 when the section's top sits at the bottom of the screen, 1 when it reaches 35% from top
      const p = (window.innerHeight - start) / (window.innerHeight * 0.65);
      stage = 1 + i + Math.max(0, Math.min(1, p));
      if (p < 1) break;
    }
    return stage;
  }

  // ------------------------------------------------------------- pointer --
  const ray = new Raycaster();
  const plane = new Plane(new Vector3(0, 0, 1), 0);
  const ndc = new Vector2();
  const mouseTarget = new Vector3(999, 999, 0);
  const tilt = new Vector2();
  let hasPointer = false;
  function toWorld(x, y, out) {
    ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    ray.ray.intersectPlane(plane, out);
    return out;
  }
  window.addEventListener('pointermove', (e) => {
    hasPointer = true;
    toWorld(e.clientX, e.clientY, mouseTarget);
    tilt.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
  }, { passive: true });
  document.addEventListener('pointerleave', () => { hasPointer = false; mouseTarget.set(999, 999, 0); });
  window.addEventListener('pointerdown', (e) => {
    if (e.target.closest('a, button, input, textarea')) return;
    toWorld(e.clientX, e.clientY, uniforms.uPulseOrigin.value);
    uniforms.uPulseTime.value = 0;
  }, { passive: true });

  // -------------------------------------------------------------- loop --
  const offset = new Vector3();
  let targetScale = 1;
  let stage = 0;
  let intro = 0; // 0 → 1 over the first seconds: chaos assembling into the planet
  let running = false;
  let last = performance.now();
  let elapsed = 0;

  // Half the visible width (world units) at depth z.
  function halfWidth(z) {
    return Math.tan((camera.fov * Math.PI) / 360) * (camera.position.z - z) * camera.aspect;
  }
  function targetOffset(s) {
    const w = window.innerWidth;
    const margin = (w - 960) / 2; // px either side of the content column
    targetScale = 1;
    if (s > 3.5) return offset.set(0, -1.4, -5); // galaxy: big, centred, behind the text
    if (!wide) return s < 1.5 ? offset.set(1.6, 3.4, -3.5) : offset.set(0, 0, -5);
    if (s < 1.5) return offset.set(4.6, 0.2, 0);
    // helix and knot sit in the right-hand margin when there's room
    const z = -2.5;
    if (margin > 200) {
      // fit the shape (radius ~2-3.5 units) inside the margin
      const marginWorld = (halfWidth(z) * 2 * margin) / w;
      targetScale = Math.min(1, (marginWorld * 0.42) / (s < 2.5 ? 1.9 : 3.2));
      return offset.set(halfWidth(z) * (1 - margin / w), 0, z);
    }
    return offset.set(halfWidth(-6) * 0.55, 0, -6);
  }

  function step(dt) {
    elapsed += dt;
    uniforms.uTime.value = elapsed;
    intro = Math.min(1, intro + dt / 2.6);
    const target = Math.min(intro, 1) * (scrollStage());
    // when scrolled down at load, still play the intro into the right shape
    stage += (Math.max(target, 0) - stage) * Math.min(1, dt * 3.2);
    uniforms.uStage.value = stage;
    uniforms.uPulseTime.value += dt;

    uniforms.uMouse.value.lerp(hasPointer ? mouseTarget : offset.set(999, 999, 0), Math.min(1, dt * 8));

    targetOffset(stage);
    group.position.lerp(offset, Math.min(1, dt * 2));
    group.scale.setScalar(group.scale.x + (targetScale - group.scale.x) * Math.min(1, dt * 2));
    group.rotation.y += dt * (stage > 3.5 ? 0.05 : 0.12);
    group.rotation.x += ((stage < 1.5 ? 0.18 : stage > 3.5 ? 0.5 : 0) + tilt.y * 0.25 - group.rotation.x) * Math.min(1, dt * 2);
    group.rotation.z += (tilt.x * -0.12 - group.rotation.z) * Math.min(1, dt * 2);
    renderer.render(scene, camera);
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    step(dt);
    requestAnimationFrame(frame);
  }

  function renderStill() {
    // Reduced motion: show the assembled planet, no morphing or spin.
    uniforms.uStage.value = 1;
    uniforms.uTime.value = 0;
    targetOffset(1);
    group.position.copy(offset);
    group.rotation.set(0.18, 0.6, 0);
    renderer.render(scene, camera);
  }

  function update() {
    if (reduceMotion.matches) {
      running = false;
      renderStill();
      return;
    }
    const should = !document.hidden;
    if (should && !running) {
      running = true;
      last = performance.now();
      requestAnimationFrame(frame);
    } else if (!should) {
      running = false;
    }
  }

  document.addEventListener('visibilitychange', update);
  reduceMotion.addEventListener?.('change', update);
  window.addEventListener('resize', () => { if (reduceMotion.matches) renderStill(); }, { passive: true });


  canvas.classList.add('is-ready');
  update();
}

// Start last, so every module-level constant above is initialised.
if (canvas && supportsWebGL()) {
  try {
    init();
  } catch (e) {
    // Never let the decoration break the page.
    console.warn('3D scene disabled:', e);
  }
}
