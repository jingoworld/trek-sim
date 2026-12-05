import * as THREE from "three";

/**
 * 스킬 연출용 파티클 풀 — 미리 잡아 둔 배열을 돌려 써서 프레임마다 새 객체를 만들지 않음.
 * 풀 하나 = InstancedMesh 하나 (그리기 호출 1번).
 * - additive: 색을 어둡게 해서 사라지게 (가산 혼합이라 검정 = 투명)
 * - 그 밖(불투명 툰): 크기를 줄여서 사라지게
 */
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e3 = new THREE.Euler();
const p3 = new THREE.Vector3();
const s3 = new THREE.Vector3();
const c3 = new THREE.Color();

/** 크기 변화: 0 = 점점 작아짐, 1 = 커졌다가 작아짐 (연기), 2 = 그대로 (반짝) */
export type SizeMode = 0 | 1 | 2;

export class ParticlePool {
  readonly n: number;
  private x: Float32Array;
  private y: Float32Array;
  private z: Float32Array;
  private vx: Float32Array;
  private vy: Float32Array;
  private vz: Float32Array;
  private age: Float32Array;
  private life: Float32Array;
  private size: Float32Array;
  private r: Float32Array;
  private g: Float32Array;
  private b: Float32Array;
  private grav: Float32Array;
  private drag: Float32Array;
  private mode: Uint8Array;
  private head = 0;

  constructor(n: number) {
    this.n = n;
    this.x = new Float32Array(n);
    this.y = new Float32Array(n);
    this.z = new Float32Array(n);
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.vz = new Float32Array(n);
    this.age = new Float32Array(n).fill(1);
    this.life = new Float32Array(n).fill(0);
    this.size = new Float32Array(n);
    this.r = new Float32Array(n);
    this.g = new Float32Array(n);
    this.b = new Float32Array(n);
    this.grav = new Float32Array(n);
    this.drag = new Float32Array(n);
    this.mode = new Uint8Array(n);
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color: THREE.Color, grav = 0, drag = 0, mode: SizeMode = 0) {
    const i = this.head;
    this.head = (this.head + 1) % this.n;
    this.x[i] = x;
    this.y[i] = y;
    this.z[i] = z;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.vz[i] = vz;
    this.age[i] = 0;
    this.life[i] = life;
    this.size[i] = size;
    this.r[i] = color.r;
    this.g[i] = color.g;
    this.b[i] = color.b;
    this.grav[i] = grav;
    this.drag[i] = drag;
    this.mode[i] = mode;
  }

  /** 움직이고 InstancedMesh 에 씀. floor: 바닥 높이 (튀어 오른 파편이 땅에 멈춤) */
  update(dt: number, im: THREE.InstancedMesh | null, additive: boolean, spin: number, floor?: (x: number, z: number) => number) {
    let k = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.age[i] >= this.life[i]) continue;
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) continue;
      const d = Math.max(0, 1 - this.drag[i] * dt);
      this.vx[i] *= d;
      this.vz[i] *= d;
      this.vy[i] = this.vy[i] * d - this.grav[i] * dt;
      this.x[i] += this.vx[i] * dt;
      this.y[i] += this.vy[i] * dt;
      this.z[i] += this.vz[i] * dt;
      if (floor && this.grav[i] > 0) {
        const fy = floor(this.x[i], this.z[i]) + 0.05;
        if (this.y[i] < fy) {
          this.y[i] = fy;
          this.vy[i] *= -0.3;
          this.vx[i] *= 0.6;
          this.vz[i] *= 0.6;
        }
      }
      if (!im || k >= im.instanceMatrix.count) continue;
      const u = this.age[i] / this.life[i];
      const m = this.mode[i];
      const sz = this.size[i] * (m === 0 ? 1 - u * u : m === 1 ? Math.sin(Math.min(1, u * 1.15) * Math.PI) * (0.6 + u * 0.8) : 1);
      e3.set(this.age[i] * spin + i, i * 1.7 + this.age[i] * spin * 0.6, 0);
      q.setFromEuler(e3);
      m4.compose(p3.set(this.x[i], this.y[i], this.z[i]), q, s3.setScalar(Math.max(0.0001, sz)));
      im.setMatrixAt(k, m4);
      const f = additive ? (m === 2 ? 1 - u : Math.min(1, (1 - u) * 1.6)) : 1;
      im.setColorAt(k, c3.setRGB(this.r[i] * f, this.g[i] * f, this.b[i] * f));
      k++;
    }
    if (!im) return;
    im.count = k;
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }
}
