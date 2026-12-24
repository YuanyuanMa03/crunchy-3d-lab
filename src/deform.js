import * as THREE from 'three';

/**
 * 3D 局部软芯形变场（支持多处并发按压凹陷 + 体积守恒微鼓胀 + 慢回弹）
 */
export class SoftDeformer {
  constructor() {
    this.dents = []; // { center: Vector3, dir: Vector3, depth, targetDepth, radius, age }
    this.reboundSpeed = 0.04;
    this.squash = 0;
    this.squashVel = 0;
    this._tmp = new THREE.Vector3();
  }

  reset(reboundSpeed = 0.04) {
    this.dents = [];
    this.reboundSpeed = reboundSpeed;
    this.squash = 0;
    this.squashVel = 0;
  }

  /**
   * 添加或加深一处局部按压凹陷
   */
  pressAt(localPos, localNormal, depth = 0.28, radius = 0.56) {
    // 若附近已有活跃指印则合并加深，手感更顺滑
    for (const d of this.dents) {
      if (d.center.distanceTo(localPos) < radius * 0.42) {
        d.center.lerp(localPos, 0.35);
        d.dir.lerp(localNormal, 0.35).normalize();
        d.targetDepth = Math.min(0.46, Math.max(d.targetDepth, depth));
        d.radius = Math.max(d.radius, radius);
        d.holding = true;
        this.squashVel += 0.012;
        return d;
      }
    }
    const dent = {
      center: localPos.clone(),
      dir: localNormal.clone().normalize(),
      depth: depth * 0.35,
      targetDepth: Math.min(0.46, depth),
      radius,
      holding: true
    };
    this.dents.push(dent);
    if (this.dents.length > 10) this.dents.shift();
    this.squashVel += 0.022;
    return dent;
  }

  releaseAll() {
    for (const d of this.dents) d.holding = false;
  }

  /**
   * 推进慢回弹物理，返回是否有显著变化（驱动网格更新）
   */
  step(reboundMul = 1.0) {
    let active = false;

    // 整体垂直微压弹簧
    this.squashVel = (this.squashVel - this.squash * 0.14) * 0.78;
    this.squash += this.squashVel;
    this.squash = Math.max(-0.08, Math.min(0.16, this.squash));
    if (Math.abs(this.squash) > 0.0008 || Math.abs(this.squashVel) > 0.0008) active = true;

    const decay = Math.max(0.008, this.reboundSpeed * reboundMul);
    for (let i = this.dents.length - 1; i >= 0; i--) {
      const d = this.dents[i];
      if (d.holding) {
        d.depth += (d.targetDepth - d.depth) * 0.28;
        active = true;
      } else {
        d.depth *= (1 - decay);
        if (d.depth < 0.003) {
          this.dents.splice(i, 1);
        } else {
          active = true;
        }
      }
    }
    return active;
  }

  /**
   * 将任意静止坐标 p 映射为形变后的 3D 坐标
   */
  deformPoint(basePos, out = new THREE.Vector3()) {
    out.copy(basePos);

    // 整体按压微扁 + 体积守恒微外扩
    if (Math.abs(this.squash) > 0.0005) {
      const sq = this.squash;
      out.y *= (1 - sq * 0.9);
      out.x *= (1 + sq * 0.45);
      out.z *= (1 + sq * 0.45);
    }

    // 叠加每个局部指印（凹陷 + 边缘微鼓起）
    for (let i = 0; i < this.dents.length; i++) {
      const d = this.dents[i];
      const dist = out.distanceTo(d.center);
      const r = d.radius;
      if (dist < r) {
        const t = 1 - dist / r;
        const smooth = t * t * (3 - 2 * t);
        out.addScaledVector(d.dir, -d.depth * smooth);
      } else if (dist < r * 1.65) {
        // 周围一圈轻微鼓出（模拟真实凝胶不可压缩感）
        const ringT = (dist - r) / (r * 0.65);
        const bulge = Math.sin(ringT * Math.PI) * d.depth * 0.14;
        this._tmp.copy(out).normalize();
        out.addScaledVector(this._tmp, bulge);
      }
    }
    return out;
  }
}
