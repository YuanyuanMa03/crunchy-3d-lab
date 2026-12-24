import * as THREE from 'three';

/**
 * 冰箱温度预设（真实影响脆壳硬度、裂片崩飞力度、表面霜感、回弹速度与音色明暗）
 */
export const TEMP_PRESETS = {
  frozen: {
    id: 'frozen',
    label: '❄️ 冰脆 -4°C',
    short: '-4°C',
    hardness: 0.72,      // 触发脆裂更容易干脆崩开
    ejectSpeed: 1.48,    // 碎片崩飞更有爆发力
    reboundMul: 0.78,    // 冰凉略慢回弹
    frostRough: 0.58,    // 表面微霜质感
    clearcoat: 0.32,
    soundBright: 1.28,
    bgTint: '#E9F4FF'
  },
  room: {
    id: 'room',
    label: '🌤 室温 22°C',
    short: '22°C',
    hardness: 1.0,
    ejectSpeed: 1.0,
    reboundMul: 1.0,
    frostRough: 0.30,
    clearcoat: 0.72,
    soundBright: 1.0,
    bgTint: '#FFF6EE'
  },
  warm: {
    id: 'warm',
    label: '🔥 手温 36°C',
    short: '36°C',
    hardness: 1.32,      // 软糯不易炸飞，更偏粘连揉捏
    ejectSpeed: 0.62,
    reboundMul: 0.58,    // 超级慢回弹记忆软芯
    frostRough: 0.18,
    clearcoat: 0.92,
    soundBright: 0.76,
    bgTint: '#FFF0E6'
  }
};

/**
 * 托盘材质预设（视觉 + 物理弹性 + 声音）
 */
export const TRAY_PRESETS = {
  ceramic: {
    id: 'ceramic',
    label: '陶瓷盘',
    restitution: 0.44,
    friction: 0.78,
    roughness: 0.22,
    clearcoat: 0.85,
    color: 0xfffaf7
  },
  wood: {
    id: 'wood',
    label: '胡桃木',
    restitution: 0.30,
    friction: 0.72,
    roughness: 0.56,
    clearcoat: 0.18,
    color: 0xffffff
  }
};

const trayTexCache = {};

export function getTrayTexture(kind) {
  if (trayTexCache[kind]) return trayTexCache[kind];
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');

  if (kind === 'ceramic') {
    const gr = g.createRadialGradient(S * 0.5, S * 0.5, S * 0.06, S * 0.5, S * 0.5, S * 0.5);
    gr.addColorStop(0, '#FFFDFC');
    gr.addColorStop(0.68, '#F3E8EE');
    gr.addColorStop(0.88, '#E4D4DF');
    gr.addColorStop(1, '#D5C0CE');
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);

    // 淡金窑变描边
    g.strokeStyle = 'rgba(204, 162, 102, 0.72)';
    g.lineWidth = 6;
    g.beginPath();
    g.arc(S * 0.5, S * 0.5, S * 0.455, 0, Math.PI * 2);
    g.stroke();

    // 细腻窑变小釉点
    for (let i = 0; i < 420; i++) {
      g.fillStyle = i % 3 === 0 ? 'rgba(176,142,168,0.08)' : 'rgba(255,255,255,0.28)';
      g.beginPath();
      g.arc(Math.random() * S, Math.random() * S, 0.8 + Math.random() * 1.4, 0, Math.PI * 2);
      g.fill();
    }
  } else {
    // 胡桃木温润年轮拉丝纹
    const gr = g.createLinearGradient(0, 0, S, S);
    gr.addColorStop(0, '#8A5D3B');
    gr.addColorStop(0.5, '#6D4529');
    gr.addColorStop(1, '#58351E');
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 3) {
      g.strokeStyle = y % 9 === 0 ? 'rgba(42,22,10,0.22)' : 'rgba(182,132,88,0.12)';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= S; x += 32) {
        g.lineTo(x, y + Math.sin(x * 0.018 + y * 0.04) * 5);
      }
      g.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  trayTexCache[kind] = tex;
  return tex;
}

/**
 * 5 款融合三家精华的原创 3D 解压造型（涵盖脆皮捏捏 + 彩虹脆皂 + 银河史莱姆）
 */
export const TOY_PROFILES = [
  {
    id: 'peach',
    name: '冰脆蜜桃',
    emoji: '🍑',
    subtitle: '爆浆粉白脆壳 · 藏珠软芯',
    bgTop: '#FFF4F6',
    bgBot: '#F7DEE5',
    accent: '#F06595',
    isSoap: false,
    isSlime: false,
    // 软芯材质
    coreColor: '#FF8AA8',
    coreTransmission: 0.42,
    coreRoughness: 0.16,
    reboundSpeed: 0.042,
    // 蜡壳参数
    shellThickness: 0.055,
    density: 1.05,
    beadColors: ['#FFE3EC', '#FFFFFF', '#FFB3C6'],
    beadSize: 0.048,
    hasLeaf: true,
    face: {
      eyeColor: '#4A1F2D',
      cheekColor: '#FF7597',
      mouthStyle: 'cat',
      eyeV: 0.38,
      eyeSpread: 0.046,
      mouthV: 0.45,
      cheekV: 0.43,
      scale: 1.04
    },
    // 矮胖带蜜桃尖与缝线的 3D 曲面方程
    pointAt(u, v, out = new THREE.Vector3()) {
      const phi = v * Math.PI;
      const theta = u * Math.PI * 2;
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);
      // 蜜桃纵沟 + 顶部微尖 + 底部坐平
      const cleft = 1 - 0.14 * Math.exp(-Math.pow(Math.sin((theta - Math.PI * 0.5) * 0.5), 2) * 14) * sinP;
      const tip = cosP > 0.3 ? Math.pow((cosP - 0.3) / 0.7, 2) * 0.14 : 0;
      const flatBot = cosP < -0.55 ? (-0.55 + (cosP + 0.55) * 0.52) : cosP;
      const rx = 1.06 * cleft;
      const ry = 0.88 + tip;
      const rz = 0.98 * cleft;
      return out.set(sinP * Math.cos(theta) * rx, flatBot * ry + 0.04, sinP * Math.sin(theta) * rz);
    },
    shellTint(p, out = new THREE.Color()) {
      // 顶粉底奶白蜜桃渐变
      const t = THREE.MathUtils.clamp((p.y + 0.75) / 1.65, 0, 1);
      return out.set('#FFF4EE').lerp(new THREE.Color('#FF7AA2'), Math.pow(t, 0.85));
    }
  },
  {
    id: 'soap',
    name: '千层脆皂',
    emoji: '🧼',
    subtitle: '3D 彩虹方皂 · 可削可剥可碾碎',
    bgTop: '#EFFBF9',
    bgBot: '#D6F2EE',
    accent: '#14B8A6',
    isSoap: true,
    isSlime: false,
    // 里层晶莹半透冰蓝皂芯
    coreColor: '#38BDF8',
    coreTransmission: 0.62,
    coreRoughness: 0.14,
    reboundSpeed: 0.09,
    // 较厚酥脆分层外壳（适合大块削下弹飞！）
    shellThickness: 0.072,
    density: 1.18,
    beadColors: ['#A7F3D0', '#5EEAD4', '#BAE6FD'],
    beadSize: 0.036,
    hasLeaf: false,
    face: {
      eyeColor: '#134E4A',
      cheekColor: '#FDA4AF',
      starShine: '#ECFEFF',
      mouthStyle: 'smile',
      eyeV: 0.36,
      eyeSpread: 0.034,
      mouthV: 0.44,
      cheekV: 0.42,
      scale: 0.96
    },
    // 圆角 3D 厚香皂方砖（超椭球 Superellipsoid，保证平滑法线与方正皂感！）
    pointAt(u, v, out = new THREE.Vector3()) {
      const phi = v * Math.PI;
      const theta = u * Math.PI * 2;
      const sx = Math.sin(phi) * Math.cos(theta);
      const sy = Math.cos(phi);
      const sz = Math.sin(phi) * Math.sin(theta);
      const p = 0.36; // 越小越方正圆角
      const sgn = x => (x < 0 ? -1 : 1);
      return out.set(
        sgn(sx) * Math.pow(Math.abs(sx), p) * 1.16,
        sgn(sy) * Math.pow(Math.abs(sy), p) * 0.66,
        sgn(sz) * Math.pow(Math.abs(sz), p) * 0.86
      );
    },
    shellTint(p, out = new THREE.Color()) {
      // 三层彩虹分层香皂（薄荷绿 / 奶油青 / 冰透天蓝）
      if (p.y > 0.20) return out.set('#7FF2D2');
      if (p.y > -0.18) return out.set('#7DD3FC');
      return out.set('#C4B5FD');
    }
  },
  {
    id: 'slime',
    name: '银河史莱姆',
    emoji: '🌌',
    subtitle: '高透珠光流变泥 · 玻璃糖脆皮',
    bgTop: '#F3EEFF',
    bgBot: '#E1D5FA',
    accent: '#8B5CF6',
    isSoap: false,
    isSlime: true,
    // 梦幻透亮紫蓝凝胶泥芯（极慢回弹流平！）
    coreColor: '#9B72FF',
    coreTransmission: 0.72,
    coreRoughness: 0.08,
    reboundSpeed: 0.022,
    // 薄而脆的星光玻璃糖衣壳
    shellThickness: 0.038,
    density: 1.22,
    beadColors: ['#FFFFFF', '#FDE047', '#93C5FD', '#F9A8D4'],
    beadSize: 0.056,
    hasLeaf: false,
    face: {
      eyeColor: '#2E1065',
      cheekColor: '#F472B6',
      starShine: '#FEF08A',
      mouthStyle: 'cat',
      eyeV: 0.35,
      eyeSpread: 0.044,
      mouthV: 0.43,
      cheekV: 0.41,
      scale: 1.02
    },
    // 软塌塌流动摊开的果冻史莱姆球
    pointAt(u, v, out = new THREE.Vector3()) {
      const phi = v * Math.PI;
      const theta = u * Math.PI * 2;
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);
      const wave = 1 + 0.04 * Math.sin(theta * 3) * sinP;
      const spread = cosP < 0 ? (1 - cosP * 0.22) : 1;
      const y = cosP < -0.45 ? (-0.45 + (cosP + 0.45) * 0.35) : cosP;
      return out.set(
        sinP * Math.cos(theta) * 1.16 * spread * wave,
        y * 0.74 + 0.02,
        sinP * Math.sin(theta) * 1.12 * spread * wave
      );
    },
    shellTint(p, out = new THREE.Color()) {
      const t = THREE.MathUtils.clamp((p.x + p.y + 1.4) / 2.8, 0, 1);
      return out.set('#C4B5FD').lerp(new THREE.Color('#7DD3FC'), t);
    }
  },
  {
    id: 'pudding',
    name: '焦糖布蕾',
    emoji: '🍮',
    subtitle: '厚焦糖脆顶 · Q 弹奶冻芯',
    bgTop: '#FFF9EC',
    bgBot: '#F8E7BE',
    accent: '#D97706',
    isSoap: false,
    isSlime: false,
    coreColor: '#FFE07D',
    coreTransmission: 0.35,
    coreRoughness: 0.14,
    reboundSpeed: 0.068,
    shellThickness: 0.062,
    density: 0.92,
    beadColors: ['#FFF7D6', '#FBBF24', '#FFFFFF'],
    beadSize: 0.044,
    hasLeaf: false,
    face: {
      eyeColor: '#5C2808',
      cheekColor: '#FB923C',
      mouthStyle: 'smile',
      eyeV: 0.40,
      eyeSpread: 0.044,
      mouthV: 0.48,
      cheekV: 0.46,
      scale: 1.02
    },
    // 上窄下宽圆润法式布丁造型
    pointAt(u, v, out = new THREE.Vector3()) {
      const phi = v * Math.PI;
      const theta = u * Math.PI * 2;
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);
      const t = (1 - cosP) * 0.5; // 0 顶 -> 1 底
      const rScale = 0.76 + t * 0.42;
      const y = cosP > 0.55 ? (0.55 + (cosP - 0.55) * 0.45) : (cosP < -0.55 ? (-0.55 + (cosP + 0.55) * 0.42) : cosP);
      return out.set(
        sinP * Math.cos(theta) * 1.05 * rScale,
        y * 0.88,
        sinP * Math.sin(theta) * 1.05 * rScale
      );
    },
    shellTint(p, out = new THREE.Color()) {
      // 顶部厚深琥珀焦糖 + 侧面金黄糖衣
      if (p.y > 0.24) return out.set('#8F3D0E');
      const t = THREE.MathUtils.clamp((p.y + 0.7) / 0.95, 0, 1);
      return out.set('#FDE68A').lerp(new THREE.Color('#C2611A'), t * 0.65);
    }
  },
  {
    id: 'berry',
    name: '莓果雪媚娘',
    emoji: '🍓',
    subtitle: '雪白厚蜡壳 · 爆裂树莓流心',
    bgTop: '#FFF5F7',
    bgBot: '#F2E4EC',
    accent: '#E11D48',
    isSoap: false,
    isSlime: false,
    coreColor: '#E11D48',
    coreTransmission: 0.45,
    coreRoughness: 0.15,
    reboundSpeed: 0.036,
    shellThickness: 0.06,
    density: 1.0,
    beadColors: ['#FDA4AF', '#FFF1F2', '#FB7185'],
    beadSize: 0.052,
    hasLeaf: true,
    face: {
      eyeColor: '#4C0519',
      cheekColor: '#FB7185',
      mouthStyle: 'cat',
      eyeV: 0.36,
      eyeSpread: 0.045,
      mouthV: 0.44,
      cheekV: 0.42,
      scale: 1.06
    },
    // 肥嘟嘟矮胖大福团子
    pointAt(u, v, out = new THREE.Vector3()) {
      const phi = v * Math.PI;
      const theta = u * Math.PI * 2;
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);
      const y = cosP < -0.48 ? (-0.48 + (cosP + 0.48) * 0.42) : cosP;
      return out.set(
        sinP * Math.cos(theta) * 1.12,
        y * 0.80 + 0.02,
        sinP * Math.sin(theta) * 1.12
      );
    },
    shellTint(p, out = new THREE.Color()) {
      const t = THREE.MathUtils.clamp((p.y + 0.65) / 1.4, 0, 1);
      return out.set('#FFF9FA').lerp(new THREE.Color('#FFE4EC'), 1 - t * 0.5);
    }
  }
];
