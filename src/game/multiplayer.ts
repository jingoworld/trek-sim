/**
 * 멀티 모드 1단계 (v2.37, 설계: docs/multiplayer.md)
 * - 로비 채널 하나(Supabase Realtime Presence): 각 접속이 '지금 있는 지역'만 알림 → 지역별 접속자 수
 * - 지역 채널(Realtime Broadcast): 같은 지역에서 걷는 사람끼리 위치를 3 Hz 로 주고받음 → 받은 쪽에서 보간
 * - 보내는 것은 닉네임·외형 색 몇 개·지역 좌표뿐. 계정 id·이메일은 보내지 않는다 (접속마다 새 임의 id)
 * - 끄기: 주소에 ?solo, 또는 서버에 닿지 않으면 자동으로 꺼진 채 동작 (게임은 혼자 모드 그대로)
 */
import type { RealtimeChannel } from "@supabase/supabase-js";
import { create } from "zustand";
import { realtime } from "./cloud";

export const SEND_HZ = 3;
/** 화면에 그리는 다른 플레이어 최대 수 (가까운 순) — 그리기 호출·DOM 이름표 예산 */
export const MAX_PEERS = 12;
/** 이만큼 소식이 없으면 사라진 것으로 */
const STALE_MS = 6000;

export interface PeerSample {
  t: number; // 받은 시각 (performance.now)
  x: number;
  y: number;
  z: number;
  h: number; // 진행 방향 (rad)
}
export interface Peer {
  id: string;
  nick: string;
  color: string;
  a: PeerSample; // 직전
  b: PeerSample; // 최신
}

interface MpState {
  enabled: boolean;
  /** 지역 id → 접속자 수 (나 포함) */
  counts: Record<string, number>;
  /** 지금 접속한 전체 인원 (지구본에 있는 사람 포함, 나 포함) */
  total: number;
  /** 같은 지역의 다른 플레이어 (렌더러가 매 프레임 읽음, 리렌더 없이 Map 직접) */
  peers: Map<string, Peer>;
  peerCount: number;
}

export const useMp = create<MpState>(() => ({ enabled: false, counts: {}, total: 0, peers: new Map(), peerCount: 0 }));

const SOLO = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("solo");
const myId = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().slice(0, 12) : Math.random().toString(36).slice(2, 14);

let lobby: RealtimeChannel | null = null;
let room: RealtimeChannel | null = null;
let roomRegion: string | null = null;
let me = { nick: "트레커", color: "#e0562a", region: null as string | null };

/** 로비 접속 (지구본·지역 어디서든 한 번). 실패하면 조용히 꺼진 상태 */
export function startMultiplayer(nick: string, color: string) {
  me = { ...me, nick: nick.slice(0, 12) || "트레커", color };
  if (SOLO || lobby || typeof window === "undefined") return;
  const rt = realtime();
  if (!rt) return;
  lobby = rt.channel("jgw-lobby", { config: { presence: { key: myId } } });
  lobby
    .on("presence", { event: "sync" }, () => {
      const st = lobby!.presenceState<{ region: string | null }>();
      const counts: Record<string, number> = {};
      for (const metas of Object.values(st)) {
        const r = metas[0]?.region;
        if (r) counts[r] = (counts[r] ?? 0) + 1;
      }
      useMp.setState({ counts, total: Object.keys(st).length });
    })
    .subscribe((status) => {
      if (status === "SUBSCRIBED") {
        useMp.setState({ enabled: true });
        void lobby!.track({ region: me.region });
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        useMp.setState({ enabled: false });
      }
    });
}

/** 지금 있는 지역 (지구본이면 null) → 로비에 알리고 지역 채널을 바꿈 */
export function setMpRegion(region: string | null) {
  if (me.region === region) return;
  me.region = region;
  if (lobby) void lobby.track({ region });
  if (room && roomRegion !== region) {
    void room.unsubscribe();
    room = null;
    roomRegion = null;
    useMp.getState().peers.clear();
    useMp.setState({ peerCount: 0 });
  }
  const rt = realtime();
  if (!region || SOLO || !rt || room) return;
  roomRegion = region;
  room = rt.channel(`jgw-region-${region}`, { config: { broadcast: { self: false } } });
  room
    .on("broadcast", { event: "pos" }, ({ payload }) => onPos(payload as PosMsg))
    .on("broadcast", { event: "bye" }, ({ payload }) => {
      useMp.getState().peers.delete((payload as { id: string }).id);
      useMp.setState({ peerCount: useMp.getState().peers.size });
    })
    .subscribe();
}

interface PosMsg {
  id: string;
  n: string;
  c: string;
  p: [number, number, number];
  h: number;
}

function onPos(m: PosMsg) {
  if (!m || typeof m.id !== "string" || m.id === myId || !Array.isArray(m.p)) return;
  const [x, y, z] = m.p.map(Number);
  if (![x, y, z, m.h].every(Number.isFinite)) return;
  const peers = useMp.getState().peers;
  const s: PeerSample = { t: performance.now(), x, y, z, h: m.h };
  const old = peers.get(m.id);
  const nick = String(m.n ?? "").slice(0, 12) || "트레커";
  const color = /^#[0-9a-f]{6}$/i.test(m.c) ? m.c : "#888888";
  if (old) {
    old.a = old.b;
    old.b = s;
    old.nick = nick;
    old.color = color;
  } else {
    peers.set(m.id, { id: m.id, nick, color, a: s, b: s });
    useMp.setState({ peerCount: peers.size });
  }
}

let lastSend = 0;
/** Walker 가 매 프레임 부름: 걷는 중일 때만 3 Hz 로 위치 전송 */
export function sendMyPos(x: number, y: number, z: number, heading: number) {
  if (!room || !useMp.getState().enabled) return;
  const now = performance.now();
  if (now - lastSend < 1000 / SEND_HZ) return;
  lastSend = now;
  const r = (v: number) => Math.round(v * 10) / 10;
  void room.send({ type: "broadcast", event: "pos", payload: { id: myId, n: me.nick, c: me.color, p: [r(x), r(y), r(z)], h: Math.round(heading * 100) / 100 } satisfies PosMsg });
}

/** 다른 플레이어의 보간 위치: 최신 두 표본 사이를 한 전송 주기 늦게 따라감 (끊김 없이) */
export function peerPose(p: Peer, now: number) {
  const span = Math.max(1, p.b.t - p.a.t);
  const t = Math.max(0, Math.min(1.5, (now - p.b.t) / span)); // 1 넘으면 살짝 외삽, 1.5 에서 멈춤
  let dh = p.b.h - p.a.h;
  dh = Math.atan2(Math.sin(dh), Math.cos(dh));
  return { x: p.a.x + (p.b.x - p.a.x) * t, y: p.a.y + (p.b.y - p.a.y) * t, z: p.a.z + (p.b.z - p.a.z) * t, h: p.a.h + dh * Math.min(1, t) };
}

/** 오래된 플레이어 정리 + 가까운 순 최대 MAX_PEERS */
export function visiblePeers(cx: number, cz: number, now: number): Peer[] {
  const peers = useMp.getState().peers;
  for (const [id, p] of peers) if (now - p.b.t > STALE_MS) peers.delete(id);
  if (peers.size !== useMp.getState().peerCount) useMp.setState({ peerCount: peers.size });
  return [...peers.values()].sort((a, b) => (a.b.x - cx) ** 2 + (a.b.z - cz) ** 2 - ((b.b.x - cx) ** 2 + (b.b.z - cz) ** 2)).slice(0, MAX_PEERS);
}

if (typeof window !== "undefined")
  window.addEventListener("pagehide", () => {
    if (room) void room.send({ type: "broadcast", event: "bye", payload: { id: myId } });
  });
