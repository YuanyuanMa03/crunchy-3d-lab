import * as THREE from 'three';

/**
 * 3D 掉落碎壳物理系统 + 托盘弹跳堆积 + 手指划过二次碾碎成细蜡渣
 */
export class DebrisSystem {
  constructor(scene) {
    this.scene = scene;
    this.trayY = -0.92;
    this.trayRadius = 2.08;

    // 1) 大片脱落蜡壳/脆皂碎片（扁平六边厚片）
    this.maxFlakes = 240;
    const flakeGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.045, 6);
    const flakeMat = new THREE.MeshPhysicalMaterial({
      roughness: 0.34,
      metalness: 0.0,
      clearcoat: 0.65,
      clearcoatRoughness: 0.22
    });
    this.flakeMesh = new THREE.InstancedMesh(flakeGeo, flakeMat, this.maxFlakes);
    this.flakeMesh.castShadow = true;
    this.flakeMesh.receiveShadow = true;
    this.flakeMesh.count = 0;
    scene.add(this.flakeMesh);
    this.flakes = [];

    // 2) 二次碾碎产生的彩色细蜡渣/微晶颗粒
    this.maxCrumbs = 460;
    const crumbGeo = new THREE.DodecahedronGeometry(0.036, 0);
    const crumbMat = new THREE.MeshPhysicalMaterial({
      roughness: 0.42,
      metalness: 0.0,
      clearcoat: 0.45
    });
    this.crumbMesh = new THREE.InstancedMesh(crumbGeo, crumbMat, this.maxCrumbs);
    this.crumbMesh.castShadow = false;
    this.crumbMesh.receiveShadow = true;
    this.crumbMesh.count = 0;
    scene.add(this.crumbMesh);
    this.crumbs = [];

    this._dummy = new THREE.Object3D();
    this._col = new THREE.Color();
  }

  clear() {
    this.flakes = [];
    this.crumbs = [];
    this.flakeMesh.count = 0;
    this.crumbMesh.count = 0;
  }

  /**
   * 发射一块真正剥离的 3D 立体脆壳碎片
   */
  spawnFlake(worldPos, worldNormal, color, ejectSpeed = 1.0, isSoap = false) {
    if (this.flakes.length >= this.maxFlakes) {
      this.flakes.shift();
    }
    const speed = (1.6 + Math.random() * 2.2) * ejectSpeed;
    const vel = worldNormal.clone().multiplyScalar(speed);
    vel.x += (Math.random() - 0.5) * 1.4 * ejectSpeed;
    vel.y += 1.2 + Math.random() * 1.4;
    vel.z += (Math.random() - 0.5) * 1.4 * ejectSpeed;

    this.flakes.push({
      pos: worldPos.clone(),
      vel,
      rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
      vrot: new THREE.Vector3((Math.random() - 0.5) * 11, (Math.random() - 0.5) * 11, (Math.random() - 0.5) * 11),
      sx: (isSoap ? 1.15 : 0.85) + Math.random() * 0.55,
      sy: (isSoap ? 1.35 : 0.8) + Math.random() * 0.45,
      sz: (isSoap ? 1.1 : 0.85) + Math.random() * 0.55,
      color: color.clone(),
      bounces: 0,
      resting: false
    });
  }

  /**
   * 手指点击或划过托盘位置时，将范围内的掉落碎片二次碾碎成细蜡渣！
   */
  crushAt(worldPos, radius = 0.52) {
    let crushed = 0;
    for (let i = this.flakes.length - 1; i >= 0; i--) {
      const f = this.flakes[i];
      if (f.pos.distanceTo(worldPos) <= radius) {
        // 拆成 5 颗四散弹跳的细碎彩色蜡渣
        for (let k = 0; k < 5; k++) {
          if (this.crumbs.length >= this.maxCrumbs) this.crumbs.shift();
          const a = Math.random() * Math.PI * 2;
          const sp = 0.8 + Math.random() * 1.9;
          this.crumbs.push({
            pos: f.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.14, 0.04, (Math.random() - 0.5) * 0.14)),
            vel: new THREE.Vector3(Math.cos(a) * sp, 1.0 + Math.random() * 1.5, Math.sin(a) * sp),
            rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
            vrot: new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14),
            scale: 0.65 + Math.random() * 0.85,
            color: f.color.clone().offsetHSL(0, 0, (Math.random() - 0.5) * 0.08),
            resting: false
          });
        }
        this.flakes.splice(i, 1);
        crushed++;
      }
    }
    return crushed;
  }

  /**
   * 推进重力、托盘弹跳碰撞、圆盘沿限位，并更新 InstancedMesh
   */
  step(dt, trayPreset, onBounce) {
    const g = -11.5;
    const bounceCoef = trayPreset.restitution;
    const fric = trayPreset.friction;

    // 1) 更新大片碎壳
    for (let i = 0; i < this.flakes.length; i++) {
      const f = this.flakes[i];
      if (!f.resting) {
        f.vel.y += g * dt;
        f.pos.addScaledVector(f.vel, dt);
        f.rot.x += f.vrot.x * dt;
        f.rot.y += f.vrot.y * dt;
        f.rot.z += f.vrot.z * dt;

        // 托盘底面碰撞弹跳
        const floorY = this.trayY + 0.032;
        if (f.pos.y < floorY) {
          f.pos.y = floorY;
          const impact = Math.abs(f.vel.y);
          if (impact > 0.65 && f.bounces < 3) {
            f.vel.y = impact * bounceCoef;
            f.vel.x *= fric;
            f.vel.z *= fric;
            f.vrot.multiplyScalar(0.62);
            f.bounces++;
            if (onBounce) onBounce(f.pos.x, Math.min(1, impact * 0.25));
          } else {
            f.vel.y = 0;
            f.vel.x *= 0.72;
            f.vel.z *= 0.72;
            f.vrot.multiplyScalar(0.5);
            // 平躺贴合托盘面
            f.rot.x *= 0.6;
            f.rot.z *= 0.6;
            if (f.vel.lengthSq() < 0.015) {
              f.resting = true;
            }
          }
        }

        // 托盘弧形翘边温柔兜住，避免飞出视野
        const r = Math.hypot(f.pos.x, f.pos.z);
        if (r > this.trayRadius) {
          const nx = f.pos.x / r;
          const nz = f.pos.z / r;
          f.pos.x = nx * this.trayRadius;
          f.pos.z = nz * this.trayRadius;
          const dot = f.vel.x * nx + f.vel.z * nz;
          if (dot > 0) {
            f.vel.x -= 1.6 * dot * nx;
            f.vel.z -= 1.6 * dot * nz;
            f.vel.multiplyScalar(0.65);
          }
        }
      }

      this._dummy.position.copy(f.pos);
      this._dummy.rotation.copy(f.rot);
      this._dummy.scale.set(f.sx, f.sy, f.sz);
      this._dummy.updateMatrix();
      this.flakeMesh.setMatrixAt(i, this._dummy.matrix);
      this.flakeMesh.setColorAt(i, f.color);
    }
    this.flakeMesh.count = this.flakes.length;
    this.flakeMesh.instanceMatrix.needsUpdate = true;
    if (this.flakeMesh.instanceColor) this.flakeMesh.instanceColor.needsUpdate = true;

    // 2) 更新二次碾碎细蜡渣
    for (let i = 0; i < this.crumbs.length; i++) {
      const c = this.crumbs[i];
      if (!c.resting) {
        c.vel.y += g * dt;
        c.pos.addScaledVector(c.vel, dt);
        c.rot.x += c.vrot.x * dt;
        c.rot.y += c.vrot.y * dt;

        const floorY = this.trayY + 0.02;
        if (c.pos.y < floorY) {
          c.pos.y = floorY;
          if (Math.abs(c.vel.y) > 0.55) {
            c.vel.y = Math.abs(c.vel.y) * bounceCoef * 0.7;
            c.vel.x *= fric;
            c.vel.z *= fric;
          } else {
            c.vel.set(0, 0, 0);
            c.resting = true;
          }
        }
        const r = Math.hypot(c.pos.x, c.pos.z);
        if (r > this.trayRadius) {
          c.pos.x = (c.pos.x / r) * this.trayRadius;
          c.pos.z = (c.pos.z / r) * this.trayRadius;
          c.vel.x *= -0.4;
          c.vel.z *= -0.4;
        }
      }

      this._dummy.position.copy(c.pos);
      this._dummy.rotation.copy(c.rot);
      this._dummy.scale.setScalar(c.scale);
      this._dummy.updateMatrix();
      this.crumbMesh.setMatrixAt(i, this._dummy.matrix);
      this.crumbMesh.setColorAt(i, c.color);
    }
    this.crumbMesh.count = this.crumbs.length;
    this.crumbMesh.instanceMatrix.needsUpdate = true;
    if (this.crumbMesh.instanceColor) this.crumbMesh.instanceColor.needsUpdate = true;
  }
}
