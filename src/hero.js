// Hero background: a slowly rolling "terminal terrain" of points in the site's
// green → cyan palette. Built into assets/js/hero.js with esbuild (see README).
import {
  WebGLRenderer,
  Scene,
  PerspectiveCamera,
  BufferGeometry,
  BufferAttribute,
  Points,
  ShaderMaterial,
  AdditiveBlending,
  Color,
} from 'three';

const canvas = document.getElementById('hero-canvas');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function supportsWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) {
    return false;
  }
}

if (canvas && supportsWebGL()) init();

function init() {
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));

  const scene = new Scene();
  const camera = new PerspectiveCamera(55, 1, 0.1, 200);
  camera.position.set(0, 5.5, 18);
  camera.lookAt(0, -1.5, -8);

  // Grid of points; density scales down on small screens.
  const small = window.innerWidth < 700;
  const COLS = small ? 90 : 160;
  const ROWS = small ? 50 : 80;
  const SPACING = 0.42;
  const count = COLS * ROWS;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  let i = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      positions[i * 3] = (c - COLS / 2) * SPACING;
      positions[i * 3 + 1] = 0;
      positions[i * 3 + 2] = -r * SPACING + 8;
      seeds[i] = Math.random();
      i++;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new BufferAttribute(seeds, 1));

  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uMouse: { value: [0, 0] },
      uPixelRatio: { value: renderer.getPixelRatio() },
      uColorA: { value: new Color('#00ff66') },
      uColorB: { value: new Color('#00ccdd') },
      uColorC: { value: new Color('#ff0096') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec2 uMouse;
      uniform float uPixelRatio;
      attribute float aSeed;
      varying float vHeight;
      varying float vFade;
      varying float vSeed;
      void main() {
        vec3 p = position;
        float t = uTime * 0.35;
        float h = sin(p.x * 0.28 + t) * 0.9
                + cos(p.z * 0.22 - t * 0.8) * 1.1
                + sin((p.x + p.z) * 0.12 + t * 0.6) * 1.4;
        // gentle ripple following the pointer
        vec2 m = vec2(uMouse.x * 14.0, -uMouse.y * 8.0 - 2.0);
        float d = distance(p.xz, m);
        h += sin(d * 0.9 - uTime * 2.0) * exp(-d * 0.18) * 0.8;
        p.y = h;
        vHeight = h;
        vSeed = aSeed;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vFade = smoothstep(-48.0, -14.0, mv.z) * (1.0 - smoothstep(-6.0, 0.0, mv.z) * 0.6);
        gl_PointSize = (2.0 + aSeed * 1.6) * uPixelRatio * (22.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform vec3 uColorC;
      varying float vHeight;
      varying float vFade;
      varying float vSeed;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float r = length(c);
        if (r > 0.5) discard;
        float k = smoothstep(-2.5, 2.8, vHeight);
        vec3 col = mix(uColorA, uColorB, k);
        // a rare magenta glint, echoing the site's accent colour
        col = mix(col, uColorC, step(0.993, vSeed) * 0.85);
        float a = (1.0 - smoothstep(0.15, 0.5, r)) * vFade * 0.95;
        gl_FragColor = vec4(col, a);
      }
    `,
  });

  const points = new Points(geometry, material);
  scene.add(points);

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize, { passive: true });

  // Pointer target with easing.
  const target = [0, 0];
  const mouse = material.uniforms.uMouse.value;
  window.addEventListener(
    'pointermove',
    (e) => {
      target[0] = (e.clientX / window.innerWidth) * 2 - 1;
      target[1] = (e.clientY / window.innerHeight) * 2 - 1;
    },
    { passive: true },
  );

  let running = false;
  let visible = true;
  let last = performance.now();
  let elapsed = 0;

  function frame(now) {
    if (!running) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    elapsed += dt;
    material.uniforms.uTime.value = elapsed;
    mouse[0] += (target[0] - mouse[0]) * 0.04;
    mouse[1] += (target[1] - mouse[1]) * 0.04;
    camera.position.x = mouse[0] * 1.2;
    camera.lookAt(0, -1.5, -8);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  function update() {
    const should = visible && !document.hidden && !reduceMotion.matches;
    if (should && !running) {
      running = true;
      last = performance.now();
      requestAnimationFrame(frame);
    } else if (!should) {
      running = false;
      // Reduced motion: draw a single still frame instead of animating.
      material.uniforms.uTime.value = elapsed || 4.0;
      renderer.render(scene, camera);
    }
  }

  // Only animate while the hero is on screen.
  new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    update();
  }).observe(canvas);
  document.addEventListener('visibilitychange', update);
  reduceMotion.addEventListener?.('change', update);

  canvas.classList.add('is-ready');
  update();
}
