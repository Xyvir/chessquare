import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { shell, DETENTS, TILE, SHELL_H } from './profiles.js';
import { createShell } from './shell.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d0f14);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 1, 4000);
camera.position.set(58, 72, 205);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(-18, 38, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.98;   // you can look under the board
controls.update();

scene.add(new THREE.DirectionalLight(0xfff2dd, 2.6).translateX(120).translateY(240).translateZ(150));
const fill = new THREE.DirectionalLight(0x9fb8ff, 1.0);
fill.position.set(-180, 80, -120);
scene.add(fill);
scene.add(new THREE.HemisphereLight(0xbcd0ff, 0x241d16, 0.5));

// --- one square, one hole ---------------------------------------------------
const tile = new THREE.Shape();
const s = TILE / 2;
tile.moveTo(-s, -s); tile.lineTo(s, -s); tile.lineTo(s, s); tile.lineTo(-s, s); tile.closePath();
const hole = new THREE.Path();
hole.absarc(0, 0, 21.4, 0, Math.PI * 2, true);
tile.holes.push(hole);

const tileMat = new THREE.MeshStandardMaterial({
  color: 0x2a231a, roughness: 0.8, metalness: 0.02, side: THREE.DoubleSide,
});
scene.add(new THREE.Mesh(new THREE.ShapeGeometry(tile).rotateX(-Math.PI / 2), tileMat));

const sleeveMat = new THREE.MeshStandardMaterial({
  color: 0x0a0d13, roughness: 0.95, side: THREE.BackSide,
});
const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(21.5, 21.5, 14, 48, 1, true), sleeveMat);
sleeve.position.y = -7;
scene.add(sleeve);

// --- small compass in the corner -------------------------------------------
// It is mounted to the camera, not to the scene. It shows which way this
// square faces on a chessboard: forward is -Z here.
const gizmo = new THREE.Scene();
const gizmoCam = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
const gShaft = new THREE.Mesh(
  new THREE.CylinderGeometry(0.11, 0.11, 0.9, 14).rotateX(Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: 0xffcf6b, roughness: 0.33, metalness: 0.15 })
);
gShaft.position.z = -0.45;
const gHead = new THREE.Mesh(
  new THREE.ConeGeometry(0.27, 0.62, 20).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: 0xffcf6b, roughness: 0.33, metalness: 0.15 })
);
gHead.position.z = -1.06;
// a small plate, so the arrow reads as lying on the board
const gPlate = new THREE.Mesh(
  new THREE.PlaneGeometry(2.2, 2.2).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: 0x232936, roughness: 0.9, side: THREE.DoubleSide })
);
gPlate.position.y = -0.16;
gizmo.add(gShaft, gHead, gPlate);
gizmo.add(new THREE.HemisphereLight(0xffffff, 0x30354a, 2.2));
const gKey = new THREE.DirectionalLight(0xffffff, 1.6);
gKey.position.set(1, 2, 2);
gizmo.add(gKey);

const GIZ = 92;   // size in pixels
function drawGizmo() {
  const w = innerWidth, h = innerHeight;
  gizmoCam.position.copy(camera.position).sub(controls.target).normalize().multiplyScalar(3.7);
  gizmoCam.quaternion.copy(camera.quaternion);
  renderer.setScissorTest(true);
  renderer.setViewport(w - GIZ - 20, 20, GIZ, GIZ);
  renderer.setScissor(w - GIZ - 20, 20, GIZ, GIZ);
  renderer.autoClear = false;
  renderer.clearDepth();
  renderer.render(gizmo, gizmoCam);
  renderer.autoClear = true;
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, w, h);
}

// --- state ------------------------------------------------------------------
const state = { height: 34, target: 34, roll: 4.5, see: 0.4, playing: false, hairColours: false };

let live = null;
function makeShell() {
  if (live) {
    scene.remove(live.group);
    live.group.traverse((o) => o.geometry && o.geometry.dispose());
  }
  live = createShell(shell, { roll: state.roll });
  live.setOpacity(1 - state.see * 0.85);
  live.setHairColours(state.hairColours);
  scene.add(live.group);
}

// Fade the shell, the board and the well together, so the part of the sheet
// that hangs below the board can be seen.
function setSee(v) {
  state.see = v;
  $('v-o').textContent = `${Math.round(v * 100)}%`;
  if (live) live.setOpacity(1 - v * 0.85);
  const k = 1 - v * 0.72;
  tileMat.opacity = k;
  tileMat.transparent = v > 0.001;
  tileMat.depthWrite = v < 0.001;
  sleeveMat.opacity = k;
  sleeveMat.transparent = v > 0.001;
  sleeveMat.depthWrite = v < 0.001;
  renderer.render(scene, camera);
  drawGizmo();
}

// --- ui ---------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const nearest = (h) => DETENTS.reduce((a, b) => (Math.abs(b.h - h) < Math.abs(a.h - h) ? b : a));

function paint(h) {
  state.height = h;
  $('v-h').textContent = `${h.toFixed(0)}mm`;
  $('nowmm').textContent = `${h.toFixed(1)} mm from the board`;
  const n = nearest(h);
  $('now').textContent = n.h === 0 && h < 1 ? 'Empty square' : n.label;
  [...$('detents').children].forEach((b, i) => b.classList.toggle('on', DETENTS[i] === n));
  $('s-h').value = h;
}

DETENTS.forEach((d) => {
  const b = document.createElement('button');
  b.textContent = d.label;
  b.onclick = () => { state.playing = false; state.target = d.h; };
  $('detents').appendChild(b);
});

$('s-h').addEventListener('input', (e) => {
  state.playing = false;
  state.target = +e.target.value;
});
$('s-t').addEventListener('input', (e) => {
  state.roll = +e.target.value / 10;
  $('v-t').textContent = `${(e.target.value / 10).toFixed(1)}mm`;
  makeShell();
});
$('s-o').addEventListener('input', (e) => setSee(+e.target.value / 100));
$('c-hc').addEventListener('change', (e) => {
  state.hairColours = e.target.checked;
  live.setHairColours(state.hairColours);
  renderer.render(scene, camera);
  drawGizmo();
});

let step = 0, hold = 0;
$('play').addEventListener('click', () => {
  state.playing = !state.playing;
  $('play').textContent = state.playing ? 'Stop' : 'Play through all six';
  step = 0; hold = 0;
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);

  if (state.playing) {
    hold += dt;
    if (hold > 0.9) {
      hold = 0;
      step = (step + 1) % DETENTS.length;
      state.target = DETENTS[step].h;
    }
  }

  const h0 = state.height;
  state.height += (state.target - state.height) * Math.min(1, dt * 6.5);
  if (Math.abs(state.target - state.height) < 0.02) state.height = state.target;

  paint(state.height);
  live.update(state.height, dt);

  controls.update();
  renderer.render(scene, camera);
  drawGizmo();
});

makeShell();
live.update(state.height, 1 / 60);
paint(state.height);
setSee(state.see);

// Small hooks, so a height can be set before a still.
window.chessquare = {
  setHeight(h) {
    state.playing = false;
    state.target = h;
    state.height = h;
    paint(h);
    live.update(h, 1 / 60);
    renderer.render(scene, camera);
  drawGizmo();
    return h;
  },
  step(n = 1) {
    for (let i = 0; i < n; i++) live.update(state.height, 1 / 120);
    renderer.render(scene, camera);
  drawGizmo();
    return n;
  },
  reset() {
    live.reset();
    renderer.render(scene, camera);
  drawGizmo();
  },
  cam(x, y, z, tx, ty, tz) {
    camera.position.set(x, y, z);
    controls.target.set(tx, ty, tz);
    controls.update();
    renderer.render(scene, camera);
  drawGizmo();
  },
  ends() {
    const free = 2 * state.height - SHELL_H - (shell.innerTail ?? 8);
    return { crest: state.height, freeEnd: +free.toFixed(1), below: +(-free).toFixed(1) };
  },
  hairs() {
    const ang = live.angles();
    const p = live.positions();
    const out = [];
    for (let i = 0; i < ang.length; i++) {
      const o = i * 6;
      out.push({
        piece: live.hairs()[i].piece,
        base: live.hairs()[i].s,
        lean: +((ang[i] * 180) / Math.PI).toFixed(1),
        tipR: +Math.hypot(p[o + 3], p[o + 5]).toFixed(2),
        tipY: +p[o + 4].toFixed(2),
      });
    }
    return out;
  },
};
