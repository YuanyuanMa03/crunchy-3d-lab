import * as THREE from 'three';

/**
 * 立体有厚度 Voronoi 多边形脆皮蜡壳系统（单 DrawCall 动态合批 + 隐藏珍珠微珠）
 * 状态机：0 完整 -> 1 开裂翘起露断面 -> 2 二次碎化半嵌入 -> 3 彻底脱落弹飞到托盘
 */
export class WaxShell {
  constructor(parentGroup, deformer) {
    this.group = new THREE.Group();
    parentGroup.add(this.group);
    this.deformer = deformer;

    this.cells = [];
    this.beads = [];
    this.profile = null;
    this.dirty = true;
    this.dipProgress = 1; // < 1 时播放淋蜡涌上动画

    // 预分配动态几何缓冲（足够 250+ 细胞 × 顶面/底面/侧壁）
    this.maxVerts = 72000;
    this.positions = new Float32Array(this.maxVerts * 3);
    this.normals = new Float32Array(this.maxVerts * 3);
    this.colors = new Float32Array(this.maxVerts * 3);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('normal', new THREE.BufferAttribute(this.normals, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setDrawRange(0, 0);

    this.material = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.34,
      metalness: 0.0,
      clearcoat: 0.68,
      clearcoatRoughness: 0.22,
      transmission: 0.08,
      side: THREE.DoubleSide
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.group.add(this.mesh);

    // 藏在蜡壳底下的彩色珍珠微珠（破壳瞬间露出！）
    const beadGeo = new THREE.SphereGeometry(1, 10, 8);
    const beadMat = new THREE.MeshPhysicalMaterial({
      roughness: 0.14,
      metalness: 0.05,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1
    });
    this.maxBeads = 260;
    this.beadMesh = new THREE.InstancedMesh(beadGeo, beadMat, this.maxBeads);
    this.beadMesh.castShadow = false;
    this.beadMesh.receiveShadow = true;
    this.group.add(this.beadMesh);

    this._vA = new THREE.Vector3();
    this._vB = new THREE.Vector3();
    this._vC = new THREE.Vector3();
    this._ab = new THREE.Vector3();
    this._ac = new THREE.Vector3();
    this._fn = new THREE.Vector3();
    this._tmp = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._dummy = new THREE.Object3D();
  }

  applyTemperature(tempPreset) {
    this.material.roughness = tempPreset.frostRough;
    this.material.clearcoat = tempPreset.clearcoat;
    this.material.needsUpdate = true;
  }

  /**
   * 为指定造型生成周期性 Voronoi 立体厚蜡壳分区 + 隐藏微珠
   */
  build(profile, animateDip = false) {
    this.profile = profile;
    this.cells = [];
    this.beads = [];
    this.dipProgress = animateDip ? 0.02 : 1.0;

    const pointAt = (u, v) => profile.pointAt(u, v, new THREE.Vector3());
    const normalAt = (u, v) => {
      const eps = 0.0015;
      const du = pointAt(u + eps, v).sub(pointAt(u - eps, v));
      const dv = pointAt(u, Math.min(0.998, v + eps)).sub(pointAt(u, Math.max(0.002, v - eps)));
      const n = dv.cross(du).normalize();
      const centerDir = pointAt(u, v).normalize();
      if (n.dot(centerDir) < 0) n.negate();
      return n;
    };

    const rows = Math.round(10 * profile.density);
    const cols = Math.round(16 * profile.density);
    const sites = [];

    for (let r = 0; r < rows; r++) {
      // 避开极点退化区域
      const vBase = (r + 0.5) / rows;
      const vSafe = 0.06 + vBase * 0.88;
      for (let c = 0; c < cols; c++) {
        // 肥皂走整齐带微扰动的网格切块，其它造型走自然有机 Voronoi 碎片！
        const jitter = profile.isSoap ? 0.16 : 0.68;
        const u = (c + 0.5 + (Math.random() - 0.5) * jitter) / cols;
        const v = Math.max(0.04, Math.min(0.96, vSafe + ((Math.random() - 0.5) * jitter * 0.88) / rows));
        sites.push({ u, v });
      }
    }

    const colorTmp = new THREE.Color();
    for (let i = 0; i < sites.length; i++) {
      const s = sites[i];
      // 在 UV 空间用半平面裁切构造周期性 Voronoi 多边形
      let poly = [
        { u: s.u - 0.48, v: 0.02 },
        { u: s.u + 0.48, v: 0.02 },
        { u: s.u + 0.48, v: 0.98 },
        { u: s.u - 0.48, v: 0.98 }
      ];

      // 寻找最近 18 个邻居
      const neigh = [];
      for (let j = 0; j < sites.length; j++) {
        if (i === j) continue;
        const o = sites[j];
        const ou = o.u + Math.round(s.u - o.u);
        const du = (ou - s.u) * 2.1; // 经度纵横比补偿
        const dv = o.v - s.v;
        neigh.push({ u: ou, v: o.v, d2: du * du + dv * dv });
      }
      neigh.sort((a, b) => a.d2 - b.d2);
      const near = neigh.slice(0, 18);

      for (const o of near) {
        const nx = 4.41 * (o.u - s.u);
        const ny = o.v - s.v;
        const limit = (4.41 * (o.u * o.u - s.u * s.u) + (o.v * o.v - s.v * s.v)) * 0.5;
        const nextPoly = [];
        for (let k = 0; k < poly.length; k++) {
          const a = poly[k];
          const b = poly[(k + 1) % poly.length];
          const da = nx * a.u + ny * a.v - limit;
          const db = nx * b.u + ny * b.v - limit;
          if (da <= 1e-8) nextPoly.push(a);
          if ((da < 0) !== (db < 0)) {
            const t = da / (da - db);
            nextPoly.push({ u: a.u + (b.u - a.u) * t, v: a.v + (b.v - a.v) * t });
          }
        }
        poly = nextPoly;
        if (poly.length < 3) break;
      }
      if (poly.length < 3) continue;

      const center = pointAt(s.u, s.v);
      const normal = normalAt(s.u, s.v);
      const verts = poly.map(pt => pointAt(pt.u, pt.v));
      const topColor = profile.shellTint(center, new THREE.Color());
      const sideColor = topColor.clone().multiplyScalar(0.80);
      const innerColor = topColor.clone().multiplyScalar(0.68);

      // 计算细胞自身朝向随机翘起轴
      const tiltAxis = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
      tiltAxis.addScaledVector(normal, -tiltAxis.dot(normal)).normalize();

      const cell = {
        center,
        normal,
        verts,
        topColor,
        sideColor,
        innerColor,
        tiltAxis,
        stage: 0,      // 0完整 1开裂翘起 2二次碎化嵌入 3脱落弹飞
        damage: 0,
        tiltAngle: 0,
        embed: 0,
        scale: 1,
        yNorm: THREE.MathUtils.clamp((center.y + 0.9) / 1.8, 0, 1)
      };
      this.cells.push(cell);

      // 藏在壳底下的微珠（每块壳下放 1~2 颗）
      if (this.beads.length < this.maxBeads && Math.random() < 0.85) {
        const bp = center.clone().addScaledVector(normal, -profile.beadSize * 0.75);
        const radius = profile.beadSize * (0.75 + Math.random() * 0.45);
        const bc = profile.beadColors[this.beads.length % profile.beadColors.length];
        colorTmp.set(bc);
        this.beadMesh.setColorAt(this.beads.length, colorTmp);
        this.beads.push({ basePos: bp, radius, cell });
      }
    }

    this.beadMesh.count = this.beads.length;
    if (this.beadMesh.instanceColor) this.beadMesh.instanceColor.needsUpdate = true;
    this.dirty = true;
    this.rebuildGeometry();
  }

  /**
   * 交互施力（按压或剥壳/切皂），返回本帧触发的统计事件列表
   * mode: 'press' | 'peel'
   */
  applyImpact(localPos, localNormal, radius, power, mode, tempPreset, onEject) {
    let cracked = 0;
    let peeled = 0;
    let secondary = 0;

    const thresh1 = 0.34 * tempPreset.hardness;
    const thresh2 = 0.78 * tempPreset.hardness;
    const threshEject = (mode === 'peel' ? 0.42 : 1.18) * tempPreset.hardness;

    for (const c of this.cells) {
      if (c.stage === 3) continue;
      // 跳过刚淋蜡还没盖到的区域
      if (c.yNorm > this.dipProgress) continue;

      const dist = c.center.distanceTo(localPos);
      if (dist > radius) continue;

      const falloff = 1 - dist / radius;
      const gain = power * (0.45 + 0.55 * falloff) * (mode === 'peel' ? 1.85 : 1.0);
      c.damage += gain;

      if (c.stage === 0 && c.damage >= thresh1) {
        c.stage = 1;
        c.scale = 0.91;
        c.tiltAngle = (0.14 + Math.random() * 0.20) * (mode === 'peel' ? 1.5 : 1);
        cracked++;
        this.dirty = true;
      }

      if (c.stage === 1 && c.damage >= thresh2) {
        if (mode === 'peel' || this.profile.isSoap || (tempPreset.id === 'frozen' && Math.random() < 0.72)) {
          // 冰脆或剥壳/切皂模式直接大片弹飞脱落到托盘！
          c.stage = 3;
          peeled++;
          this.dirty = true;
          if (onEject) onEject(c, localPos, localNormal, falloff);
        } else {
          // 室温/手温按压时先二次碎化并半嵌入软芯
          c.stage = 2;
          c.scale = 0.72;
          c.embed = 0.032;
          c.tiltAngle = 0.24 + Math.random() * 0.25;
          secondary++;
          this.dirty = true;
        }
      } else if (c.stage === 2 && c.damage >= threshEject) {
        c.stage = 3;
        peeled++;
        this.dirty = true;
        if (onEject) onEject(c, localPos, localNormal, falloff);
      }
    }

    return { cracked, peeled, secondary };
  }

  getBrokenPercent() {
    if (!this.cells.length) return 0;
    let damaged = 0;
    for (const c of this.cells) {
      if (c.stage >= 1) damaged++;
    }
    return Math.round((damaged / this.cells.length) * 100);
  }

  stepAnimation(deformChanged) {
    let needUpdate = deformChanged || this.dirty;
    if (this.dipProgress < 1) {
      this.dipProgress = Math.min(1, this.dipProgress + 0.068);
      needUpdate = true;
    }
    if (needUpdate) {
      this.rebuildGeometry();
    }
  }

  /**
   * 将所有未脱落的多边形细胞实时写入 BufferGeometry（顶面 + 立体厚度侧面 + 底面）
   */
  rebuildGeometry() {
    this.dirty = false;
    const posArr = this.positions;
    const normArr = this.normals;
    const colArr = this.colors;
    const thick = this.profile ? this.profile.shellThickness : 0.055;
    let ptr = 0;

    const pushTri = (ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz, col) => {
      if (ptr + 3 > this.maxVerts) return;
      const i = ptr * 3;
      posArr[i] = ax; posArr[i + 1] = ay; posArr[i + 2] = az;
      posArr[i + 3] = bx; posArr[i + 4] = by; posArr[i + 5] = bz;
      posArr[i + 6] = cx; posArr[i + 7] = cy; posArr[i + 8] = cz;

      normArr[i] = nx; normArr[i + 1] = ny; normArr[i + 2] = nz;
      normArr[i + 3] = nx; normArr[i + 4] = ny; normArr[i + 5] = nz;
      normArr[i + 6] = nx; normArr[i + 7] = ny; normArr[i + 8] = nz;

      colArr[i] = col.r; colArr[i + 1] = col.g; colArr[i + 2] = col.b;
      colArr[i + 3] = col.r; colArr[i + 4] = col.g; colArr[i + 5] = col.b;
      colArr[i + 6] = col.r; colArr[i + 7] = col.g; colArr[i + 8] = col.b;
      ptr += 3;
    };

    const defCenter = new THREE.Vector3();
    const outVerts = [];
    const inVerts = [];

    for (let idx = 0; idx < this.cells.length; idx++) {
      const c = this.cells[idx];
      if (c.stage === 3) continue;
      if (c.yNorm > this.dipProgress) continue;

      this.deformer.deformPoint(c.center, defCenter);
      if (c.embed > 0) {
        defCenter.addScaledVector(c.normal, -c.embed);
      }

      if (c.tiltAngle > 0.001) {
        this._q.setFromAxisAngle(c.tiltAxis, c.tiltAngle);
      }

      const n = c.verts.length;
      outVerts.length = n;
      inVerts.length = n;

      // 淋蜡动画缩放涌现
      const dipScale = this.dipProgress < 1
        ? THREE.MathUtils.clamp((this.dipProgress - c.yNorm) * 8, 0.05, 1)
        : 1;
      // 完整状态略微外延 1.04 消除曲面弦缝，一按开裂才骤然收缩露厚断面与藏珠！
      const baseSeal = c.stage === 0 ? 1.04 : c.scale;
      const cellScale = baseSeal * dipScale;

      for (let k = 0; k < n; k++) {
        const v = this._tmp;
        this.deformer.deformPoint(c.verts[k], v);
        // 相对中心缩放 + 开裂翘起旋转
        v.sub(defCenter).multiplyScalar(cellScale);
        if (c.tiltAngle > 0.001) v.applyQuaternion(this._q);
        v.add(defCenter);

        const ov = new THREE.Vector3().copy(v).addScaledVector(c.normal, thick);
        const iv = new THREE.Vector3().copy(v).addScaledVector(c.normal, -0.004);
        outVerts[k] = ov;
        inVerts[k] = iv;
      }

      // 计算细胞整体当前面法线
      this._ab.subVectors(outVerts[1], outVerts[0]);
      this._ac.subVectors(outVerts[2], outVerts[0]);
      this._fn.crossVectors(this._ab, this._ac).normalize();
      if (this._fn.dot(c.normal) < 0) this._fn.negate();

      // 1) 顶面扇形三角化
      const o0 = outVerts[0];
      for (let k = 1; k < n - 1; k++) {
        const o1 = outVerts[k], o2 = outVerts[k + 1];
        pushTri(o0.x, o0.y, o0.z, o1.x, o1.y, o1.z, o2.x, o2.y, o2.z, this._fn.x, this._fn.y, this._fn.z, c.topColor);
      }

      // 2) 立体厚度侧断面（只要裂开或全部细胞都渲染侧断面，视觉极具实体感！）
      if (c.stage >= 1 || this.dipProgress < 1) {
        for (let k = 0; k < n; k++) {
          const nk = (k + 1) % n;
          const a = outVerts[k], b = outVerts[nk], d = inVerts[k], e = inVerts[nk];
          this._ab.subVectors(b, a);
          this._ac.subVectors(d, a);
          this._fn.crossVectors(this._ab, this._ac).normalize();
          pushTri(a.x, a.y, a.z, b.x, b.y, b.z, d.x, d.y, d.z, this._fn.x, this._fn.y, this._fn.z, c.sideColor);
          pushTri(b.x, b.y, b.z, e.x, e.y, e.z, d.x, d.y, d.z, this._fn.x, this._fn.y, this._fn.z, c.sideColor);
        }
      }
    }

    this.geometry.setDrawRange(0, ptr);
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.normal.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;

    // 同步更新隐藏微珠位置（跟随软芯实时形变！）
    for (let i = 0; i < this.beads.length; i++) {
      const b = this.beads[i];
      this.deformer.deformPoint(b.basePos, this._tmp);
      this._dummy.position.copy(this._tmp);
      this._dummy.scale.setScalar(b.radius);
      this._dummy.updateMatrix();
      this.beadMesh.setMatrixAt(i, this._dummy.matrix);
    }
    this.beadMesh.instanceMatrix.needsUpdate = true;
  }
}
