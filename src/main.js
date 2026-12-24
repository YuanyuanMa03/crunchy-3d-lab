import './style.css';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BinauralASMR } from './audio.js';
import { TOY_PROFILES, TEMP_PRESETS, TRAY_PRESETS, getTrayTexture } from './toys.js';
import { SoftDeformer } from './deform.js';
import { WaxShell } from './wax-shell.js';
import { DebrisSystem } from './debris.js';
import { CuteFace3D } from './face.js';

// ============================================================
// 1. DOM 元素与全局状态
// ============================================================
const appEl = document.getElementById('app');
const canvas = document.getElementById('webgl');
const stageWrap = document.getElementById('stageWrap');
const toyNameEl = document.getElementById('toyName');
const toySubEl = document.getElementById('toySub');
const crackPctEl = document.getElementById('crackPct');
const hintToastEl = document.getElementById('hintToast');
const tempBtn = document.getElementById('tempBtn');
const trayBtn = document.getElementById('trayBtn');
const soundBtn = document.getElementById('soundBtn');
const toolRow = document.getElementById('toolRow');
const dipBtn = document.getElementById('dipBtn');
const toyDock = document.getElementById('toyDock');

const asmr = new BinauralASMR();
const deformer = new SoftDeformer();

let currentProfile = TOY_PROFILES[0];
const tempOrder = ['room', 'frozen', 'warm'];
let tempIdx = 0;
let trayKind = 'ceramic';
let activeTool = 'press'; // 'press' | 'peel' | 'orbit'

// ============================================================
// 2. Three.js PBR 摄影棚舞台
// ============================================================
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();

// 使用内置 RoomEnvironment 生成真实摄影棚高光反射（零外链 HDR！）
const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.72;
pmrem.dispose();

const camera = new THREE.PerspectiveCamera(36, 9 / 16, 0.1, 40);
const orbitState = {
  theta: 0.16,
  phi: 0.94, // 优雅 36° 俯视，完整收入圆盘、本体与落盘碎渣
  radius: 6.9,
  targetTheta: 0.16,
  targetPhi: 0.94,
  shake: 0
};

function updateCamera() {
  orbitState.theta += (orbitState.targetTheta - orbitState.theta) * 0.16;
  orbitState.phi += (orbitState.targetPhi - orbitState.phi) * 0.16;

  const r = orbitState.radius;
  const sinP = Math.sin(orbitState.phi);
  let x = r * sinP * Math.sin(orbitState.theta);
  let y = r * Math.cos(orbitState.phi);
  let z = r * sinP * Math.cos(orbitState.theta);

  if (orbitState.shake > 0.002) {
    x += (Math.random() - 0.5) * orbitState.shake;
    y += (Math.random() - 0.5) * orbitState.shake;
    orbitState.shake *= 0.80;
  } else {
    orbitState.shake = 0;
  }

  camera.position.set(x, y, z);
  camera.lookAt(0, -0.32, 0);
}

// 柔和三点摄影棚布光
const hemiLight = new THREE.HemisphereLight(0xfffaf5, 0xe2d4df, 0.85);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfff7ee, 1.55);
keyLight.position.set(3.2, 5.4, 3.8);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 14;
const dShadow = 3.2;
keyLight.shadow.camera.left = -dShadow;
keyLight.shadow.camera.right = dShadow;
keyLight.shadow.camera.top = dShadow;
keyLight.shadow.camera.bottom = -dShadow;
keyLight.shadow.bias = -0.0005;
keyLight.shadow.radius = 4;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.65);
rimLight.position.set(-3.5, 2.8, -3.2);
scene.add(rimLight);

// ============================================================
// 3. 精致圆形弧边托盘（承接弹飞碎片 + 二次碾碎舞台）
// ============================================================
const trayGroup = new THREE.Group();
scene.add(trayGroup);

const trayGeo = new THREE.CylinderGeometry(2.22, 2.02, 0.16, 64);
const trayMat = new THREE.MeshPhysicalMaterial({
  color: TRAY_PRESETS.ceramic.color,
  map: getTrayTexture('ceramic'),
  roughness: TRAY_PRESETS.ceramic.roughness,
  clearcoat: TRAY_PRESETS.ceramic.clearcoat,
  clearcoatRoughness: 0.12
});
const trayMesh = new THREE.Mesh(trayGeo, trayMat);
trayMesh.position.y = -1.0;
trayMesh.receiveShadow = true;
trayGroup.add(trayMesh);

// 托盘微翘光润圆环边
const rimGeo = new THREE.TorusGeometry(2.16, 0.075, 16, 64);
const rimMesh = new THREE.Mesh(rimGeo, trayMat);
rimMesh.rotation.x = Math.PI * 0.5;
rimMesh.position.y = -0.90;
rimMesh.receiveShadow = true;
trayGroup.add(rimMesh);

// 用于射线检测托盘表面的隐形平盘
const trayHitPlane = new THREE.Mesh(
  new THREE.CircleGeometry(2.2, 32),
  new THREE.MeshBasicMaterial({ visible: false })
);
trayHitPlane.rotation.x = -Math.PI * 0.5;
trayHitPlane.position.y = -0.92;
scene.add(trayHitPlane);

// ============================================================
// 4. 3D 软芯本体 + 脆皮蜡壳 + 落盘碎片系统
// ============================================================
const toyGroup = new THREE.Group();
toyGroup.position.y = -0.10;
scene.add(toyGroup);

const waxShell = new WaxShell(toyGroup, deformer);
const cuteFace = new CuteFace3D(toyGroup, deformer);
const debris = new DebrisSystem(scene);

let coreMesh = null;
let coreBasePositions = null;
let decorGroup = new THREE.Group();
toyGroup.add(decorGroup);

function buildCoreMesh(profile) {
  if (coreMesh) {
    toyGroup.remove(coreMesh);
    coreMesh.geometry.dispose();
    coreMesh.material.dispose();
  }
  while (decorGroup.children.length) {
    const ch = decorGroup.children.pop();
    if (ch.geometry) ch.geometry.dispose();
    if (ch.material) ch.material.dispose();
  }

  // 生成高细分参数曲面作为软芯
  const uSeg = 42, vSeg = 28;
  const positions = [];
  const uvs = [];
  const indices = [];
  const tmp = new THREE.Vector3();

  for (let iv = 0; iv <= vSeg; iv++) {
    const v = 0.008 + (iv / vSeg) * 0.984;
    for (let iu = 0; iu <= uSeg; iu++) {
      const u = iu / uSeg;
      profile.pointAt(u, v, tmp);
      positions.push(tmp.x, tmp.y, tmp.z);
      uvs.push(u, v);
    }
  }
  const stride = uSeg + 1;
  for (let iv = 0; iv < vSeg; iv++) {
    for (let iu = 0; iu < uSeg; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(new Float32Array(positions), 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  coreBasePositions = new Float32Array(positions);

  const mat = new THREE.MeshPhysicalMaterial({
    color: profile.coreColor,
    roughness: profile.coreRoughness,
    metalness: 0.0,
    clearcoat: 0.92,
    clearcoatRoughness: 0.10,
    transmission: profile.coreTransmission,
    thickness: 1.4,
    ior: 1.42
  });

  coreMesh = new THREE.Mesh(geo, mat);
  coreMesh.castShadow = true;
  coreMesh.receiveShadow = true;
  toyGroup.add(coreMesh);

  // 顶部可爱嫩叶点缀（蜜桃 / 雪媚娘）
  if (profile.hasLeaf) {
    const leafGeo = new THREE.SphereGeometry(0.18, 12, 8);
    leafGeo.scale(1.5, 0.35, 0.72);
    const leafMat = new THREE.MeshPhysicalMaterial({ color: '#4CAF50', roughness: 0.38, clearcoat: 0.4 });
    const l1 = new THREE.Mesh(leafGeo, leafMat);
    l1.position.set(-0.18, 0.88, 0.05);
    l1.rotation.set(0.2, 0.3, 0.35);
    const l2 = new THREE.Mesh(leafGeo, leafMat);
    l2.position.set(0.18, 0.86, -0.02);
    l2.rotation.set(-0.15, -0.25, -0.32);
    decorGroup.add(l1, l2);
  }
}

function updateCoreGeometry() {
  if (!coreMesh || !coreBasePositions) return;
  const posAttr = coreMesh.geometry.attributes.position;
  const arr = posAttr.array;
  const base = new THREE.Vector3();
  const out = new THREE.Vector3();
  for (let i = 0; i < arr.length; i += 3) {
    base.set(coreBasePositions[i], coreBasePositions[i + 1], coreBasePositions[i + 2]);
    deformer.deformPoint(base, out);
    arr[i] = out.x;
    arr[i + 1] = out.y;
    arr[i + 2] = out.z;
  }
  posAttr.needsUpdate = true;
  coreMesh.geometry.computeVertexNormals();
}

function loadToy(profileId, animateDip = false) {
  const found = TOY_PROFILES.find(t => t.id === profileId) || TOY_PROFILES[0];
  currentProfile = found;
  deformer.reset(found.reboundSpeed);
  debris.clear();
  buildCoreMesh(found);
  waxShell.build(found, animateDip);
  waxShell.applyTemperature(TEMP_PRESETS[tempOrder[tempIdx]]);
  cuteFace.build(found);

  // 同步 UI 主题配色与提示
  appEl.style.setProperty('--bg-top', found.bgTop);
  appEl.style.setProperty('--bg-bot', found.bgBot);
  appEl.style.setProperty('--accent', found.accent);
  toyNameEl.textContent = found.name;
  toySubEl.textContent = found.subtitle;
  crackPctEl.textContent = '0%';

  if (found.isSoap) {
    hintToastEl.textContent = '切「剥壳切皂」划过方皂削脆片 · 落盘还能碾碎';
  } else if (found.isSlime) {
    hintToastEl.textContent = '按破玻璃糖壳揉捏流变泥 · 极慢回弹咕叽爆泡';
  } else {
    hintToastEl.textContent = '按住深捏破壳 · 划过托盘碎片可二次碾碎';
  }

  toyDock.querySelectorAll('.toy-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.id === found.id);
  });
}

// ============================================================
// 5. 统一 3D 射线交互（按压揉捏 / 剥壳切皂 / 托盘二次碾碎 / 旋转视角）
// ============================================================
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let pointerDown = false;
let pointerId = null;
let dragMode = null; // 'toy' | 'tray' | 'orbit'
let lastX = 0, lastY = 0;
let lastAudioAt = 0;
let holdHitLocal = null;
let holdNormalLocal = null;

function setNDC(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
}

function vibrate(ms) {
  if (navigator.vibrate) {
    try { navigator.vibrate(ms); } catch (_) {}
  }
}

function handleToyInteraction(hit, isMove) {
  const tempPreset = TEMP_PRESETS[tempOrder[tempIdx]];
  const localPos = toyGroup.worldToLocal(hit.point.clone());
  const localNormal = hit.face ? hit.face.normal.clone().normalize() : localPos.clone().normalize();
  holdHitLocal = localPos;
  holdNormalLocal = localNormal;

  const pan = THREE.MathUtils.clamp(ndc.x, -0.85, 0.85);
  const mode = activeTool === 'peel' ? 'peel' : 'press';

  // 软芯同步凹陷 + 触发可爱眯眼表情 > ◡ <
  const pressDepth = mode === 'peel' ? 0.16 : (currentProfile.isSlime ? 0.36 : 0.28);
  const pressRad = mode === 'peel' ? 0.44 : 0.62;
  deformer.pressAt(localPos, localNormal, pressDepth, pressRad);
  cuteFace.triggerSquint(mode === 'peel' ? 22 : 30);

  // 脆壳碎裂 + 弹飞落盘
  const impactRad = mode === 'peel' ? 0.48 : 0.56;
  const impactPower = isMove ? (mode === 'peel' ? 0.46 : 0.24) : (mode === 'peel' ? 0.65 : 0.48);

  const res = waxShell.applyImpact(
    localPos,
    localNormal,
    impactRad,
    impactPower,
    mode,
    tempPreset,
    (cell, _lp, _ln, falloff) => {
      const worldCenter = cell.center.clone();
      deformer.deformPoint(worldCenter, worldCenter);
      toyGroup.localToWorld(worldCenter);
      const worldNorm = cell.normal.clone().normalize();
      debris.spawnFlake(worldCenter, worldNorm, cell.topColor, tempPreset.ejectSpeed * (0.8 + falloff * 0.5), currentProfile.isSoap);
    }
  );

  const now = performance.now();
  if (res.peeled > 0) {
    if (now - lastAudioAt > 36) {
      lastAudioAt = now;
      asmr.playPeel(pan, tempPreset.soundBright, currentProfile.isSoap);
      asmr.playCrack(pan, 0.9, tempPreset.soundBright, currentProfile.isSoap);
    }
    orbitState.shake = Math.min(0.06, orbitState.shake + 0.022);
    vibrate(16);
  } else if (res.cracked > 0 || res.secondary > 0) {
    if (now - lastAudioAt > 42) {
      lastAudioAt = now;
      asmr.playCrack(pan, res.cracked > 0 ? 0.92 : 0.7, tempPreset.soundBright, currentProfile.isSoap);
    }
    orbitState.shake = Math.min(0.045, orbitState.shake + 0.014);
    vibrate(12);
  } else {
    // 壳已经破开，直接揉到软芯/史莱姆！
    asmr.playSquish(pan, currentProfile.isSlime);
  }

  crackPctEl.textContent = `${waxShell.getBrokenPercent()}%`;
}

function handleTrayCrush(hitPoint) {
  const tempPreset = TEMP_PRESETS[tempOrder[tempIdx]];
  const crushed = debris.crushAt(hitPoint, 0.54);
  if (crushed > 0) {
    const pan = THREE.MathUtils.clamp(ndc.x, -0.85, 0.85);
    asmr.playCrush(pan, tempPreset.soundBright);
    vibrate(14);
    return true;
  }
  return false;
}

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  asmr.ensure();
  canvas.setPointerCapture(e.pointerId);
  pointerDown = true;
  pointerId = e.pointerId;
  lastX = e.clientX;
  lastY = e.clientY;
  setNDC(e.clientX, e.clientY);

  if (activeTool === 'orbit' || e.button === 2) {
    dragMode = 'orbit';
    return;
  }

  raycaster.setFromCamera(ndc, camera);
  const toyHits = raycaster.intersectObjects([waxShell.mesh, coreMesh], false);
  if (toyHits.length > 0) {
    dragMode = 'toy';
    handleToyInteraction(toyHits[0], false);
    return;
  }

  // 检查是否点在托盘上的掉落碎片（二次碾碎！）
  const trayHits = raycaster.intersectObject(trayHitPlane, false);
  if (trayHits.length > 0 && handleTrayCrush(trayHits[0].point)) {
    dragMode = 'tray';
    return;
  }

  // 其余空白区域拖动直接顺滑旋转 3D 视角！
  dragMode = 'orbit';
});

canvas.addEventListener('pointermove', (e) => {
  if (!pointerDown || e.pointerId !== pointerId) return;
  e.preventDefault();
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  setNDC(e.clientX, e.clientY);

  if (dragMode === 'orbit') {
    orbitState.targetTheta -= dx * 0.0085;
    orbitState.targetPhi = THREE.MathUtils.clamp(orbitState.targetPhi - dy * 0.0065, 0.32, 1.38);
    return;
  }

  raycaster.setFromCamera(ndc, camera);
  if (dragMode === 'toy') {
    const toyHits = raycaster.intersectObjects([waxShell.mesh, coreMesh], false);
    if (toyHits.length > 0) {
      handleToyInteraction(toyHits[0], true);
    } else {
      // 划出玩具到达托盘时顺手碾碎沿途碎片！
      const trayHits = raycaster.intersectObject(trayHitPlane, false);
      if (trayHits.length > 0) handleTrayCrush(trayHits[0].point);
    }
  } else if (dragMode === 'tray') {
    const trayHits = raycaster.intersectObject(trayHitPlane, false);
    if (trayHits.length > 0) handleTrayCrush(trayHits[0].point);
  }
});

function onPointerEnd(e) {
  if (e.pointerId !== pointerId) return;
  pointerDown = false;
  pointerId = null;
  dragMode = null;
  holdHitLocal = null;
  holdNormalLocal = null;
  deformer.releaseAll();
}

canvas.addEventListener('pointerup', onPointerEnd);
canvas.addEventListener('pointercancel', onPointerEnd);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// ============================================================
// 6. UI 按钮绑定（工具切换 / 冰箱温度 / 托盘材质 / 重新淋蜡 / 造型）
// ============================================================
toolRow.addEventListener('click', (e) => {
  const btn = e.target.closest('.tool-btn[data-tool]');
  if (!btn) return;
  asmr.ensure();
  activeTool = btn.dataset.tool;
  toolRow.querySelectorAll('.tool-btn[data-tool]').forEach(b => {
    b.classList.toggle('active', b.dataset.tool === activeTool);
  });
  if (activeTool === 'peel') {
    hintToastEl.textContent = '沿表面划动整片剥壳/切皂 · 划托盘碾碎细渣';
  } else if (activeTool === 'orbit') {
    hintToastEl.textContent = '任意拖拽 360° 欣赏立体断面与掉落碎片';
  } else {
    hintToastEl.textContent = '按住深捏破壳慢回弹 · 空白处拖动也可转视角';
  }
});

dipBtn.addEventListener('click', () => {
  asmr.ensure();
  asmr.playDipWax();
  vibrate(18);
  loadToy(currentProfile.id, true);
});

tempBtn.addEventListener('click', () => {
  asmr.ensure();
  tempIdx = (tempIdx + 1) % tempOrder.length;
  const preset = TEMP_PRESETS[tempOrder[tempIdx]];
  tempBtn.textContent = `${preset.label.split(' ')[0]} ${preset.short}`;
  waxShell.applyTemperature(preset);
  asmr.playCrack(0, 0.55, preset.soundBright, false);
});

trayBtn.addEventListener('click', () => {
  asmr.ensure();
  trayKind = trayKind === 'ceramic' ? 'wood' : 'ceramic';
  const tp = TRAY_PRESETS[trayKind];
  trayBtn.textContent = trayKind === 'ceramic' ? '瓷盘' : '木盘';
  trayMat.color.setHex(tp.color);
  trayMat.map = getTrayTexture(trayKind);
  trayMat.roughness = tp.roughness;
  trayMat.clearcoat = tp.clearcoat;
  trayMat.needsUpdate = true;
  asmr.playTrayBounce(0, 0.8, trayKind);
});

soundBtn.addEventListener('click', () => {
  asmr.enabled = !asmr.enabled;
  soundBtn.textContent = asmr.enabled ? '🔊' : '🔇';
  soundBtn.classList.toggle('muted', !asmr.enabled);
});

toyDock.addEventListener('click', (e) => {
  const btn = e.target.closest('.toy-btn');
  if (!btn) return;
  asmr.ensure();
  asmr.playCrack(0, 0.5, 1.05, false);
  loadToy(btn.dataset.id, false);
});

// ============================================================
// 7. 自适应尺寸与主循环
// ============================================================
function onResize() {
  const rect = stageWrap.getBoundingClientRect();
  const w = Math.max(1, rect.width);
  const h = Math.max(1, rect.height);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}

window.addEventListener('resize', onResize);

let prevTime = performance.now();
let lastBounceAudioAt = 0;

function animate(now) {
  const dt = Math.min(0.033, (now - prevTime) / 1000);
  prevTime = now;

  // 长按原地持续微加深凹陷与积攒破壳压力
  if (pointerDown && dragMode === 'toy' && holdHitLocal && holdNormalLocal && activeTool === 'press') {
    const tempPreset = TEMP_PRESETS[tempOrder[tempIdx]];
    const res = waxShell.applyImpact(
      holdHitLocal, holdNormalLocal, 0.52, 0.035, 'press', tempPreset,
      (cell) => {
        const wc = cell.center.clone();
        deformer.deformPoint(wc, wc);
        toyGroup.localToWorld(wc);
        debris.spawnFlake(wc, cell.normal.clone(), cell.topColor, tempPreset.ejectSpeed, currentProfile.isSoap);
      }
    );
    if (res.cracked > 0 || res.peeled > 0) {
      asmr.playCrack(ndc.x, 0.72, tempPreset.soundBright, currentProfile.isSoap);
      crackPctEl.textContent = `${waxShell.getBrokenPercent()}%`;
    }
  }

  const tempPreset = TEMP_PRESETS[tempOrder[tempIdx]];
  const deformChanged = deformer.step(tempPreset.reboundMul);
  if (deformChanged) {
    updateCoreGeometry();
  }
  waxShell.stepAnimation(deformChanged);
  cuteFace.update(now, pointerDown && dragMode === 'toy');

  debris.step(dt, TRAY_PRESETS[trayKind], (wx, impact) => {
    if (now - lastBounceAudioAt > 48) {
      lastBounceAudioAt = now;
      asmr.playTrayBounce(THREE.MathUtils.clamp(wx / 2.2, -0.85, 0.85), impact, trayKind);
    }
  });

  // 极其轻微的呼吸悬浮微转（静止时更有生命力）
  if (!pointerDown && waxShell.dipProgress >= 1) {
    toyGroup.rotation.y = Math.sin(now * 0.0005) * 0.08;
  }

  updateCamera();
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

onResize();
loadToy('peach', false);
requestAnimationFrame(animate);
