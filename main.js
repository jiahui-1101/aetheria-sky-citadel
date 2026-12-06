import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

// ---------- renderer / scene ----------
const BASE = import.meta.env.BASE_URL;
const isMobile = matchMedia('(max-width: 760px)').matches || navigator.maxTouchPoints > 1;
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, isMobile ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.fog = new THREE.FogExp2(0xcfe3f7, 0.0014);

const camera = new THREE.PerspectiveCamera(isMobile ? 62 : 48, innerWidth / innerHeight, 0.1, 2000);
camera.position.set(0, 28, 70);

const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 22, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.minDistance = 38;
controls.maxDistance = 140;
controls.maxPolarAngle = Math.PI * 0.68;
controls.enablePan = false;

// ---------- time-of-day palettes ----------
const PALETTES = {
  day:    { top: 0x1f63c9, mid: 0x6faeea, bottom: 0xdcecfb, sun: 0xfff3dc, sunI: 3.0, hemiSky: 0xcfe6ff, hemiGround: 0x6b8a4e, fog: 0xcfe3f7, cloud: 0xffffff, shade: 0xd6e2f0, exposure: 1.05, label: '☀ Day' },
  sunset: { top: 0x3b4f9a, mid: 0xf2a27a, bottom: 0xffd9a8, sun: 0xffb070, sunI: 2.6, hemiSky: 0xffc9a0, hemiGround: 0x5a4a6a, fog: 0xf3c7a8, cloud: 0xffe3cf, shade: 0xc08aa0, exposure: 1.0, label: '☾ Sunset' },
  night:  { top: 0x050a1f, mid: 0x172a5a, bottom: 0x35508a, sun: 0x9fb8ff, sunI: 0.7, hemiSky: 0x34457a, hemiGround: 0x101828, fog: 0x1c2a4e, cloud: 0x55628c, shade: 0x1f2850, exposure: 0.95, label: '✧ Night' },
};
const ORDER = ['day', 'sunset', 'night'];
let paletteIdx = 0;
const cur = {}; // live interpolated colours
for (const k of ['top', 'mid', 'bottom', 'sun', 'hemiSky', 'hemiGround', 'fog', 'cloud', 'shade']) cur[k] = new THREE.Color(PALETTES.day[k]);
let curSunI = PALETTES.day.sunI, curExposure = PALETTES.day.exposure, nightAmt = 0;

// ---------- sky dome ----------
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: cur.top }, mid: { value: cur.mid }, bottom: { value: cur.bottom }, sunDir: { value: new THREE.Vector3() }, sunCol: { value: cur.sun }, night: { value: 0 }, time: { value: 0 } },
  vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
  fragmentShader: `uniform vec3 top, mid, bottom, sunCol, sunDir; uniform float night, time; varying vec3 vDir;
    float hash(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
    void main(){ float h = vDir.y;
      vec3 c = mix(bottom, mid, smoothstep(-0.05, 0.25, h)); c = mix(c, top, smoothstep(0.25, 0.85, h));
      float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
      c += sunCol * (pow(s, 900.0) * 6.0 + pow(s, 24.0) * 0.35 + pow(s, 4.0) * 0.12);
      vec3 g = floor(vDir * 380.0); float st = step(0.9975, hash(g)) * smoothstep(0.0, 0.3, h);
      st *= 0.6 + 0.4 * sin(time * 2.0 + hash(g) * 50.0);
      c += vec3(st) * night;
      gl_FragColor = vec4(c, 1.0); }`,
});
scene.add(new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), skyMat));

// ---------- lights ----------
const hemi = new THREE.HemisphereLight(cur.hemiSky, cur.hemiGround, 1.1);
scene.add(hemi);
const sun = new THREE.DirectionalLight(cur.sun, curSunI);
sun.position.set(-60, 90, 50);
sun.castShadow = true;
sun.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 260 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun);
skyMat.uniforms.sunDir.value.copy(sun.position).normalize();

// glow light inside lighthouses at night

// ---------- helpers ----------
const rand = (a, b) => a + Math.random() * (b - a);
function mulberry(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rng = mulberry(7);

function softTexture(draw, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const glowTex = softTexture((g, s) => {
  const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, s, s);
}, 64);
const puffTex = softTexture((g, s) => {
  // billowy cloud puff: many overlapping soft circles
  for (let i = 0; i < 26; i++) {
    const x = s * (0.25 + rng() * 0.5), y = s * (0.3 + rng() * 0.4), rad = s * (0.12 + rng() * 0.2);
    const r = g.createRadialGradient(x, y, 0, x, y, rad);
    r.addColorStop(0, 'rgba(255,255,255,.55)'); r.addColorStop(0.6, 'rgba(255,255,255,.22)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
}, 256);

// ---------- clouds (layered billboards with shading) ----------
const cloudMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: true,
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: puffTex }, lit: { value: cur.cloud }, shade: { value: cur.shade } }]),
  vertexShader: `#include <fog_pars_vertex>
    attribute vec3 offset; attribute vec2 scl; attribute float alpha; attribute float shadeAmt; varying vec2 vUv; varying float vA; varying float vS;
    void main(){ vUv = uv; vA = alpha; vS = shadeAmt;
      vec4 mv = modelViewMatrix * vec4(offset, 1.0); mv.xy += position.xy * scl; vec4 mvPosition = mv; gl_Position = projectionMatrix * mv;
      #include <fog_vertex>
    }`,
  fragmentShader: `#include <fog_pars_fragment>
    uniform sampler2D map; uniform vec3 lit, shade; varying vec2 vUv; varying float vA; varying float vS;
    void main(){ vec4 t = texture2D(map, vUv); vec3 col = mix(lit, shade, clamp(vS * 0.8 + pow(1.0 - vUv.y, 1.5) * 0.7, 0.0, 1.0));
      gl_FragColor = vec4(col, t.a * vA);
      #include <fog_fragment>
    }`,
});
const cloudGroups = [];
function makeCloudBank(count, center, spread, size, alpha, drift) {
  const geo = new THREE.InstancedBufferGeometry();
  const base = new THREE.PlaneGeometry(1, 1);
  geo.index = base.index; geo.attributes.position = base.attributes.position; geo.attributes.uv = base.attributes.uv;
  const off = new Float32Array(count * 3), scl = new Float32Array(count * 2), al = new Float32Array(count), sh = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const ox = (rng() - 0.5) * spread.x, oy = (rng() - 0.3) * spread.y, oz = (rng() - 0.5) * spread.z;
    off.set([center.x + ox, center.y + oy, center.z + oz], i * 3);
    const s = size * (0.6 + rng() * 0.8); scl.set([s * (1.2 + rng() * 0.6), s], i * 2);
    al[i] = alpha * (0.55 + rng() * 0.45); sh[i] = Math.max(0, -oy / spread.y) * 0.9;
  }
  geo.setAttribute('offset', new THREE.InstancedBufferAttribute(off, 3));
  geo.setAttribute('scl', new THREE.InstancedBufferAttribute(scl, 2));
  geo.setAttribute('alpha', new THREE.InstancedBufferAttribute(al, 1));
  geo.setAttribute('shadeAmt', new THREE.InstancedBufferAttribute(sh, 1));
  geo.instanceCount = count;
  const m = new THREE.Mesh(geo, cloudMat); m.frustumCulled = false; m.renderOrder = 2;
  m.userData.drift = drift; scene.add(m); cloudGroups.push(m); return m;
}
const C = isMobile ? 0.6 : 1;
// big cumulus towers behind, mid banks, a low sea of cloud
makeCloudBank(Math.round(70 * C), new THREE.Vector3(-130, 10, -230), new THREE.Vector3(80, 40, 30), 46, 0.9, 0.6);
makeCloudBank(Math.round(70 * C), new THREE.Vector3(140, 14, -230), new THREE.Vector3(80, 45, 30), 48, 0.9, 0.5);
makeCloudBank(Math.round(50 * C), new THREE.Vector3(0, 95, -320), new THREE.Vector3(420, 30, 30), 60, 0.5, 0.3);
makeCloudBank(Math.round(90 * C), new THREE.Vector3(0, -22, -40), new THREE.Vector3(420, 6, 260), 34, 0.95, 0.9);
makeCloudBank(Math.round(30 * C), new THREE.Vector3(-70, -10, -60), new THREE.Vector3(40, 8, 14), 16, 0.5, 1.4);
makeCloudBank(Math.round(30 * C), new THREE.Vector3(75, -6, -64), new THREE.Vector3(40, 8, 14), 16, 0.5, 1.2);

const windUniforms = { time: { value: 0 } };

// ---------- light motes & petals ----------
const motes = (() => {
  const n = isMobile ? 260 : 650; const g = new THREE.BufferGeometry(); const p = new Float32Array(n * 3), ph = new Float32Array(n);
  for (let i = 0; i < n; i++) { p.set([rand(-90, 90), rand(-5, 70), rand(-60, 70)], i * 3); ph[i] = rand(0, 100); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('phase', new THREE.BufferAttribute(ph, 1));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { time: windUniforms.time, map: { value: glowTex }, px: { value: renderer.getPixelRatio() }, night: skyMat.uniforms.night },
    vertexShader: `uniform float time, px; attribute float phase; varying float vTw;
      void main(){ vec3 p = position; p.y = mod(p.y + time * 0.6 + phase * 3.0 + 5.0, 75.0) - 5.0;
        p.x += sin(time * 0.3 + phase) * 2.0; p.z += cos(time * 0.25 + phase) * 2.0;
        vTw = 0.55 + 0.45 * sin(time * 2.0 + phase * 7.0);
        vec4 mv = modelViewMatrix * vec4(p,1.0); gl_PointSize = px * (60.0 / -mv.z) * (0.6 + 0.4 * fract(phase)); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D map; uniform float night; varying float vTw; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(mix(vec3(1.0,0.98,0.9), vec3(1.0,0.78,0.32), night) * 1.6, t.a * vTw); }` });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; scene.add(pts); return pts;
})();

// ---------- birds (flock of flapping doves circling the citadel) ----------
const birds = [];
{
  const wing = new THREE.BufferGeometry();
  wing.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0.35, 0, 0, -0.25, 1.1, 0, 0]), 3));
  wing.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, emissive: 0x666666 });
  const body = new THREE.SphereGeometry(0.16, 6, 4); body.scale(1, 0.8, 2.4);
  for (let i = 0; i < 22; i++) {
    const b = new THREE.Group(); b.add(new THREE.Mesh(body, mat));
    const l = new THREE.Mesh(wing, mat), r = new THREE.Mesh(wing, mat); r.scale.x = -1; b.add(l, r);
    b.userData = { l, r, rad: rand(30, 48), h: rand(26, 46), sp: rand(0.12, 0.2), ph: (i / 22) * Math.PI * 2 + rand(-0.2, 0.2), flap: rand(7, 10) };
    b.scale.setScalar(rand(0.9, 1.3)); scene.add(b); birds.push(b);
  }
}

// ---------- floating islets drifting around the citadel ----------
const islets = [];
{
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xb8a58e, roughness: 0.95, flatShading: true });
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x8cc46a, roughness: 0.9, flatShading: true });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x5f9e4a, roughness: 0.85, flatShading: true });
  const blossomMat = new THREE.MeshStandardMaterial({ color: 0xf6c6d8, roughness: 0.8, flatShading: true });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a5a3e, roughness: 1 });
  const flowerCols = [0xfff4f8, 0xffd1e3, 0xfff1a8, 0xd9c8ff];
  function islet(r) {
    const g = new THREE.Group();
    const rockGeo = new THREE.ConeGeometry(r, r * 2.4, 9, 4, false);
    rockGeo.rotateX(Math.PI); rockGeo.translate(0, -r * 1.2, 0);
    const p = rockGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i); if (y > -0.01) continue;
      p.setX(i, p.getX(i) * (0.8 + rng() * 0.45)); p.setZ(i, p.getZ(i) * (0.8 + rng() * 0.45)); p.setY(i, y * (0.85 + rng() * 0.3));
    }
    rockGeo.computeVertexNormals();
    const rock = new THREE.Mesh(rockGeo, rockMat); rock.castShadow = true; g.add(rock);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.02, r * 0.98, r * 0.28, 9), grassMat); top.position.y = r * 0.05; top.receiveShadow = true; g.add(top);
    const trees = 1 + Math.floor(rng() * 3);
    for (let i = 0; i < trees; i++) {
      const a = rng() * Math.PI * 2, d = rng() * r * 0.55, h = r * (0.6 + rng() * 0.6);
      const t = new THREE.Group(); t.position.set(Math.cos(a) * d, r * 0.18, Math.sin(a) * d);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.05, r * 0.08, h, 5), trunkMat); trunk.position.y = h / 2; t.add(trunk);
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(r * (0.32 + rng() * 0.2), 0), rng() < 0.4 ? blossomMat : leafMat);
      crown.position.y = h; crown.castShadow = true; t.add(crown); g.add(t);
    }
    for (let i = 0; i < 14; i++) {
      const a = rng() * Math.PI * 2, d = rng() * r * 0.9;
      const f = new THREE.Mesh(new THREE.SphereGeometry(r * 0.05, 4, 3), new THREE.MeshStandardMaterial({ color: flowerCols[i % 4], emissive: flowerCols[i % 4], emissiveIntensity: 0.15 }));
      f.position.set(Math.cos(a) * d, r * 0.2, Math.sin(a) * d); g.add(f);
    }
    return g;
  }
  // kept well above or below the line of sight between the cameras and the citadel, so they frame it without blocking it
  const defs = [[-78, 82, -30, 4], [88, -8, -10, 5], [-60, 90, 40, 3], [70, 78, 48, 3.4], [-100, -6, 30, 6], [30, 96, -70, 2.6], [110, 74, -60, 4.5], [-40, -12, -90, 5]];
  defs.forEach(([x, y, z, r], i) => {
    const g = islet(r); g.position.set(x, y, z); g.rotation.y = rng() * 6;
    g.userData = { base: g.position.clone(), ph: i * 1.7, a: Math.atan2(z, x), rad: Math.hypot(x, z), sp: 0.004 + rng() * 0.006 };
    scene.add(g); islets.push(g);
  });
}

// ---------- rainbow (fades out at sunset and night) ----------
const rainbow = (() => {
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    uniforms: { amt: { value: 0.55 } },
    vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float amt; varying vec2 vP;
      vec3 hue(float h){ return clamp(abs(mod(h*6.0+vec3(0,4,2),6.0)-3.0)-1.0, 0.0, 1.0); }
      void main(){ float r = (length(vP) - 300.0) / 40.0; if (r < 0.0 || r > 1.0) discard;
        float edge = smoothstep(0.0, 0.18, r) * smoothstep(1.0, 0.82, r);
        float fadeEnds = smoothstep(-40.0, 120.0, vP.y);
        gl_FragColor = vec4(hue(0.78 * (1.0 - r)) * edge * fadeEnds * amt, 1.0); }` });
  const m = new THREE.Mesh(new THREE.RingGeometry(300, 340, 128, 1, 0, Math.PI), mat);
  m.position.set(120, -60, -520); m.rotation.y = -0.25; m.renderOrder = 1; scene.add(m); return m;
})();

// ---------- god-rays: soft golden shafts of light falling on the citadel ----------
const rays = (() => {
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { amt: { value: 0.0 }, col: { value: new THREE.Color(0xffe2a8) }, time: windUniforms.time },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0);
      vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float amt, time; uniform vec3 col; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ float edge = pow(abs(dot(vN, vV)), 1.6);
        float along = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
        float shimmer = 0.75 + 0.25 * sin(vUv.x * 40.0 + time * 0.6) * sin(vUv.x * 17.0 - time * 0.4);
        gl_FragColor = vec4(col * edge * along * shimmer * amt, 1.0); }` });
  const g = new THREE.Group();
  [[0, 0, 0, 9, 0], [-9, 0, 4, 5, 0.6], [8, 0, -5, 6, -0.5], [3, 0, 10, 4, 0.3], [-4, 0, -10, 4.5, -0.2]].forEach(([x, , z, r, tilt]) => {
    const geo = new THREE.CylinderGeometry(r * 0.35, r, 160, 32, 1, true);
    const m = new THREE.Mesh(geo, mat); m.position.set(x, 80 + 14, z); m.rotation.z = tilt * 0.12 - 0.18; m.rotation.x = tilt * 0.08;
    m.renderOrder = 3; g.add(m);
  });
  scene.add(g); return g;
})();
const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffe6b0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.35, fog: false }));
halo.scale.setScalar(26); halo.renderOrder = 4;

// ---------- falling blossom petals ----------
const petals = (() => {
  const n = isMobile ? 120 : 260;
  const geo = new THREE.PlaneGeometry(0.42, 0.28);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.6, emissive: 0x442233, emissiveIntensity: 0.3 });
  const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false;
  const cols = [0xffd6e5, 0xffffff, 0xffc2d6, 0xfff0f5];
  const data = [];
  for (let i = 0; i < n; i++) {
    m.setColorAt(i, new THREE.Color(cols[i % 4]));
    data.push({ p: new THREE.Vector3(rand(-50, 50), rand(-5, 60), rand(-40, 50)), r: new THREE.Euler(rand(0, 6), rand(0, 6), rand(0, 6)), sp: rand(0.8, 1.8), sw: rand(0, 6) });
  }
  m.userData.data = data; scene.add(m); return m;
})();
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _one = new THREE.Vector3(1, 1, 1);

// ---------- shooting stars at night ----------
const shooting = (() => {
  const tex = softTexture((g, s) => { const r = g.createLinearGradient(0, 0, s, 0); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.85, 'rgba(220,235,255,.9)'); r.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = r; g.fillRect(0, s * 0.45, s, s * 0.1); }, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(90, 6), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0 }));
  m.userData = { t: 99, dir: new THREE.Vector3(), start: new THREE.Vector3() }; scene.add(m); return m;
})();

// ---------- Hi3D airship sailing around the citadel ----------
const airship = new THREE.Group(); scene.add(airship); airship.visible = false;
let airshipLantern = null;

// ---------- the Hi3D model: one complete diorama ----------
const manager = new THREE.LoadingManager();
const fill = document.getElementById('bar-fill'), pct = document.getElementById('loader-pct');
const loader = new GLTFLoader(manager);
loader.setDRACOLoader(new DRACOLoader().setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/'));
loader.setMeshoptDecoder(MeshoptDecoder);

const HERO_H = 44;
const hero = new THREE.Group(); scene.add(hero);
let heroModel = null; let spin = true;
const nightGlows = [];
function glowAt(x, y, z, size, color) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  s.scale.setScalar(size); s.position.set(x, y, z); hero.add(s);
  const l = new THREE.PointLight(color, 0, size * 4, 2); l.position.copy(s.position); hero.add(l);
  nightGlows.push({ s, l });
}
// Sacred stone: only the near-white parts of the texture (castle, bridges, lighthouse, angel)
// become warm ivory marble with fine gold veins; grass, tree and flowers keep their colours.
const marble = { scale: { value: 1 }, night: null };
function sanctify(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.mScale = marble.scale;
    sh.uniforms.mNight = skyMat.uniforms.night;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMPos = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vMPos; uniform float mScale; uniform float mNight;
      float mh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float mn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(mix(mh(i), mh(i+vec3(1,0,0)), f.x), mix(mh(i+vec3(0,1,0)), mh(i+vec3(1,1,0)), f.x), f.y),
                   mix(mix(mh(i+vec3(0,0,1)), mh(i+vec3(1,0,1)), f.x), mix(mh(i+vec3(0,1,1)), mh(i+vec3(1,1,1)), f.x), f.y), f.z); }
      float fbm(vec3 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * mn(p); p *= 2.03; a *= 0.5; } return v; }
      float stoneMask = 0.0; vec3 veinGold = vec3(0.0);`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec3 c = diffuseColor.rgb; float mx = max(c.r, max(c.g, c.b)), mnv = min(c.r, min(c.g, c.b));
        float lum = dot(c, vec3(0.299, 0.587, 0.114)); float sat = (mx - mnv) / max(mx, 1e-3);
        stoneMask = smoothstep(0.22, 0.5, lum) * (1.0 - smoothstep(0.14, 0.32, sat));
        vec3 p = vMPos * mScale * 0.9;
        float n = fbm(p * 0.07);
        float vein = 1.0 - smoothstep(0.06, 0.34, abs(sin((p.x * 0.35 + p.y * 0.6 + p.z * 0.3) + n * 9.0)));
        float fine = 1.0 - smoothstep(0.03, 0.18, abs(sin((p.y * 1.1 - p.x * 0.7 + p.z * 0.5) + fbm(p * 0.16 + 7.0) * 11.0)));
        float cloudy = fbm(p * 0.05 + 3.0);
        vec3 ivory = mix(vec3(0.93, 0.80, 0.60), vec3(0.99, 0.90, 0.74), cloudy);
        vec3 stone = c * ivory * 1.04;
        stone = mix(stone, stone * vec3(0.93, 0.88, 0.80), smoothstep(0.45, 0.75, cloudy) * 0.35);
        float veins = clamp(vein * 0.85 + fine * 0.45, 0.0, 1.0);
        stone = mix(stone, vec3(0.62, 0.42, 0.14), veins * 0.8);
        veinGold = vec3(1.0, 0.78, 0.42) * veins;
        diffuseColor.rgb = mix(c, stone, stoneMask);
      }`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      metalnessFactor = mix(metalnessFactor, 0.0, stoneMask); roughnessFactor = mix(roughnessFactor, 0.5, stoneMask);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += stoneMask * (vec3(1.0, 0.9, 0.7) * 0.03 + veinGold * (0.06 + mNight * 0.22));`);
  };
  mat.customProgramCacheKey = () => 'sanctified';
  mat.roughness = Math.min(mat.roughness ?? 1, 0.75);
  mat.needsUpdate = true;
}

loader.load(BASE + 'models/aetheria.glb', (g) => {
  const root = g.scene;
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material) { o.material.envMapIntensity = 1.0; sanctify(o.material); } } });
  const box = new THREE.Box3().setFromObject(root); const size = box.getSize(new THREE.Vector3()); const c = box.getCenter(new THREE.Vector3());
  const s = HERO_H / size.y; marble.scale.value = s; root.scale.setScalar(s); root.position.set(-c.x * s, -box.min.y * s, -c.z * s);
  hero.add(root); heroModel = root;
  const w = size.x * s, d = size.z * s;
  // night glows: the cube on the meadow and the lighthouse lantern (positions relative to the model)
  glowAt(0, HERO_H * 0.1, d * 0.15, 5, 0xdfe9ff);
  glowAt(w * 0.4, HERO_H * 0.88, 0, 5, 0xffd9a0);
  glowAt(0, HERO_H * 0.97, 0, 6, 0xfff2d0);
  halo.position.set(0, HERO_H * 0.86, -2); hero.add(halo);
  hero.position.set(0, 2, 0);
  finishLoading();
}, (e) => { if (e.total) { const v = Math.round((e.loaded / e.total) * 100); fill.style.width = v + '%'; pct.textContent = v + '%'; } },
(err) => { console.error(err); pct.textContent = 'could not load the model'; });

new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(BASE + 'models/airship.glb', (g) => {
  const root = g.scene;
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  const box = new THREE.Box3().setFromObject(root); const size = box.getSize(new THREE.Vector3()); const c = box.getCenter(new THREE.Vector3());
  const s = 13 / Math.max(size.x, size.z); root.scale.setScalar(s); root.position.set(-c.x * s, -c.y * s, -c.z * s);
  const pivot = new THREE.Group(); pivot.add(root); airship.add(pivot);
  // the concept faces +x; turn it so the bow points along the path tangent
  pivot.rotation.y = size.x >= size.z ? Math.PI / 2 : 0;
  airship.userData.pivot = pivot;
  airshipLantern = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd08a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  airshipLantern.scale.setScalar(5); airshipLantern.position.set(0, -size.y * s * 0.2, 6.5); airship.add(airshipLantern);
  airship.visible = true;
  document.getElementById('view-ship').hidden = false;
}, undefined, () => {});

function finishLoading() { fill.style.width = '100%'; pct.textContent = '100%'; setTimeout(() => document.getElementById('loader').classList.add('done'), 400); }

// ---------- post-processing ----------
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.35, 0.6, 0.86);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const vignette = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, amt: { value: 0.9 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float amt; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); float d = distance(vUv, vec2(0.5)); float l = dot(c.rgb, vec3(0.299, 0.587, 0.114)); c.rgb = mix(vec3(l), c.rgb, 1.14); c.rgb = clamp((c.rgb - 0.5) * 1.08 + 0.5, 0.0, 1.0); c.rgb *= mix(1.0, smoothstep(0.85, 0.25, d), amt * 0.55); gl_FragColor = c; }`,
});
composer.addPass(vignette);

// ---------- UI ----------
let tour = true, tourT = 0;
const btnTour = document.getElementById('btn-tour'), btnTime = document.getElementById('btn-time');
btnTour.onclick = () => { tour = !tour; btnTour.classList.toggle('on', tour); };
controls.addEventListener('start', () => { tour = false; btnTour.classList.remove('on'); });
btnTime.onclick = () => { paletteIdx = (paletteIdx + 1) % ORDER.length; btnTime.textContent = PALETTES[ORDER[paletteIdx]].label; };
const story = document.getElementById('story');
document.getElementById('btn-story').onclick = () => (story.hidden = !story.hidden);
document.getElementById('story-close').onclick = () => (story.hidden = true);
document.getElementById('btn-hide').onclick = (e) => { const h = document.body.classList.toggle('ui-hidden'); e.target.textContent = h ? '◉ Show UI' : '◌ Hide UI'; };

// viewpoints: fly the camera to a framing, or ride along with the airship
const VIEWS = {
  panorama: { pos: [34, 46, 96], tgt: [0, 22, 0] },
  meadow:   { pos: [8, 6, 48], tgt: [0, 9, 0] },
  castle:   { pos: [-26, 50, 36], tgt: [0, 34, 0] },
  below:    { pos: [30, -14, 52], tgt: [0, 12, 0] },
};
let flyTo = null, rideShip = false;
document.querySelectorAll('#views button').forEach((b) => b.onclick = () => {
  document.querySelectorAll('#views button').forEach((x) => x.classList.remove('on')); b.classList.add('on');
  tour = false; btnTour.classList.remove('on');
  rideShip = b.dataset.view === 'ship';
  // views are framed against the citadel's front, so turn them with its current rotation and hold the spin
  const yAxis = new THREE.Vector3(0, 1, 0);
  if (!rideShip) spin = false;
  flyTo = rideShip ? null : { pos: new THREE.Vector3(...VIEWS[b.dataset.view].pos).applyAxisAngle(yAxis, hero.rotation.y), tgt: new THREE.Vector3(...VIEWS[b.dataset.view].tgt).applyAxisAngle(yAxis, hero.rotation.y) };
  controls.minDistance = rideShip ? 0 : 20;
});
controls.addEventListener('start', () => { flyTo = null; rideShip = false; controls.minDistance = 20; document.querySelectorAll('#views button').forEach((x) => x.classList.remove('on')); });
btnTour.addEventListener('click', () => { flyTo = null; rideShip = false; spin = true; controls.minDistance = 38; });

// photo mode: render a clean frame and download it
document.getElementById('btn-photo').onclick = () => {
  composer.render();
  const a = document.createElement('a'); a.download = 'aetheria-' + ORDER[paletteIdx] + '.png'; a.href = renderer.domElement.toDataURL('image/png'); a.click();
  document.body.classList.add('flash'); setTimeout(() => document.body.classList.remove('flash'), 350);
};

// ambient sound: soft wind + slow wind-chime notes, generated live (no audio files)
let audio = null;
function startAudio() {
  const ctx = new AudioContext(); const master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
  master.gain.linearRampToValueAtTime(0.55, ctx.currentTime + 2);
  const buf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate); const d = buf.getChannelData(0);
  let last = 0; for (let i = 0; i < d.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
  const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07; const lfoG = ctx.createGain(); lfoG.gain.value = 300; lfo.connect(lfoG).connect(lp.frequency); lfo.start();
  const windG = ctx.createGain(); windG.gain.value = 0.35; noise.connect(lp).connect(windG).connect(master); noise.start();
  const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66];
  const chime = () => {
    if (!audio) return; const t = ctx.currentTime; const f = scale[Math.floor(Math.random() * scale.length)];
    [1, 2.76].forEach((m, i) => { const o = ctx.createOscillator(); const g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f * m;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(i ? 0.012 : 0.05, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.5);
      o.connect(g).connect(master); o.start(t); o.stop(t + 3.6); });
    setTimeout(chime, 900 + Math.random() * 2600);
  };
  chime();
  return { ctx, master };
}
const btnSound = document.getElementById('btn-sound');
btnSound.onclick = () => {
  if (!audio) { audio = startAudio(); btnSound.classList.add('on'); btnSound.textContent = '♪ Sound on'; }
  else { const a = audio; audio = null; a.master.gain.linearRampToValueAtTime(0, a.ctx.currentTime + 0.6); setTimeout(() => a.ctx.close(), 700); btnSound.classList.remove('on'); btnSound.textContent = '♪ Sound'; }
};

// ---------- loop ----------
const clock = new THREE.Clock();
const tmpC = new THREE.Color();
function lerpPalette(dt) {
  const P = PALETTES[ORDER[paletteIdx]]; const k = 1 - Math.exp(-dt * 1.6);
  for (const key of Object.keys(cur)) cur[key].lerp(tmpC.set(P[key]), k);
  curSunI += (P.sunI - curSunI) * k; curExposure += (P.exposure - curExposure) * k; nightAmt += ((ORDER[paletteIdx] === 'night' ? 1 : 0) - nightAmt) * k;
  hemi.color.copy(cur.hemiSky); hemi.groundColor.copy(cur.hemiGround); sun.color.copy(cur.sun); sun.intensity = curSunI;
  scene.fog.color.copy(cur.fog); renderer.toneMappingExposure = curExposure; skyMat.uniforms.night.value = nightAmt;
  const sunset = ORDER[paletteIdx] === 'sunset' ? 1 : 0;
  sun.position.lerp(new THREE.Vector3(-60, sunset ? 22 : 90, sunset ? -120 : 50), k * 0.5);
  skyMat.uniforms.sunDir.value.copy(sun.position).normalize();
  bloom.strength = 0.18 + nightAmt * 0.3;
  nightGlows.forEach(({ s, l }) => { s.material.opacity = nightAmt * 0.55; l.intensity = nightAmt * 120; });
}

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05); const t = clock.elapsedTime;
  windUniforms.time.value = t; skyMat.uniforms.time.value = t;
  lerpPalette(dt);

  hero.position.y = 2 + Math.sin(t * 0.4) * 0.8;
  if (spin) hero.rotation.y += dt * 0.06;
  cloudGroups.forEach((g) => { g.position.x = Math.sin(t * 0.02 * g.userData.drift) * 14 * g.userData.drift; });
  birds.forEach((b) => {
    const u = b.userData; const a = t * u.sp + u.ph;
    b.position.set(Math.cos(a) * u.rad, u.h + Math.sin(a * 2.3) * 3, Math.sin(a) * u.rad * 0.8);
    b.lookAt(Math.cos(a + 0.05) * u.rad, b.position.y, Math.sin(a + 0.05) * u.rad * 0.8);
    const f = Math.sin(t * u.flap + u.ph * 5) * 0.9; u.l.rotation.z = f; u.r.rotation.z = -f;
  });

  // islets drift on slow orbits and bob
  islets.forEach((g) => { const u = g.userData; const a = u.a + t * u.sp; g.position.set(Math.cos(a) * u.rad, u.base.y + Math.sin(t * 0.5 + u.ph) * 1.2, Math.sin(a) * u.rad); g.rotation.y += dt * 0.03; });
  // rainbow only in daylight
  const dayAmt = ORDER[paletteIdx] === 'day' ? 1 : 0;
  rainbow.material.uniforms.amt.value += (dayAmt * 0.5 - rainbow.material.uniforms.amt.value) * Math.min(1, dt * 1.2);
  // god-rays: gold by day, amber at sunset, faint silver moonbeams at night
  { const isSunset = ORDER[paletteIdx] === 'sunset';
    const want = ORDER[paletteIdx] === 'night' ? 0.10 : isSunset ? 0.32 : 0.22;
    const u = rays.children[0].material.uniforms; u.amt.value += (want - u.amt.value) * Math.min(1, dt * 1.2);
    u.col.value.lerp(tmpC.set(ORDER[paletteIdx] === 'night' ? 0xbfd0ff : isSunset ? 0xffc27a : 0xffe2a8), Math.min(1, dt));
    rays.rotation.y += dt * 0.01;
    halo.material.opacity = (0.28 + Math.sin(t * 0.8) * 0.06) * (1 - nightAmt * 0.6); }
  // petals swirl down and recycle
  { const D = petals.userData.data;
    for (let i = 0; i < D.length; i++) { const p = D[i];
      p.p.y -= dt * p.sp; p.p.x += Math.sin(t * 0.7 + p.sw) * dt * 1.6 + dt * 0.8; p.p.z += Math.cos(t * 0.5 + p.sw) * dt * 0.9;
      p.r.x += dt * 1.7; p.r.z += dt * 1.1;
      if (p.p.y < -8) { p.p.set(rand(-50, 40), rand(45, 62), rand(-40, 50)); }
      petals.setMatrixAt(i, _m4.compose(p.p, _q.setFromEuler(p.r), _one)); }
    petals.instanceMatrix.needsUpdate = true; }
  // shooting stars
  { const u = shooting.userData; u.t += dt;
    if (u.t > 2.2 && nightAmt > 0.6 && Math.random() < dt * 0.35) {
      u.t = 0; u.start.set(rand(-400, 400), rand(220, 380), rand(-600, -450)); u.dir.set(rand(-1, 1) < 0 ? -1 : 1, -0.35, 0).normalize();
      shooting.rotation.set(0, 0, Math.atan2(u.dir.y, u.dir.x)); }
    shooting.position.copy(u.start).addScaledVector(u.dir, u.t * 420);
    shooting.material.opacity = u.t < 1 ? Math.sin(u.t * Math.PI) * nightAmt : 0; }
  // airship circuit
  if (airship.visible) {
    const a = t * 0.045, rx = 96, rz = 74; airship.position.set(Math.cos(a) * rx, 44 + Math.sin(t * 0.3) * 3, Math.sin(a) * rz);
    const tx = -Math.sin(a) * rx, tz = Math.cos(a) * rz; airship.rotation.set(0, Math.atan2(tx, tz), Math.sin(t * 0.6) * 0.04);
    airship.userData.pivot.rotation.z = Math.sin(t * 0.8) * 0.03;
    if (airshipLantern) airshipLantern.material.opacity = 0.15 + nightAmt * 0.8;
  }
  { const wantFov = (rideShip && airship.visible) ? (isMobile ? 46 : 34) : (isMobile ? 62 : 48);
    if (Math.abs(camera.fov - wantFov) > 0.05) { camera.fov += (wantFov - camera.fov) * Math.min(1, dt * 2); camera.updateProjectionMatrix(); } }
  if (rideShip && airship.visible) {
    // over the ship's shoulder: just outside its path and a little behind, looking past it at the citadel
    const out = new THREE.Vector3(airship.position.x, 0, airship.position.z).normalize();
    const behind = new THREE.Vector3(0, 0, -18).applyEuler(airship.rotation).add(airship.position).addScaledVector(out, 30).add(new THREE.Vector3(0, 9, 0));
    const ahead = airship.position.clone().lerp(new THREE.Vector3(0, 24, 0), 0.3);
    camera.position.lerp(behind, 0.05); controls.target.lerp(ahead, 0.05);
  } else if (flyTo) {
    camera.position.lerp(flyTo.pos, 0.03); controls.target.lerp(flyTo.tgt, 0.03);
    if (camera.position.distanceTo(flyTo.pos) < 0.3) flyTo = null;
  }

  if (tour) {
    tourT += dt;
    const a = Math.sin(tourT * 0.05) * 0.5; const r = 66 + Math.sin(tourT * 0.09) * 12;
    camera.position.lerp(new THREE.Vector3(Math.sin(a) * r, 26 + Math.sin(tourT * 0.11) * 12, Math.cos(a) * r), 0.02);
    controls.target.lerp(new THREE.Vector3(0, 22 + Math.sin(tourT * 0.07) * 3, 0), 0.02);
  }
  controls.update();
  composer.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
});
