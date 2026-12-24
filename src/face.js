import * as THREE from 'three';

/**
 * 贴合 3D 曲面并随软芯形变同步联动的萌系立体 3D 五官
 * 支持：自然眨眼、按压/破壳瞬间切换 > ◡ < 舒服眯眼 + 腮红放大 + 呼气小圆嘴
 */
export class CuteFace3D {
  constructor(parentGroup, deformer) {
    this.root = new THREE.Group();
    parentGroup.add(this.root);
    this.deformer = deformer;

    this.parts = []; // { obj, basePos, normal, offset, baseScale }
    this.openEyes = [];
    this.squintEyes = [];
    this.smileMouth = null;
    this.ohMouth = null;
    this.cheeks = [];
    this.profile = null;
    this.mood = 0; // 0 平静 -> 1 被捏舒服眯眼
    this.moodHold = 0;

    this._tmpPos = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
    this._zAxis = new THREE.Vector3(0, 0, 1);
  }

  clear() {
    while (this.root.children.length) {
      const ch = this.root.children.pop();
      ch.traverse((n) => {
        if (n.geometry) n.geometry.dispose();
        if (n.material) n.material.dispose();
      });
    }
    this.parts = [];
    this.openEyes = [];
    this.squintEyes = [];
    this.cheeks = [];
    this.smileMouth = null;
    this.ohMouth = null;
  }

  _sampleSurface(profile, u, v) {
    const p = profile.pointAt(u, v, new THREE.Vector3());
    const eps = 0.002;
    const du = profile.pointAt(u + eps, v, new THREE.Vector3()).sub(profile.pointAt(u - eps, v, new THREE.Vector3()));
    const dv = profile.pointAt(u, Math.min(0.995, v + eps), new THREE.Vector3()).sub(profile.pointAt(u, Math.max(0.005, v - eps), new THREE.Vector3()));
    const n = dv.cross(du).normalize();
    if (n.dot(p) < 0) n.negate();
    return { p, n };
  }

  _mount(obj, profile, u, v, offsetExtra = 0) {
    const { p, n } = this._sampleSurface(profile, u, v);
    const offset = profile.shellThickness + 0.022 + offsetExtra;
    const quat = new THREE.Quaternion().setFromUnitVectors(this._zAxis, n);
    obj.quaternion.copy(quat);
    this.root.add(obj);
    const entry = { obj, basePos: p, normal: n, offset, baseScale: obj.scale.clone() };
    this.parts.push(entry);
    return entry;
  }

  build(profile) {
    this.clear();
    this.profile = profile;
    this.mood = 0;
    this.moodHold = 0;

    const fc = profile.face || {};
    const eyeColor = fc.eyeColor || '#3D262E';
    const cheekColor = fc.cheekColor || '#FF8BA7';
    const mouthStyle = fc.mouthStyle || 'cat'; // 'cat' | 'smile'
    const eyeV = fc.eyeV ?? 0.48;
    const eyeSpread = fc.eyeSpread ?? 0.056;
    const mouthV = fc.mouthV ?? 0.56;
    const cheekV = fc.cheekV ?? 0.54;
    const faceScale = fc.scale ?? 1.0;

    // 主面朝向 +Z（theta = PI/2 -> u = 0.25）
    const centerU = 0.25;

    const eyeMat = new THREE.MeshPhysicalMaterial({
      color: eyeColor,
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05
    });
    const shineMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
    const starShineMat = new THREE.MeshBasicMaterial({ color: fc.starShine || '#FFFFFF' });
    const cheekMat = new THREE.MeshPhysicalMaterial({
      color: cheekColor,
      roughness: 0.42,
      clearcoat: 0.35,
      transparent: true,
      opacity: 0.78
    });

    // 1) 左右亮晶晶 3D 豆豆眼 + 对应眯眼 > <
    [-1, 1].forEach((side) => {
      const u = centerU - side * eyeSpread;

      // 睁眼组：立体圆润眼球 + 双高光眼神星点
      const openGroup = new THREE.Group();
      openGroup.scale.setScalar(faceScale);

      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.082, 16, 14), eyeMat);
      ball.scale.set(0.95, 1.08, 0.55);
      openGroup.add(ball);

      const hi1 = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), starShineMat);
      hi1.position.set(-0.024, 0.026, 0.036);
      openGroup.add(hi1);

      const hi2 = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), shineMat);
      hi2.position.set(0.022, -0.020, 0.038);
      openGroup.add(hi2);

      this._mount(openGroup, profile, u, eyeV, 0.008);
      this.openEyes.push(openGroup);

      // 眯眼组（被捏瞬间变成超治愈 >  <）
      const squintGroup = new THREE.Group();
      squintGroup.scale.setScalar(faceScale);
      const barGeo = new THREE.CapsuleGeometry(0.021, 0.092, 6, 10);
      const topBar = new THREE.Mesh(barGeo, eyeMat);
      const botBar = new THREE.Mesh(barGeo, eyeMat);
      // 左眼画 ">"，右眼画 "<"
      const dir = side < 0 ? 1 : -1;
      topBar.position.set(0, 0.024, 0.012);
      topBar.rotation.z = dir * 1.08;
      botBar.position.set(0, -0.024, 0.012);
      botBar.rotation.z = -dir * 1.08;
      squintGroup.add(topBar, botBar);
      squintGroup.visible = false;

      this._mount(squintGroup, profile, u, eyeV, 0.010);
      this.squintEyes.push(squintGroup);

      // 2) 软糯 3D 腮红椭球
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), cheekMat);
      cheek.scale.set(1.38 * faceScale, 0.78 * faceScale, 0.28 * faceScale);
      this._mount(cheek, profile, centerU - side * (eyeSpread * 1.62), cheekV, 0.001);
      this.cheeks.push(cheek);
    });

    // 3) 3D 立体小嘴：平时微笑/猫猫嘴 ω，被捏时变成呆萌小圆嘴 o
    const smileGroup = new THREE.Group();
    smileGroup.scale.setScalar(faceScale);
    if (mouthStyle === 'cat') {
      // 可爱猫猫嘴 ω（两个相接小圆弧）
      const arcGeo = new THREE.TorusGeometry(0.044, 0.016, 10, 16, Math.PI * 0.92);
      const leftArc = new THREE.Mesh(arcGeo, eyeMat);
      leftArc.position.set(-0.042, 0.01, 0.01);
      leftArc.rotation.z = Math.PI * 1.04;
      const rightArc = new THREE.Mesh(arcGeo, eyeMat);
      rightArc.position.set(0.042, 0.01, 0.01);
      rightArc.rotation.z = Math.PI * 1.04;
      smileGroup.add(leftArc, rightArc);
    } else {
      // 治愈甜美微笑圆弧
      const arcGeo = new THREE.TorusGeometry(0.068, 0.018, 10, 20, Math.PI * 0.76);
      const arc = new THREE.Mesh(arcGeo, eyeMat);
      arc.position.set(0, 0.025, 0.01);
      arc.rotation.z = Math.PI * 1.12;
      smileGroup.add(arc);
    }
    this._mount(smileGroup, profile, centerU, mouthV, 0.008);
    this.smileMouth = smileGroup;

    // 呼气小圆嘴 o（带嫩粉小舌芯）
    const ohGroup = new THREE.Group();
    ohGroup.scale.setScalar(faceScale);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.015, 10, 18), eyeMat);
    ring.position.set(0, -0.005, 0.012);
    const inner = new THREE.Mesh(
      new THREE.SphereGeometry(0.034, 12, 10),
      new THREE.MeshBasicMaterial({ color: '#FF7A9A' })
    );
    inner.scale.set(1, 1, 0.4);
    inner.position.set(0, -0.005, 0.006);
    ohGroup.add(ring, inner);
    ohGroup.visible = false;
    this._mount(ohGroup, profile, centerU, mouthV, 0.008);
    this.ohMouth = ohGroup;

    this.update(performance.now(), false);
  }

  /**
   * 互动触发舒服眯眼表情
   */
  triggerSquint(holdFrames = 26) {
    this.moodHold = Math.max(this.moodHold, holdFrames);
  }

  update(now, isHolding) {
    if (!this.profile) return;

    if (isHolding) {
      this.moodHold = Math.max(this.moodHold, 14);
    } else if (this.moodHold > 0) {
      this.moodHold--;
    }

    const squint = this.moodHold > 0 || Math.abs(this.deformer.squash) > 0.032;
    this.mood += ((squint ? 1 : 0) - this.mood) * 0.25;

    // 自然眨眼（约每 3.8 秒温柔眨一下）
    const blinkPhase = now % 3800;
    const blinkScaleY = !squint && blinkPhase > 3650
      ? Math.max(0.12, Math.abs(Math.cos(((blinkPhase - 3650) / 150) * Math.PI)))
      : 1;

    for (const e of this.openEyes) {
      e.visible = !squint;
      e.scale.y = e.scale.x * blinkScaleY;
    }
    for (const s of this.squintEyes) {
      s.visible = squint;
    }
    if (this.smileMouth) this.smileMouth.visible = !squint;
    if (this.ohMouth) this.ohMouth.visible = squint;

    // 被捏时腮红微微变饱满更有害羞治愈感
    const cheekBoost = 1 + this.mood * 0.22;
    for (const ch of this.cheeks) {
      ch.material.opacity = 0.72 + this.mood * 0.22;
    }

    // 所有五官实时跟随 3D 软芯形变同步凹陷与回弹！
    for (let i = 0; i < this.parts.length; i++) {
      const part = this.parts[i];
      this.deformer.deformPoint(part.basePos, this._tmpPos);
      this._tmpPos.addScaledVector(part.normal, part.offset);
      part.obj.position.copy(this._tmpPos);

      if (this.cheeks.includes(part.obj)) {
        part.obj.scale.set(
          part.baseScale.x * cheekBoost,
          part.baseScale.y * cheekBoost,
          part.baseScale.z
        );
      }
    }
  }
}
