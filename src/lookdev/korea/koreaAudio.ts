/**
 * 한국 산 소리 (v2.39): 소리 파일 없이 Web Audio 로 합성 — 받는 데이터 0 바이트.
 * - 시냇물: 갈색 잡음 + 대역 필터, 가장 가까운 물길까지 거리로 음량 (8 m 안 최대 → 120 m 에서 0)
 * - 나뭇잎 바스락: 높은 대역 잡음, 숲 속 + 바람 돌풍 따라
 * - 새: 박새·직박구리처럼 짧게 올라가는 지저귐(낮만), 가끔 딱따구리 두드림·다람쥐 '찍' — 거리(10~70 m)를 정해 음량·좌우를 다르게
 * - 발소리: 노면(흙·자갈·데크·화강암·포장)마다 다른 소리
 * 휴대폰·브라우저는 사용자가 한 번 누른 뒤에야 소리를 낼 수 있음 → 첫 터치·클릭·키 입력 때 시작.
 */
import type { Surface } from "./koreaData";

const KEY = "trek-sim-sound";

class KoreaAudio {
  ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private streamG: GainNode | null = null;
  private leafG: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  enabled = true;
  private nextBird = 0;
  private nextStep = 0;
  private gust = 0;
  private listeners: (() => void)[] = [];

  constructor() {
    try {
      this.enabled = localStorage.getItem(KEY) !== "0";
    } catch {
      /* 저장소를 못 쓰면 켜 둠 */
    }
  }

  onChange(f: () => void) {
    this.listeners.push(f);
    return () => {
      this.listeners = this.listeners.filter((x) => x !== f);
    };
  }

  setEnabled(v: boolean) {
    this.enabled = v;
    try {
      localStorage.setItem(KEY, v ? "1" : "0");
    } catch {
      /* 무시 */
    }
    if (v) this.unlock();
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(v ? 0.8 : 0, this.ctx.currentTime, 0.15);
    this.listeners.forEach((f) => f());
  }

  /** 첫 사용자 입력 때 부름 (자동 재생 정책) */
  unlock() {
    if (typeof window === "undefined" || !this.enabled) return;
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.build();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  private build() {
    const ctx = this.ctx!;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      // 갈색 잡음 (낮은 소리가 많은 물소리 바탕)
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5 * 0.6 + w * 0.4 * 0.25;
    }
    this.noise = buf;
    this.master = ctx.createGain();
    this.master.gain.value = this.enabled ? 0.8 : 0;
    this.master.connect(ctx.destination);
    // 시냇물: 두 대역 (낮은 물 흐름 + 높은 물방울 반짝임)
    this.streamG = ctx.createGain();
    this.streamG.gain.value = 0;
    this.streamG.connect(this.master);
    for (const [f, q, g] of [
      [500, 0.7, 1.0],
      [2400, 1.2, 0.35],
    ] as const) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.value = f > 1000 ? 1.3 : 1;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = f;
      bp.Q.value = q;
      const gg = ctx.createGain();
      gg.gain.value = g;
      // 물결 출렁임
      const lfo = ctx.createOscillator();
      lfo.frequency.value = f > 1000 ? 3.1 : 0.4;
      const lg = ctx.createGain();
      lg.gain.value = g * 0.35;
      lfo.connect(lg).connect(gg.gain);
      lfo.start();
      src.connect(bp).connect(gg).connect(this.streamG);
      src.start(0, Math.random() * 1.5);
    }
    // 나뭇잎 바스락
    this.leafG = ctx.createGain();
    this.leafG.gain.value = 0;
    const ls = ctx.createBufferSource();
    ls.buffer = buf;
    ls.loop = true;
    ls.playbackRate.value = 1.7;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 2600;
    ls.connect(hp).connect(this.leafG).connect(this.master);
    ls.start();
  }

  private env(g: GainNode, t: number, peak: number, a: number, r: number) {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + r);
  }

  private panner(x: number) {
    const ctx = this.ctx!;
    const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (p) p.pan.value = Math.max(-1, Math.min(1, x));
    return p;
  }

  /** 새 지저귐 한 마디 (거리 m, 좌우 -1~1) */
  private bird(dist: number, pan: number) {
    const ctx = this.ctx!;
    const t0 = ctx.currentTime + 0.02;
    const vol = Math.min(0.5, 9 / dist) * 0.45;
    const kind = Math.random();
    const notes = kind < 0.5 ? 2 + Math.floor(Math.random() * 4) : 1 + Math.floor(Math.random() * 2);
    const out = this.panner(pan);
    const base = 2600 + Math.random() * 1600;
    for (let i = 0; i < notes; i++) {
      const t = t0 + i * (kind < 0.5 ? 0.13 : 0.32);
      const o = ctx.createOscillator();
      o.type = "sine";
      const g = ctx.createGain();
      if (kind < 0.5) {
        // 박새: '쯔쯔삐' 높고 짧게 오르내림
        o.frequency.setValueAtTime(base, t);
        o.frequency.exponentialRampToValueAtTime(base * 1.45, t + 0.05);
        o.frequency.exponentialRampToValueAtTime(base * 0.9, t + 0.09);
        this.env(g, t, vol, 0.01, 0.09);
      } else {
        // 직박구리: 높게 길게 내려오는 '삐이요'
        o.frequency.setValueAtTime(base * 1.3, t);
        o.frequency.exponentialRampToValueAtTime(base * 0.7, t + 0.25);
        this.env(g, t, vol * 0.8, 0.02, 0.26);
      }
      o.connect(g);
      if (out) g.connect(out);
      else g.connect(this.master!);
      o.start(t);
      o.stop(t + 0.4);
    }
    if (out) out.connect(this.master!);
  }

  /** 잡음 한 번 (발소리·두드림) */
  private burst(t: number, type: BiquadFilterType, f: number, q: number, vol: number, dur: number, rate = 1) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    s.playbackRate.value = rate;
    const bf = ctx.createBiquadFilter();
    bf.type = type;
    bf.frequency.value = f;
    bf.Q.value = q;
    const g = ctx.createGain();
    this.env(g, t, vol, 0.004, dur);
    s.connect(bf).connect(g).connect(this.master!);
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.05);
  }

  private tone(t: number, f: number, vol: number, dur: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.6, t + dur);
    const g = ctx.createGain();
    this.env(g, t, vol, 0.003, dur);
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  step(surface: Surface) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.01;
    switch (surface) {
      case "gravel": // 자갈: 바스락거리는 여러 겹
        for (let i = 0; i < 4; i++) this.burst(t + i * 0.018 + Math.random() * 0.01, "highpass", 1800 + Math.random() * 1500, 0.8, 0.16, 0.05);
        break;
      case "deck": // 나무 데크: 통 울리는 둔탁한 소리
        this.tone(t, 150 + Math.random() * 30, 0.32, 0.12);
        this.burst(t, "bandpass", 700, 1.5, 0.08, 0.05);
        break;
      case "slab": // 화강암: 딱딱한 짧은 소리
        this.burst(t, "bandpass", 2200, 2, 0.12, 0.03);
        this.tone(t, 90, 0.08, 0.05);
        break;
      case "steel": // 철계단: 쇠 디딤판이 울리는 짧은 금속음
        this.tone(t, 420 + Math.random() * 60, 0.1, 0.09);
        this.tone(t, 1130 + Math.random() * 90, 0.05, 0.12);
        this.burst(t, "bandpass", 3200, 3, 0.07, 0.02);
        break;
      case "paved":
        this.burst(t, "bandpass", 900, 1.2, 0.12, 0.04);
        break;
      default: // 흙길(마사토): 부드럽고 낮게
        this.burst(t, "lowpass", 420, 0.7, 0.3, 0.09);
        this.burst(t + 0.02, "bandpass", 1600, 1, 0.04, 0.05);
    }
  }

  /** 매 프레임 (Scene) */
  update(dt: number, s: { streamDist: number; forest: number; day: boolean; moving: boolean; speedKmh: number; surface: Surface; wind: number }) {
    if (!this.ctx || !this.enabled || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const sv = s.streamDist < 8 ? 1 : Math.max(0, 1 - (s.streamDist - 8) / 112) ** 1.6;
    this.streamG!.gain.setTargetAtTime(sv * 0.55, now, 0.25);
    this.gust += dt * 0.25;
    const gustK = 0.55 + 0.45 * Math.sin(this.gust) * Math.sin(this.gust * 0.37 + 1.3);
    this.leafG!.gain.setTargetAtTime(s.forest * gustK * 0.05 * Math.min(2, s.wind / 2.5), now, 0.4);
    // 새·동물 (낮, 숲)
    if (now > this.nextBird) {
      this.nextBird = now + 1.5 + Math.random() * (s.forest > 0.3 ? 5 : 14);
      if (s.day && s.forest > 0.15) {
        const r = Math.random();
        const dist = 10 + Math.random() * 60;
        const pan = Math.random() * 2 - 1;
        if (r < 0.8) this.bird(dist, pan);
        else if (r < 0.92) {
          // 딱따구리: 1초에 15번쯤 두드림
          const vol = Math.min(0.4, 6 / dist) * 0.5;
          for (let i = 0; i < 12; i++) this.burst(now + 0.05 + i * 0.065, "bandpass", 1200, 4, vol * (1 - i / 16), 0.02);
        } else {
          // 다람쥐 '찍찍'
          for (let i = 0; i < 3; i++) this.tone(now + 0.05 + i * 0.11, 5200 + Math.random() * 600, Math.min(0.25, 4 / dist) * 0.4, 0.03);
        }
      }
    }
    // 발소리: 보폭 약 0.7 m
    if (s.moving && s.speedKmh > 0.3) {
      if (now > this.nextStep) {
        this.step(s.surface);
        this.nextStep = now + Math.max(0.28, 0.7 / (s.speedKmh / 3.6));
      }
    } else this.nextStep = now + 0.1;
  }
}

export const koreaAudio = new KoreaAudio();
