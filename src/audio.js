/**
 * 双耳立体声 Web Audio ASMR 声学合成引擎（支持 StereoPanner 左右声像定位）
 */
export class BinauralASMR {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.whiteBuf = null;
    this.pinkBuf = null;
    this.lastContinuousAt = 0;
  }

  ensure() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.whiteBuf = this._makeWhite(this.ctx, 1.4);
      this.pinkBuf = this._makePink(this.ctx, 1.6);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _makeWhite(ctx, sec) {
    const len = Math.floor(ctx.sampleRate * sec);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  _makePink(ctx, sec) {
    const len = Math.floor(ctx.sampleRate * sec);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      d[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.14) * 1.8));
    }
    return buf;
  }

  _out(ctx, pan = 0) {
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      p.connect(ctx.destination);
      return p;
    }
    return ctx.destination;
  }

  /**
   * 蜡壳开裂 / 碎裂脆响（tempBright: 冰脆 1.28 / 室温 1.0 / 手温 0.78）
   */
  playCrack(pan = 0, intensity = 0.85, tempBright = 1.0, isSoap = false) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this._out(ctx, pan);
    const vel = Math.max(0.35, Math.min(1.3, intensity));

    // 多段微裂纹连爆（2~4 颗随机 6~22ms 错峰，真实蜡壳酥脆感的核心！）
    const burstCount = isSoap ? 3 : (2 + Math.floor(Math.random() * 3));
    for (let i = 0; i < burstCount; i++) {
      const t = now + i * (0.008 + Math.random() * 0.015);
      const src = ctx.createBufferSource();
      src.buffer = this.whiteBuf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      const baseF = isSoap ? 3300 : 2650;
      bp.frequency.setValueAtTime((baseF + Math.random() * 2200) * tempBright, t);
      bp.Q.value = isSoap ? 1.5 : 2.1;

      const g = ctx.createGain();
      const peak = (0.28 - i * 0.04) * vel;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(Math.max(0.05, peak), t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0008, t + (isSoap ? 0.036 : 0.028));

      src.connect(bp).connect(g).connect(out);
      src.start(t, Math.random() * 0.6, 0.045);
    }

    // 壳体空腔清脆共振
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'triangle';
    const f = (isSoap ? 1180 : 1420) * tempBright * (0.9 + Math.random() * 0.22);
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(f * 0.48, now + 0.026);
    og.gain.setValueAtTime(0.001, now);
    og.gain.linearRampToValueAtTime(0.14 * vel, now + 0.002);
    og.gain.exponentialRampToValueAtTime(0.0008, now + 0.03);
    osc.connect(og).connect(out);
    osc.start(now);
    osc.stop(now + 0.036);
  }

  /**
   * 剥壳 / 刮皂大片掀离的“撕拉咔嚓”声
   */
  playPeel(pan = 0, tempBright = 1.0, isSoap = false) {
    const nowMs = performance.now();
    if (nowMs - this.lastContinuousAt < 42) return;
    this.lastContinuousAt = nowMs;

    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this._out(ctx, pan);

    const src = ctx.createBufferSource();
    src.buffer = this.whiteBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime((isSoap ? 3800 : 2800) * tempBright, now);
    bp.frequency.exponentialRampToValueAtTime((isSoap ? 2200 : 1600) * tempBright, now + 0.06);
    bp.Q.value = 1.3;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.068);
    src.connect(bp).connect(g).connect(out);
    src.start(now, Math.random() * 0.6, 0.08);
  }

  /**
   * 碎片掉落到托盘弹跳碰撞声（陶瓷清脆叮当 vs 胡桃木温润哒哒）
   */
  playTrayBounce(pan = 0, speed = 0.6, trayKind = 'ceramic') {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this._out(ctx, pan);
    const vel = Math.max(0.15, Math.min(1.0, speed));

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    const base = trayKind === 'ceramic' ? 2450 + Math.random() * 1400 : 860 + Math.random() * 420;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.84, now + 0.028);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime((trayKind === 'ceramic' ? 0.13 : 0.11) * vel, now + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0008, now + (trayKind === 'ceramic' ? 0.036 : 0.026));
    osc.connect(g).connect(out);
    osc.start(now);
    osc.stop(now + 0.042);
  }

  /**
   * 托盘上二次碾碎细蜡渣：沙沙脆响颗粒感
   */
  playCrush(pan = 0, tempBright = 1.0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this._out(ctx, pan);

    for (let i = 0; i < 4; i++) {
      const t = now + i * (0.009 + Math.random() * 0.012);
      const src = ctx.createBufferSource();
      src.buffer = this.whiteBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = (3600 + Math.random() * 2600) * tempBright;
      hp.Q.value = 1.9;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.22 - i * 0.035, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.02);
      src.connect(hp).connect(g).connect(out);
      src.start(t, Math.random() * 0.7, 0.026);
    }
  }

  /**
   * 软芯 / 史莱姆揉捏水润咕叽声
   */
  playSquish(pan = 0, isSlime = false) {
    const nowMs = performance.now();
    if (nowMs - this.lastContinuousAt < 85) return;
    this.lastContinuousAt = nowMs;

    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this._out(ctx, pan);

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    const f = isSlime ? 220 + Math.random() * 140 : 165 + Math.random() * 75;
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(f * (isSlime ? 2.2 : 1.45), now + 0.045);
    osc.frequency.exponentialRampToValueAtTime(f * 0.75, now + 0.12);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(isSlime ? 0.14 : 0.09, now + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.13);
    osc.connect(g).connect(out);
    osc.start(now);
    osc.stop(now + 0.14);

    if (isSlime) {
      const pop = ctx.createOscillator();
      const pg = ctx.createGain();
      pop.type = 'sine';
      const pf = 560 + Math.random() * 480;
      pop.frequency.setValueAtTime(pf * 0.65, now + 0.025);
      pop.frequency.exponentialRampToValueAtTime(pf * 1.9, now + 0.055);
      pg.gain.setValueAtTime(0.001, now + 0.025);
      pg.gain.linearRampToValueAtTime(0.11, now + 0.03);
      pg.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      pop.connect(pg).connect(out);
      pop.start(now + 0.025);
      pop.stop(now + 0.065);
    }
  }

  /**
   * DIY 重新淋蜡：温热流淌声 + 冷却微脆定型
   */
  playDipWax() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.pinkBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(280, now);
    bp.frequency.exponentialRampToValueAtTime(920, now + 0.28);
    bp.frequency.exponentialRampToValueAtTime(420, now + 0.52);
    bp.Q.value = 2.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.10);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
    src.connect(bp).connect(g).connect(ctx.destination);
    src.start(now, 0.1, 0.6);
  }
}
