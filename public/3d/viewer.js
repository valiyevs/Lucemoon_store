/* Lucemoon 360° product viewer.
   Loaded on demand from the product page. Builds the same parametric three.js model that made the
   product photo, lights it like the studio render, and lets the buyer orbit (drag or swipe), zoom
   (wheel or pinch) and spin it. Renders only while something moves, stops when the page changes. */
import * as THREE from './three.module.min.js';
import { RoomEnvironment } from './RoomEnvironment.js';
import { OrbitControls } from './OrbitControls.js';
import { RoundedBoxGeometry } from './RoundedBoxGeometry.js';
import { MODELS } from './models.js';
import { JOBS } from './jobs.js';

export const has3d = (slug) => !!JOBS[slug];

// `what` is a product slug with a hand-tuned job, or a job object made by autoJob() for any other product
export function mount(host, what, { reduceMotion = false } = {}) {
  const job = typeof what === 'string' ? JOBS[what] : what;
  if (!job) throw new Error('no 3d model for ' + what);
  const small = Math.min(host.clientWidth, host.clientHeight) < 520;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = job.exposure ?? 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const cv = renderer.domElement; cv.className = 'v3d-canvas';
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', '3D model, fırlatmaq üçün sürüşdürün');
  host.append(cv);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const scene = new THREE.Scene(); scene.environment = envTex;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d4e8, 0.55));

  const obj = MODELS[job.model](job, { THREE, RoundedBoxGeometry });
  const b0 = new THREE.Box3().setFromObject(obj);
  obj.position.y -= b0.min.y; obj.position.x -= (b0.min.x + b0.max.x) / 2; obj.position.z -= (b0.min.z + b0.max.z) / 2;
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  scene.add(obj);
  const sph = new THREE.Box3().setFromObject(obj).getBoundingSphere(new THREE.Sphere());
  const R = sph.radius;

  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(R * 1.5, R * 4, R * 2.2); key.castShadow = true;
  key.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  const sc = key.shadow.camera; const r = R * 2.2; sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 0.1; sc.far = R * 12;
  key.shadow.radius = 8; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  key.target.position.copy(sph.center); scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xdfe6ff, 0.9); rim.position.set(-R * 3, R * 2, -R * 2); scene.add(rim);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(R * 8, 48), new THREE.ShadowMaterial({ opacity: job.shadow ?? 0.22 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = 0.001; ground.receiveShadow = true; scene.add(ground);

  const cam = new THREE.PerspectiveCamera(job.fov || 24, 1, R * 0.05, R * 60);
  const dir = new THREE.Vector3(...(job.view || [0.9, 0.75, 1.5])).normalize();
  const dist = R / Math.sin(THREE.MathUtils.degToRad(cam.fov / 2)) * Math.min(job.zoom || 1.12, 1.12) * 0.9;
  const home = sph.center.clone().addScaledVector(dir, dist);
  cam.position.copy(home);

  const ctl = new OrbitControls(cam, cv);
  ctl.target.copy(sph.center);
  ctl.enableDamping = true; ctl.dampingFactor = 0.08; ctl.enablePan = false;
  ctl.rotateSpeed = 0.9; ctl.zoomSpeed = 0.8;
  ctl.minDistance = dist * 0.45; ctl.maxDistance = dist * 1.6;
  ctl.minPolarAngle = 0.08; ctl.maxPolarAngle = Math.PI * 0.62;
  ctl.autoRotate = !reduceMotion; ctl.autoRotateSpeed = 2.2;
  ctl.update();

  let raf = 0, alive = true, idle = 0;
  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); cam.aspect = w / h;
    // keep the whole product in frame on tall or wide boxes
    cam.fov = (job.fov || 24) * Math.max(1, 1 / cam.aspect) ** 0.85;
    cam.updateProjectionMatrix(); kick();
  };
  const frame = () => {
    raf = 0; if (!alive) return;
    if (!host.isConnected) return dispose();
    const moved = ctl.update();
    renderer.render(scene, cam);
    if (moved || ctl.autoRotate) kick();
  };
  const kick = () => { if (!raf && alive) raf = requestAnimationFrame(frame); };
  ctl.addEventListener('change', kick);
  ctl.addEventListener('start', () => { clearTimeout(idle); host.classList.add('grabbed'); ctl.autoRotate = false; });
  ctl.addEventListener('end', () => { host.classList.remove('grabbed'); clearTimeout(idle); if (!reduceMotion && api.spinning) idle = setTimeout(() => { ctl.autoRotate = true; kick(); }, 3500); });
  const ro = new ResizeObserver(resize); ro.observe(host);
  resize();

  const api = {
    spinning: !reduceMotion,
    toggleSpin() { api.spinning = !api.spinning; ctl.autoRotate = api.spinning; clearTimeout(idle); kick(); return api.spinning; },
    reset() { cam.position.copy(home); ctl.target.copy(sph.center); ctl.update(); kick(); },
    zoom(f) { const v = cam.position.clone().sub(ctl.target); const d = THREE.MathUtils.clamp(v.length() * f, ctl.minDistance, ctl.maxDistance); cam.position.copy(ctl.target).addScaledVector(v.normalize(), d); ctl.update(); kick(); },
    dispose,
  };
  function dispose() {
    if (!alive) return; alive = false; cancelAnimationFrame(raf); clearTimeout(idle); ro.disconnect(); ctl.dispose();
    scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach((m) => { for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); }); });
    envTex.dispose(); pmrem.dispose(); renderer.dispose(); renderer.forceContextLoss?.(); cv.remove();
  }
  return api;
}
