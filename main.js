/* Eta Sigma Gamma, Epsilon Xi — site runtime */
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const gsap = window.gsap;
const ST = window.ScrollTrigger;
const hasGSAP = !!(gsap && ST);
const FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSdLwACEchdqY267dIcOCw6Ez5Zz_qVUiq9UIyBiFkZU-sjcLA/viewform';

const fx = { breath: 1, velocity: 0, api: null, pending: null };
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ------------------------------------------------------------------ */
/* Text splitting                                                      */
/* ------------------------------------------------------------------ */
$$('[data-split]').forEach(el => {
  const t = el.textContent;
  el.textContent = '';
  for (const ch of t) {
    const s = document.createElement('span');
    s.className = 'char';
    s.textContent = ch;
    s.setAttribute('aria-hidden', 'true');
    el.appendChild(s);
  }
});
$$('[data-words]').forEach(el => {
  const words = el.textContent.trim().split(/\s+/);
  el.innerHTML = words.map(w => `<span class="w">${w}</span>`).join(' ');
});

/* ------------------------------------------------------------------ */
/* Loader                                                              */
/* ------------------------------------------------------------------ */
function runLoader() {
  return new Promise(resolve => {
    const L = $('#loader');
    const done = () => { L && L.remove(); document.body.classList.remove('loading'); };
    if (!L || !hasGSAP || reduced) { done(); resolve(); return; }
    const num = $('.ld-num', L);
    const o = { v: 0 };
    gsap.timeline({ onComplete: done })
      .to(o, { v: 100, duration: 1.4, ease: 'power2.inOut', onUpdate: () => { num.textContent = Math.round(o.v); } })
      .to('.ld-flame', { scale: 1, duration: .6, ease: 'back.out(3)' }, '-=.45')
      .to('.ld-burst', { opacity: 1, scale: 420, duration: .85, ease: 'expo.in' }, '+=.1')
      .add(resolve, '-=.2')
      .to(L, { opacity: 0, duration: .55, ease: 'power1.out' }, '-=.05');
  });
}

/* ------------------------------------------------------------------ */
/* Particle engine (Three.js, loaded lazily)                           */
/* ------------------------------------------------------------------ */
async function initParticles() {
  let THREE, EffectComposer, RenderPass, UnrealBloomPass, OutputPass;
  const wantBloom = innerWidth > 760 && !reduced;
  try {
    THREE = await import('three');
    if (wantBloom) {
      const base = 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/postprocessing/';
      [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
        import(base + 'EffectComposer.js'), import(base + 'RenderPass.js'),
        import(base + 'UnrealBloomPass.js'), import(base + 'OutputPass.js'),
      ]);
    }
  } catch (e) { console.warn('Particles unavailable', e); return null; }

  const canvas = $('#gl');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  } catch (e) { canvas.remove(); return null; }
  THREE.ColorManagement.enabled = false;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const PR = Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(PR);
  renderer.setClearColor(0x04110C, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, .1, 100);
  camera.position.set(0, 0, 8);

  const N = innerWidth < 760 ? 9000 : 17000;

  /* ---------- palette ---------- */
  const hex = h => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
  const C = {
    leaf: hex(0x3DBE6B), leafDeep: hex(0x1E7A44), gold: hex(0xF4B419), goldSoft: hex(0xFFD56B),
    tide: hex(0x2B6CD9), sky: hex(0x7FB1FF), paper: hex(0xF2F7EF), ember: hex(0xFF8A2B), white: hex(0xFFF6D6),
  };
  const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  /* ---------- helpers ---------- */
  const R = Math.random;
  const gauss = () => { let u = 0, v = 0; while (!u) u = R(); while (!v) v = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const pick = arr => arr[(R() * arr.length) | 0];
  function make(fn) {
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const [x, y, z, c] = fn(i);
      const k = .85 + R() * .3;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      col[i * 3] = c[0] * k; col[i * 3 + 1] = c[1] * k; col[i * 3 + 2] = c[2] * k;
    }
    return { pos, col };
  }
  const rotX = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]; };
  const rotZ = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]; };

  /* ---------- text sampler for ΗΣΓ ---------- */
  function sampleText(str, width) {
    const cv = document.createElement('canvas');
    cv.width = 900; cv.height = 340;
    const g = cv.getContext('2d');
    g.fillStyle = '#fff';
    g.font = '900 290px "Arial Black", "Helvetica Neue", Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(str, 450, 180);
    const d = g.getImageData(0, 0, 900, 340).data;
    const pts = [];
    for (let y = 0; y < 340; y += 2) for (let x = 0; x < 900; x += 2) if (d[(y * 900 + x) * 4 + 3] > 128) pts.push([x, y]);
    const sc = width / 900;
    return () => { const p = pick(pts); return [(p[0] - 450) * sc + gauss() * .01, -(p[1] - 180) * sc, gauss() * .12, p[0] / 900]; };
  }

  /* ---------- shapes ---------- */
  const petalCols = [C.leaf, C.tide, C.gold];
  const shapes = {
    trillium: make(() => {
      const r = R();
      if (r < .6) {
        const k = (R() * 3) | 0;
        const t = Math.pow(R(), .8);
        const w = Math.sin(Math.PI * Math.pow(t, .7)) * .9;
        const along = .25 + t * 2.15, across = (R() * 2 - 1) * w * Math.sqrt(R());
        const a = -Math.PI / 2 + k * 2 * Math.PI / 3 + Math.PI;
        const x = Math.cos(a) * along - Math.sin(a) * across, y = Math.sin(a) * along + Math.cos(a) * across;
        const z = -.35 * t * t + gauss() * .06 + Math.abs(across) * .25;
        const edge = Math.abs(across) / (w + 1e-3);
        return [x, y, z, mixc(petalCols[k], C.paper, edge > .9 ? .35 : t * .15)];
      }
      if (r < .74) {
        const u = R() * Math.PI * 2, v = Math.acos(2 * R() - 1), rr = .38 * Math.cbrt(R());
        return [rr * Math.sin(v) * Math.cos(u), rr * Math.sin(v) * Math.sin(u), rr * Math.cos(v) + .15, mixc(C.goldSoft, C.white, R())];
      }
      const a = R() * Math.PI * 2, rad = 3 + gauss() * .045;
      const third = ((((a + Math.PI / 2) / (Math.PI * 2)) * 3 + 3) | 0) % 3;
      return [Math.cos(a) * rad, Math.sin(a) * rad, gauss() * .04, petalCols[third]];
    }),
    letters: (() => { const s = sampleText('ΗΣΓ', 6.2); return make(() => { const [x, y, z, u] = s(); return [x, y, z, u < .36 ? C.leaf : u < .64 ? C.gold : C.sky]; }); })(),
    helix: make(() => {
      const y = (R() * 2 - 1) * 3.2, a = y * 1.9, r = 1.05;
      const q = R();
      let p, c;
      if (q < .72) {
        const s = R() < .5 ? 0 : Math.PI;
        p = [Math.cos(a + s) * r + gauss() * .05, y, Math.sin(a + s) * r + gauss() * .05];
        c = s ? C.tide : C.leaf;
      } else {
        const yy = Math.round(y / .32) * .32, aa = yy * 1.9, t = R() * 2 - 1;
        p = [Math.cos(aa) * r * t, yy + gauss() * .015, Math.sin(aa) * r * t];
        c = Math.abs(t) < .5 ? C.goldSoft : C.gold;
      }
      return [...rotZ(p, .32), c];
    }),
    flame: make(() => {
      if (R() < .56) {
        const t = R(), y = .1 + t * 2.5;
        const rad = .78 * Math.sin(Math.PI * Math.pow(1 - t, 1.6)) * Math.pow(1 - t, .3);
        const a = R() * Math.PI * 2, rr = rad * Math.sqrt(R());
        const heat = 1 - rr / (rad + 1e-3);
        const c = t < .15 && heat < .5 ? C.tide : mixc(mixc(C.ember, C.gold, Math.min(1, t * 1.6)), C.white, heat * .8);
        return [Math.cos(a) * rr + Math.sin(t * 6) * .08, y - .2, Math.sin(a) * rr, c];
      }
      const q = R();
      if (q < .7) {
        const a = R() * Math.PI * 2, v = R() * Math.PI / 2;
        return [Math.cos(a) * Math.sin(v) * 1.9, -.35 - Math.cos(v) * .85, Math.sin(a) * Math.sin(v) * 1.1, mixc(C.leaf, C.leafDeep, R())];
      }
      if (q < .85) { const t = R(); return [1.8 + t * .8, -.4 + t * .45, gauss() * .06, C.leaf]; }
      const a = R() * Math.PI * 2; return [Math.cos(a) * .7, -1.25 + gauss() * .03, Math.sin(a) * .4, C.gold];
    }),
    heart: make(() => {
      const t = R() * Math.PI * 2, f = Math.sqrt(R());
      const x = 16 * Math.pow(Math.sin(t), 3), y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      const s = 2.4 / 17;
      const z = gauss() * .45 * (1 - f * f + .15);
      return [x * s * f, y * s * f + .3, z, f > .93 ? C.goldSoft : mixc(C.gold, C.leaf, R() * .55)];
    }),
    galaxy: make(() => {
      const k = (R() * 3) | 0, r = Math.pow(R(), 1.4) * 4.2;
      const a = k * 2 * Math.PI / 3 + r * 1.15 + gauss() * .22 / (r * .5 + .4);
      const p = [Math.cos(a) * r + gauss() * .12, gauss() * .12 * (1.2 - r / 4.2), Math.sin(a) * r + gauss() * .12];
      const c = r < .7 ? mixc(C.white, C.goldSoft, r) : mixc(petalCols[k], C.paper, R() * .25);
      return [...rotX(p, 1.3), c];
    }),
    ring: make(() => {
      const u = R() * Math.PI * 2, v = R() * Math.PI * 2, rr = .32 * Math.sqrt(R());
      const p = [(2.3 + rr * Math.cos(v)) * Math.cos(u), rr * Math.sin(v), (2.3 + rr * Math.cos(v)) * Math.sin(u)];
      const t = u / (Math.PI * 2) * 3, i = t | 0, f = t - i;
      const cs = [C.leaf, C.gold, C.tide, C.leaf];
      return [...rotX(p, 1.2), mixc(cs[i], cs[i + 1], f)];
    }),
    sphere: make(i => {
      const y = 1 - (i / (N - 1)) * 2, rad = Math.sqrt(1 - y * y), a = i * 2.39996;
      const r = 1.85 + (R() < .25 ? -R() * 1.4 : gauss() * .03);
      return [Math.cos(a) * rad * r, y * r, Math.sin(a) * rad * r, r < 1.7 ? C.goldSoft : mixc(C.leaf, C.sky, (y + 1) / 2)];
    }),
    insignia: make(() => {
      const q = R();
      const V = [0, 1, 2].map(k => [Math.cos(Math.PI / 2 + k * 2 * Math.PI / 3) * 1.75, Math.sin(Math.PI / 2 + k * 2 * Math.PI / 3) * 1.75]);
      if (q < .5) {
        const k = (R() * 3) | 0, ca = -Math.PI / 2 + k * 2 * Math.PI / 3 + Math.PI;
        const cx = Math.cos(ca) * 1.0, cy = Math.sin(ca) * 1.0, a = R() * Math.PI * 2, rad = 1.75 + gauss() * .035;
        return [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, gauss() * .05 + Math.sin(a * 3 + k) * .12, petalCols[k]];
      }
      if (q < .82) {
        const k = (R() * 3) | 0, a = V[k], b = V[(k + 1) % 3], t = R();
        return [a[0] + (b[0] - a[0]) * t + gauss() * .03, a[1] + (b[1] - a[1]) * t + gauss() * .03, gauss() * .04, C.goldSoft];
      }
      const M = [0, 1, 2].map(k => [(V[k][0] + V[(k + 1) % 3][0]) / 2, (V[k][1] + V[(k + 1) % 3][1]) / 2]);
      const k = (R() * 3) | 0, a = M[k], b = M[(k + 1) % 3], t = R();
      return [a[0] + (b[0] - a[0]) * t + gauss() * .025, a[1] + (b[1] - a[1]) * t + gauss() * .025, gauss() * .04, C.gold];
    }),
    wave: make(() => {
      const x = (R() * 2 - 1) * 6, z = (R() * 2 - 1) * 3.2;
      const y = Math.sin(x * .9) * .35 + Math.cos(z * 1.4 + x * .3) * .25;
      return [x, y - 1.2, z, mixc(mixc(C.leaf, C.gold, (x + 6) / 12), C.tide, Math.max(0, z / 3.2) * .6)];
    }),
    bloom: make(() => {
      const u = R() * Math.PI * 2, v = Math.acos(2 * R() - 1);
      const streak = Math.pow(R(), .35);
      const r = (R() < .82 ? 3.1 * streak : .35 * Math.cbrt(R()));
      const c = r < .5 ? C.white : pick([C.leaf, C.gold, C.goldSoft, C.tide, C.sky, C.paper]);
      return [r * Math.sin(v) * Math.cos(u), r * Math.sin(v) * Math.sin(u), r * Math.cos(v), c];
    }),
    dust: make(() => [(R() * 2 - 1) * 9, (R() * 2 - 1) * 5, (R() * 2 - 1) * 4 - 1, mixc(pick([C.leaf, C.gold, C.tide]), C.forest || [0.02, .07, .05], .55)]),
  };
  const origin = make(() => [gauss() * .04, gauss() * .04, gauss() * .04, C.white]);

  /* layout per shape: x/y offset (world units at 16:9), scale, spin mode, opacity */
  const layout = {
    trillium: { x: 2.4, y: 0, s: 1, spin: false, o: 1 },
    letters: { x: 3.3, y: .6, s: .62, spin: false, o: .9 },
    helix: { x: 2.7, y: 0, s: 1, spin: true, o: 1 },
    flame: { x: -2.7, y: -.2, s: 1, spin: true, o: 1 },
    heart: { x: 2.9, y: 0, s: 1, spin: false, o: 1 },
    galaxy: { x: 1.4, y: -.6, s: 1.1, spin: true, o: .5 },
    ring: { x: 0, y: .1, s: 1.15, spin: true, o: .55 },
    sphere: { x: -2.5, y: 0, s: .95, spin: true, o: 1 },
    insignia: { x: 2.6, y: 0, s: 1, spin: false, o: 1 },
    wave: { x: 0, y: -1, s: 1, spin: false, o: .5 },
    bloom: { x: 0, y: .3, s: 1.1, spin: true, o: .6 },
    dust: { x: 0, y: 0, s: 1, spin: true, o: .6 },
  };

  /* ---------- geometry & material ---------- */
  const geo = new THREE.BufferGeometry();
  const aFrom = new THREE.BufferAttribute(new Float32Array(origin.pos), 3);
  const aTo = new THREE.BufferAttribute(new Float32Array(origin.pos), 3);
  const aCFrom = new THREE.BufferAttribute(new Float32Array(origin.col), 3);
  const aCTo = new THREE.BufferAttribute(new Float32Array(origin.col), 3);
  const rand = new Float32Array(N * 3);
  for (let i = 0; i < rand.length; i++) rand[i] = R();
  geo.setAttribute('position', aTo);
  geo.setAttribute('aFrom', aFrom); geo.setAttribute('aTo', aTo);
  geo.setAttribute('aCFrom', aCFrom); geo.setAttribute('aCTo', aCTo);
  geo.setAttribute('aRand', new THREE.BufferAttribute(rand, 3));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50);

  const U = {
    uTime: { value: 0 }, uProgress: { value: 1 }, uSize: { value: innerWidth < 760 ? 34 : 30 }, uPR: { value: PR },
    uBreath: { value: 1 }, uWave: { value: 0 }, uJitter: { value: reduced ? 0 : 1 },
    uMouse: { value: new THREE.Vector3(99, 99, 0) }, uMouseK: { value: 0 },
    uShockT: { value: -100 }, uShockO: { value: new THREE.Vector3() }, uOpacity: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      uniform float uTime,uProgress,uSize,uPR,uBreath,uWave,uJitter,uMouseK,uShockT;
      uniform vec3 uMouse,uShockO;
      attribute vec3 aFrom,aTo,aCFrom,aCTo,aRand;
      varying vec3 vCol; varying float vA;
      float ease(float t){return t<.5?4.*t*t*t:1.-pow(-2.*t+2.,3.)/2.;}
      void main(){
        float p=ease(clamp((uProgress-aRand.x*.35)/.65,0.,1.));
        vec3 sw=normalize(aRand-.5+1e-4);
        vec3 pos=mix(aFrom,aTo,p)+sw*sin(p*3.14159)*(1.2+aRand.y*1.6);
        pos*=uBreath;
        pos+=vec3(sin(uTime*.7+aRand.x*50.),cos(uTime*.6+aRand.y*50.),sin(uTime*.5+aRand.z*50.))*.035*uJitter;
        pos.y+=sin(pos.x*1.1+uTime*1.3)*cos(pos.z*1.3+uTime*.9)*.45*uWave;
        vec4 w=modelMatrix*vec4(pos,1.);
        vec2 d=w.xy-uMouse.xy; float dl=length(d);
        w.xy+=d/(dl+1e-4)*smoothstep(1.5,0.,dl)*.6*uMouseK;
        float age=uTime-uShockT; vec3 so=w.xyz-uShockO; float sd=length(so);
        float s=exp(-pow(sd-age*7.,2.)*1.2)*exp(-age*1.1)*step(0.,age);
        w.xyz+=so/(sd+1e-4)*s*1.1;
        vec4 mv=viewMatrix*w;
        gl_Position=projectionMatrix*mv;
        gl_PointSize=uSize*uPR*(.45+aRand.y*.9)*(1.+s*1.6)/-mv.z;
        vCol=mix(aCFrom,aCTo,p)*(1.+s*1.4);
        vA=.5+aRand.z*.5;
      }`,
    fragmentShader: /* glsl */`
      uniform float uOpacity; varying vec3 vCol; varying float vA;
      void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,0.,d); a*=a; gl_FragColor=vec4(vCol,a*vA*uOpacity); }`,
  });
  const points = new THREE.Points(geo, mat);
  const spinner = new THREE.Group();
  const holder = new THREE.Group();
  spinner.add(points); holder.add(spinner); scene.add(holder);

  /* ---------- post ---------- */
  let composer = null;
  if (wantBloom && EffectComposer) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .8, .55, .08));
    composer.addPass(new OutputPass());
  }

  /* ---------- morphing ---------- */
  let current = null, progTween = null, spinMode = false, spinBase = 0;
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  function bake() {
    const p = U.uProgress.value, F = aFrom.array, T = aTo.array, CF = aCFrom.array, CT = aCTo.array;
    if (p >= 1) { F.set(T); CF.set(CT); return; }
    for (let i = 0; i < N; i++) {
      const i3 = i * 3, rx = rand[i3], ry = rand[i3 + 1], rz = rand[i3 + 2];
      const pp = ease(Math.min(1, Math.max(0, (p - rx * .35) / .65)));
      let sx = rx - .5 + 1e-4, sy = ry - .5 + 1e-4, sz = rz - .5 + 1e-4;
      const sl = Math.hypot(sx, sy, sz); sx /= sl; sy /= sl; sz /= sl;
      const amp = Math.sin(pp * Math.PI) * (1.2 + ry * 1.6);
      F[i3] = F[i3] + (T[i3] - F[i3]) * pp + sx * amp;
      F[i3 + 1] = F[i3 + 1] + (T[i3 + 1] - F[i3 + 1]) * pp + sy * amp;
      F[i3 + 2] = F[i3 + 2] + (T[i3 + 2] - F[i3 + 2]) * pp + sz * amp;
      for (let j = 0; j < 3; j++) CF[i3 + j] = CF[i3 + j] + (CT[i3 + j] - CF[i3 + j]) * pp;
    }
  }
  function frame(name) {
    const L = layout[name], a = innerWidth / innerHeight;
    const k = Math.min(1, Math.max(0, (a - .9) / .8));
    const sMobile = Math.max(.42, Math.min(1, a / 1.5));
    return { x: L.x * k * Math.min(1, a / 1.78), y: L.y, s: L.s * sMobile, o: L.o * (a < .9 ? .42 : 1) };
  }
  function place(name, dur) {
    const f = frame(name);
    if (!hasGSAP) { holder.position.set(f.x, f.y, 0); holder.scale.setScalar(f.s); U.uOpacity.value = f.o; return; }
    gsap.to(holder.position, { x: f.x, y: f.y, duration: dur, ease: 'power3.inOut', overwrite: true });
    gsap.to(holder.scale, { x: f.s, y: f.s, z: f.s, duration: dur, ease: 'power3.inOut', overwrite: true });
    gsap.to(U.uOpacity, { value: f.o, duration: dur, overwrite: true });
  }
  function morph(name, dur = 2) {
    if (!shapes[name] || name === current) return;
    current = name;
    bake();
    aTo.array.set(shapes[name].pos); aCTo.array.set(shapes[name].col);
    aFrom.needsUpdate = aTo.needsUpdate = aCFrom.needsUpdate = aCTo.needsUpdate = true;
    const d = reduced ? .01 : dur;
    progTween && progTween.kill();
    U.uProgress.value = 0;
    if (hasGSAP) {
      progTween = gsap.to(U.uProgress, { value: 1, duration: d, ease: 'none' });
      gsap.to(U.uWave, { value: name === 'wave' ? 1 : 0, duration: 1.2 });
    } else { U.uProgress.value = 1; U.uWave.value = name === 'wave' ? 1 : 0; }
    place(name, reduced ? 0 : 1.6);
    const wantSpin = layout[name].spin;
    if (spinMode && !wantSpin && hasGSAP) {
      const target = Math.round(spinBase / (Math.PI * 2)) * Math.PI * 2;
      const o = { v: spinBase };
      gsap.to(o, { v: target, duration: 1.6, ease: 'power3.inOut', onUpdate: () => { spinBase = o.v; } });
    }
    spinMode = wantSpin;
  }

  /* ---------- pointer ---------- */
  const mouseNDC = { x: 0, y: 0 }, tilt = { x: 0, y: 0 };
  let lastMove = -10;
  const tmp = new THREE.Vector3();
  function toWorld(nx, ny, out) {
    tmp.set(nx, ny, .5).unproject(camera).sub(camera.position).normalize();
    const t = -camera.position.z / tmp.z;
    return out.copy(camera.position).addScaledVector(tmp, t);
  }
  addEventListener('pointermove', e => {
    mouseNDC.x = (e.clientX / innerWidth) * 2 - 1;
    mouseNDC.y = -(e.clientY / innerHeight) * 2 + 1;
    toWorld(mouseNDC.x, mouseNDC.y, U.uMouse.value);
    lastMove = U.uTime.value;
  }, { passive: true });
  addEventListener('pointerdown', e => {
    if (e.target.closest('a,button,dialog,input,label,summary')) return;
    const nx = (e.clientX / innerWidth) * 2 - 1, ny = -(e.clientY / innerHeight) * 2 + 1;
    toWorld(nx, ny, U.uShockO.value);
    U.uShockT.value = U.uTime.value;
  });

  /* ---------- resize ---------- */
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    composer && composer.setSize(w, h);
    if (current) place(current, .6);
  }
  resize();
  addEventListener('resize', resize);

  /* ---------- loop ---------- */
  const clock = new THREE.Clock();
  function tick() {
    const dt = Math.min(clock.getDelta(), .05);
    U.uTime.value += dt;
    const t = U.uTime.value;
    const active = t - lastMove < 1.6 && !reduced;
    U.uMouseK.value += ((active ? 1 : 0) - U.uMouseK.value) * .06;
    U.uBreath.value += (fx.breath - U.uBreath.value) * .12;
    fx.velocity *= .92;
    if (!reduced) {
      if (spinMode) spinBase += dt * (.16 + fx.velocity * 1.4);
      tilt.x += (-mouseNDC.y * .25 - tilt.x) * .04;
      tilt.y += (mouseNDC.x * .35 - tilt.y) * .04;
      spinner.rotation.y = spinBase + tilt.y + (spinMode ? 0 : Math.sin(t * .35) * .3);
      spinner.rotation.x = tilt.x + Math.sin(t * .27) * .06;
    }
    composer ? composer.render() : renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  return { morph };
}

/* ------------------------------------------------------------------ */
/* UI motion                                                           */
/* ------------------------------------------------------------------ */
function setShape(name, dur) {
  if (fx.api && fx.introDone) fx.api.morph(name, dur);
  else fx.pending = name;
}

function heroIntro() {
  if (!hasGSAP || reduced) return;
  gsap.from('.hero .char', { yPercent: 115, rotate: 12, duration: 1.1, ease: 'expo.out', stagger: .035 });
  gsap.from(['.hero-kicker', '.hero-sub', '.hero-ctas', '.scroll-hint'], { y: 30, opacity: 0, duration: 1, ease: 'power3.out', stagger: .1, delay: .35 });
  gsap.from('.nav', { opacity: 0, duration: 1, ease: 'power2.out', delay: .3, clearProps: 'opacity' });
}

function scrollMotion() {
  if (!hasGSAP) return;
  gsap.registerPlugin(ST);

  /* progress bar */
  gsap.to('.progress', { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: .3 } });

  /* nav */
  const nav = $('#nav');
  let lastY = 0;
  ST.create({
    start: 0, end: 'max',
    onUpdate(self) {
      const y = self.scroll();
      nav.classList.toggle('scrolled', y > 40);
      nav.classList.toggle('hide', y > 400 && y > lastY && !nav.contains(document.activeElement));
      lastY = y;
      fx.velocity = Math.min(2, Math.abs(self.getVelocity()) / 2500);
    },
  });

  if (reduced) {
    $$('[data-shape]').forEach(sec => ST.create({ trigger: sec, start: 'top 55%', end: 'bottom 55%', onToggle: s => s.isActive && setShape(sec.dataset.shape) }));
    $$('.pillar[data-shape]').forEach(p => ST.create({ trigger: p, start: 'top 55%', end: 'bottom 55%', onToggle: s => s.isActive && setShape(p.dataset.shape) }));
    $$('.tl-item').forEach(li => li.classList.add('lit'));
    $('.timeline').style.setProperty('--fill', 1);
    return;
  }

  /* hero lines drift apart on scroll */
  const lines = $$('.hero-title .line');
  gsap.to(lines[0], { xPercent: -18, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
  gsap.to(lines[1], { xPercent: 14, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
  gsap.to(lines[2], { xPercent: -8, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });

  /* marquee */
  $$('.mq-inner').forEach(el => { el.innerHTML += el.innerHTML; });
  const mq = $$('.mq-inner').map((el, i) => gsap.fromTo(el, { xPercent: i ? -50 : 0 }, { xPercent: i ? 0 : -50, duration: 22, ease: 'none', repeat: -1 }));
  ST.create({ start: 0, end: 'max', onUpdate: self => { const v = 1 + Math.min(5, Math.abs(self.getVelocity()) / 400); mq.forEach(t => gsap.to(t, { timeScale: v, duration: .2, overwrite: true, onComplete: () => gsap.to(t, { timeScale: 1, duration: .8 }) })); } });

  /* statement word reveal */
  gsap.to('.statement .w', { opacity: 1, stagger: .1, ease: 'none', scrollTrigger: { trigger: '.statement', start: 'top 80%', end: 'bottom 45%', scrub: true } });
  gsap.from('.fact', { y: 40, opacity: 0, stagger: .08, duration: .8, ease: 'power3.out', scrollTrigger: { trigger: '.facts', start: 'top 85%' } });

  /* pillars — pinned horizontal travel */
  const track = $('.pillars-track');
  const pillars = $$('.pillar');
  const dots = $$('.pillar-dots span');
  let pIdx = -1, pActive = false;
  const pillarShape = i => pillars[i].dataset.shape;
  const horiz = gsap.to(track, {
    x: () => -(track.scrollWidth - innerWidth), ease: 'none',
    scrollTrigger: {
      trigger: '.pillars', pin: true, scrub: .8, invalidateOnRefresh: true,
      end: () => '+=' + (track.scrollWidth - innerWidth) * 1.15,
      onToggle: s => { pActive = s.isActive; if (pActive) setShape(pillarShape(Math.max(0, pIdx))); },
      onUpdate: s => {
        const i = Math.min(2, Math.round(s.progress * 2));
        if (i !== pIdx) { pIdx = i; dots.forEach((d, j) => d.classList.toggle('on', j === i)); if (pActive) setShape(pillarShape(i)); }
      },
    },
  });
  pillars.forEach((p, i) => {
    gsap.from(p.querySelector('.pillar-copy').children, {
      y: 60, opacity: 0, stagger: .08, ease: 'power3.out', duration: 1,
      scrollTrigger: i === 0
        ? { trigger: '.pillars', start: 'top 60%', toggleActions: 'play none none reverse' }
        : { trigger: p, containerAnimation: horiz, start: 'left 70%', toggleActions: 'play none none reverse' },
    });
  });

  /* section → particle shape */
  $$('section[data-shape], footer[data-shape]').forEach(sec => {
    if (sec.classList.contains('pillars')) return;
    ST.create({ trigger: sec, start: 'top 55%', end: 'bottom 55%', onToggle: s => s.isActive && setShape(sec.dataset.shape) });
  });

  /* count up */
  $$('.stat-num').forEach(el => {
    const n = +el.dataset.count, suf = el.dataset.suffix || '';
    const o = { v: 0 };
    el.textContent = '0' + suf;
    ST.create({ trigger: el, start: 'top 85%', once: true, onEnter: () => gsap.to(o, { v: n, duration: 2.2, ease: 'expo.out', onUpdate: () => { el.textContent = Math.round(o.v) + suf; } }) });
  });
  gsap.from('.stat', { y: 60, opacity: 0, stagger: .12, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: '.stats', start: 'top 85%' } });

  /* highlight rings */
  gsap.from('.ring-btn', { scale: .4, opacity: 0, rotate: -40, stagger: .1, duration: 1.1, ease: 'back.out(2)', scrollTrigger: { trigger: '.rings', start: 'top 85%' } });

  /* crest symbols */
  gsap.from('.symbols li', { x: -50, opacity: 0, stagger: .12, duration: .9, ease: 'power3.out', scrollTrigger: { trigger: '.symbols', start: 'top 80%' } });

  /* timeline */
  const tl = $('.timeline');
  ST.create({ trigger: tl, start: 'top 65%', end: 'bottom 65%', scrub: true, onUpdate: s => tl.style.setProperty('--fill', s.progress.toFixed(3)) });
  $$('.tl-item').forEach(li => ST.create({ trigger: li, start: 'top 65%', onEnter: () => li.classList.add('lit'), onLeaveBack: () => li.classList.remove('lit') }));

  /* join */
  gsap.from('.join-title', { scale: .7, opacity: 0, duration: 1.3, ease: 'expo.out', scrollTrigger: { trigger: '.join', start: 'top 70%' } });
  gsap.from('.steps li', { y: 50, opacity: 0, rotate: 3, stagger: .1, duration: .9, ease: 'power3.out', scrollTrigger: { trigger: '.steps', start: 'top 85%' } });
  gsap.from('.foot-mark', { yPercent: 40, opacity: 0, duration: 1.4, ease: 'expo.out', scrollTrigger: { trigger: '.footer', start: 'top 90%' } });
}

/* ------------------------------------------------------------------ */
/* Cursor + magnetic buttons                                           */
/* ------------------------------------------------------------------ */
function cursor() {
  if (!finePointer || reduced) return;
  document.body.classList.add('has-cursor');
  const glow = $('.cursor-glow'), ring = $('.cursor-ring');
  let mx = innerWidth / 2, my = innerHeight / 2, gx = mx, gy = my, rx = mx, ry = my;
  addEventListener('pointermove', e => { mx = e.clientX; my = e.clientY; }, { passive: true });
  document.addEventListener('pointerover', e => ring.classList.toggle('hot', !!e.target.closest('a,button')));
  (function loop() {
    gx += (mx - gx) * .08; gy += (my - gy) * .08; rx += (mx - rx) * .3; ry += (my - ry) * .3;
    glow.style.transform = `translate(${gx}px,${gy}px)`;
    ring.style.transform = `translate(${rx}px,${ry}px)`;
    requestAnimationFrame(loop);
  })();
  $$('.magnetic').forEach(el => {
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--x', ((e.clientX - r.left - r.width / 2) * .3) + 'px');
      el.style.setProperty('--y', ((e.clientY - r.top - r.height / 2) * .4) + 'px');
    });
    el.addEventListener('pointerleave', () => { el.style.setProperty('--x', '0px'); el.style.setProperty('--y', '0px'); });
  });
}

/* ------------------------------------------------------------------ */
/* Confetti                                                            */
/* ------------------------------------------------------------------ */
const confetti = (() => {
  const cv = $('#confetti'), g = cv.getContext('2d');
  const cols = ['#3DBE6B', '#F4B419', '#2B6CD9', '#FFD56B', '#F2F7EF'];
  let parts = [], running = false;
  const size = () => { cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio; };
  size(); addEventListener('resize', size);
  function step() {
    g.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    g.clearRect(0, 0, innerWidth, innerHeight);
    parts = parts.filter(p => p.y < innerHeight + 40 && p.life-- > 0);
    for (const p of parts) {
      p.vy += .25; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c;
      if (p.shape) { g.beginPath(); g.arc(0, 0, p.s / 2, 0, Math.PI * 2); g.fill(); }
      else g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2 * (1 + Math.sin(p.r * 3)));
      g.restore();
    }
    if (parts.length) requestAnimationFrame(step); else { running = false; g.clearRect(0, 0, innerWidth, innerHeight); }
  }
  return (x, y, n = 160) => {
    if (reduced) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 4 + Math.random() * 12;
      parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 8, r: Math.random() * 6, vr: (Math.random() - .5) * .4, s: 6 + Math.random() * 8, c: cols[(Math.random() * cols.length) | 0], shape: Math.random() < .3, life: 260 });
    }
    if (!running) { running = true; requestAnimationFrame(step); }
  };
})();

$$('#join-btn, .hero-ctas .btn-gold').forEach(b => b.addEventListener('click', e => {
  const r = b.getBoundingClientRect();
  confetti(r.left + r.width / 2, r.top + r.height / 2, 220);
}));
$('.brand').addEventListener('click', () => {
  const m = $('.brand .mark');
  if (hasGSAP && !reduced) gsap.fromTo(m, { rotate: 0 }, { rotate: 720, duration: 1.2, ease: 'expo.out' });
});

/* ------------------------------------------------------------------ */
/* Box breathing                                                       */
/* ------------------------------------------------------------------ */
(() => {
  const btn = $('#breathe-btn'), phaseEl = $('.breathe-phase'), countEl = $('.breathe-count'), ringEl = $('.breathe-ring');
  const PH = ['Breathe in', 'Hold', 'Breathe out', 'Hold'];
  let on = false, t0 = 0, lastPhase = -1;
  const ease = t => .5 - Math.cos(Math.PI * t) / 2;
  function loop(now) {
    if (!on) return;
    const el = (now - t0) / 1000, ph = Math.floor(el / 4) % 4, f = (el % 4) / 4;
    const k = ph === 0 ? ease(f) : ph === 1 ? 1 : ph === 2 ? 1 - ease(f) : 0;
    ringEl.style.transform = `scale(${.6 + .4 * k})`;
    fx.breath = 1 + .32 * k;
    if (ph !== lastPhase) { phaseEl.textContent = PH[ph]; lastPhase = ph; }
    countEl.textContent = 4 - Math.floor(el % 4);
    requestAnimationFrame(loop);
  }
  btn.addEventListener('click', () => {
    on = !on;
    btn.setAttribute('aria-pressed', on);
    btn.textContent = on ? 'Stop breathing exercise' : 'Start breathing';
    if (on) { setShape('sphere'); t0 = performance.now(); lastPhase = -1; requestAnimationFrame(loop); }
    else { fx.breath = 1; phaseEl.textContent = 'Nice work. Come back anytime.'; countEl.textContent = ''; ringEl.style.transform = 'scale(.6)'; }
  });
})();

/* ------------------------------------------------------------------ */
/* Highlight story viewer                                              */
/* ------------------------------------------------------------------ */
const STORIES = {
  events: {
    title: 'Events!', bg: 'radial-gradient(120% 90% at 20% 0%,#3a8a4d,#0c2a17)', slides: [
      { e: '🌍', h: 'Health events, all year long', p: 'Tabling, wellness pop-ups and service projects around campus.' },
      { e: '📍', h: 'Look for green and gold', p: 'New events land on @eta_sigma_gamma_su first. Turn on post notifications so you don’t miss one.' },
      { e: '🙌', h: 'Bring a friend', p: 'Public health is a team sport.' },
    ],
  },
  wellbeing: {
    title: 'Wellbeing 🌼', bg: 'radial-gradient(120% 90% at 80% 0%,#1e5a3a,#06180f)', slides: [
      { e: '😴', h: 'Sleep is a health behavior', p: 'The CDC recommends at least 7 hours a night for adults. Your 8 a.m. will thank you.' },
      { e: '🚶', h: 'Move 150 minutes a week', p: 'That’s the CDC’s guideline for moderate activity. Walking across campus counts.' },
      { e: '💧', h: 'Carry a water bottle', p: 'Refill it between classes. It’s the easiest habit on this list.' },
      { e: '🔦', h: 'Walking late?', p: 'Share your location with a friend and stick to lit paths.' },
    ],
  },
  selfcare: {
    title: 'Self Care!', bg: 'radial-gradient(120% 90% at 50% 0%,#7cc0d8,#1f4f66)', slides: [
      { e: '🫁', h: 'Box breathing', p: 'In for 4, hold for 4, out for 4, hold for 4. There’s a guided version further down this page.' },
      { e: '🖐️', h: 'Try 5-4-3-2-1', p: 'Name 5 things you see, 4 you can touch, 3 you hear, 2 you smell and 1 you taste.' },
      { e: '🤍', h: 'Be kind to your mind', p: 'If you need to talk to someone right now, call or text 988 to reach the Suicide & Crisis Lifeline. SU’s Counseling Center is there for students, too.' },
    ],
  },
  inductees: {
    title: 'Inductees', confetti: true, bg: 'radial-gradient(120% 90% at 50% 10%,#2a5a3c,#04110C)', slides: [
      { e: '🕯️', h: 'Welcome, new Gammans', p: 'Every year, new members are initiated at a ceremony with the lamp of learning.' },
      { e: '🎓', h: 'Who can join', p: 'Public Health majors and Health minors who meet the chapter’s requirements.' },
      { e: '✍️', h: 'Your turn', p: 'Fill out the interest form linked at the bottom of this page.' },
    ],
  },
};
(() => {
  const dlg = $('#story');
  if (!dlg || typeof dlg.showModal !== 'function') return;
  const bars = $('.st-bars', dlg), slideEl = $('.st-slide', dlg), titleEl = $('.st-title', dlg), card = $('.st-card', dlg);
  let story = null, idx = 0, timer = null, barTween = null, opener = null;
  function render() {
    const s = story.slides[idx];
    slideEl.innerHTML = `<div class="st-emoji">${s.e}</div><h3>${s.h}</h3><p>${s.p}</p>`;
    $$('i b', bars).forEach((b, j) => { b.style.width = j < idx ? '100%' : '0%'; });
    const bar = $$('i b', bars)[idx];
    barTween && barTween.kill(); clearTimeout(timer);
    if (hasGSAP && !reduced) {
      gsap.fromTo(slideEl.children, { y: 30, opacity: 0 }, { y: 0, opacity: 1, stagger: .07, duration: .5, ease: 'power3.out' });
      barTween = gsap.fromTo(bar, { width: '0%' }, { width: '100%', duration: 5.5, ease: 'none', onComplete: next });
    } else { bar.style.width = '100%'; }
  }
  function next() { if (idx < story.slides.length - 1) { idx++; render(); } else dlg.close(); }
  function prev() { if (idx > 0) { idx--; render(); } }
  function open(key, btn) {
    story = STORIES[key]; idx = 0; opener = btn;
    card.style.background = story.bg;
    titleEl.textContent = story.title;
    bars.innerHTML = story.slides.map(() => '<i><b></b></i>').join('');
    dlg.showModal();
    if (hasGSAP && !reduced) gsap.fromTo(card, { scale: .6, opacity: 0, rotate: -6 }, { scale: 1, opacity: 1, rotate: 0, duration: .6, ease: 'back.out(1.6)' });
    render();
    if (story.confetti) setTimeout(() => confetti(innerWidth / 2, innerHeight * .35, 240), 250);
  }
  $$('.ring-btn').forEach(b => b.addEventListener('click', () => open(b.dataset.story, b)));
  $('.st-next', dlg).addEventListener('click', next);
  $('.st-prev', dlg).addEventListener('click', prev);
  $('.st-close', dlg).addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('keydown', e => { if (e.key === 'ArrowRight') next(); if (e.key === 'ArrowLeft') prev(); });
  dlg.addEventListener('close', () => { barTween && barTween.kill(); opener && opener.focus(); });
})();

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */
const particlesReady = initParticles().then(api => {
  fx.api = api;
  return api;
});

scrollMotion();
cursor();

runLoader().then(async () => {
  heroIntro();
  const api = await particlesReady;
  fx.introDone = true;
  if (api) {
    api.morph(fx.pending || 'trillium', 2.6);
    fx.pending = null;
  }
  hasGSAP && ST.refresh();
});
