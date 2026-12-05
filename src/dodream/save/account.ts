/**
 * 두드림 온라인 계정·캐릭터 저장 (M1)
 * - 로그인은 진고월드 본편과 같은 계정 (Google, Supabase Auth). 본편에서 로그인했으면 두드림에서도 그대로.
 * - 캐릭터는 계정당 슬롯 3개: Supabase public.dodream_characters (RLS: 자기 캐릭터만). 본편 players 와 따로.
 * - 게스트: 이 브라우저(localStorage)에만 저장. 나중에 Google 로그인하면 빈 슬롯으로 옮겨 감.
 */
import { create } from "zustand";
import { supabase } from "../../game/supabase";
import type { ClassId } from "./classes";
import type { Build } from "../skills";
import type { Inventory } from "../items";

export const SLOT_COUNT = 3;

/** 캐릭터마다 따로 저장하는 진행 */
export interface CharState {
  xp: number;
  /** 탈환한 웨이포인트 id (구간별) */
  waypoints: Record<string, string[]>;
  /** 마지막으로 있던 구간 */
  section: string;
  /** 정화한 수 (누적) */
  purified: number;
  /** 플레이 시간 (초) */
  playSec: number;
  /** 스킬 구성 (각성·배운 단계·단축 칸) — 없으면 처음 구성 */
  build?: Build;
  /** 장비·가방 — 없으면 직업 기본 무기 */
  items?: Inventory;
}

export interface DdChar {
  id: string;
  slot: number;
  name: string;
  cls: ClassId;
  state: CharState;
  updatedAt: string;
}

export const emptyState = (): CharState => ({ xp: 0, waypoints: {}, section: "1-1", purified: 0, playSec: 0 });

type Mode = "boot" | "signedOut" | "guest" | "google";

interface AccountState {
  mode: Mode;
  email: string | null;
  chars: (DdChar | null)[];
  busy: boolean;
  error: string | null;
  /** 지금 플레이 중인 캐릭터 */
  playing: DdChar | null;
}

export const useAccount = create<AccountState>(() => ({
  mode: "boot",
  email: null,
  chars: [null, null, null],
  busy: false,
  error: null,
  playing: null,
}));

const LOCAL_KEY = "dd-chars-v1";
const GUEST_FLAG = "dd-guest";
const LINK_FLAG = "dd-link-guest";

type Row = { id: string; slot: number; name: string; class: ClassId; state: Partial<CharState>; updated_at: string };
/** 없어진 직업 → 바뀐 직업 (스튜어디스 → 군인, 2026-12-04) */
const RENAMED: Record<string, ClassId> = { stewardess: "soldier" };
const clsOf = (c: string) => RENAMED[c] ?? (c as ClassId);
const fromRow = (r: Row): DdChar => ({ id: r.id, slot: r.slot, name: r.name, cls: clsOf(r.class), state: { ...emptyState(), ...r.state }, updatedAt: r.updated_at });

function toSlots(list: DdChar[]) {
  const s: (DdChar | null)[] = Array(SLOT_COUNT).fill(null);
  for (const c of list) if (c.slot >= 0 && c.slot < SLOT_COUNT) s[c.slot] = c;
  return s;
}

function readLocal(): DdChar[] {
  try {
    const v = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? "[]") as DdChar[];
    return Array.isArray(v) ? v.map((c) => ({ ...c, cls: clsOf(c.cls), state: { ...emptyState(), ...c.state } })) : [];
  } catch {
    return [];
  }
}
function writeLocal(list: DdChar[]) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(list));
  } catch {
    /* 저장이 막힌 브라우저 — 이번 접속 동안만 유지 */
  }
}
const flag = (k: string, v?: boolean) => {
  try {
    if (v === undefined) return localStorage.getItem(k) === "1";
    if (v) localStorage.setItem(k, "1");
    else localStorage.removeItem(k);
  } catch {
    /* 무시 */
  }
  return false;
};

/** Supabase 오류 → 한국어 안내 */
function ko(e: unknown) {
  const m = (e as { message?: string })?.message ?? String(e);
  if (/duplicate key|unique/i.test(m)) return "그 슬롯에는 이미 캐릭터가 있습니다";
  if (/failed to fetch|network|load failed/i.test(m)) return "서버에 연결할 수 없습니다. 잠시 뒤 다시 시도하거나 게스트로 시작해 주세요";
  if (/provider is not enabled|unsupported provider/i.test(m)) return "Google 로그인이 서버에서 꺼져 있습니다. 게스트로 시작해 주세요";
  return m;
}

async function loadCloud(email: string) {
  const { data, error } = await supabase().from("dodream_characters").select("id, slot, name, class, state, updated_at").order("slot");
  if (error) throw error;
  let list = (data as Row[]).map(fromRow);
  // 게스트 → Google: 이 기기의 게스트 캐릭터를 빈 슬롯으로 옮김
  if (flag(LINK_FLAG)) {
    flag(LINK_FLAG, false);
    const local = readLocal();
    const free = [0, 1, 2].filter((s) => !list.some((c) => c.slot === s));
    for (const c of local) {
      const slot = free.shift();
      if (slot === undefined) break;
      const { data: row, error: e2 } = await supabase()
        .from("dodream_characters")
        .insert({ slot, name: c.name, class: c.cls, state: c.state })
        .select("id, slot, name, class, state, updated_at")
        .single<Row>();
      if (!e2 && row) list = [...list, fromRow(row)];
    }
    writeLocal([]);
    flag(GUEST_FLAG, false);
  }
  useAccount.setState({ mode: "google", email, chars: toSlots(list), error: null });
}

/** 시작: 저장된 로그인 세션 → 서버 캐릭터 / 게스트였으면 이 기기 캐릭터 / 아니면 고르기 화면 */
export async function bootAccount() {
  try {
    const { data, error } = await supabase().auth.getSession();
    if (error) throw error;
    const u = data.session?.user;
    if (u) {
      await loadCloud(u.email ?? "");
      return;
    }
  } catch (e) {
    // 서버에 닿지 않음: 게스트로만
    useAccount.setState({ error: ko(e) });
  }
  if (flag(GUEST_FLAG) || readLocal().length) startGuest();
  else useAccount.setState({ mode: "signedOut" });
}

export function startGuest() {
  flag(GUEST_FLAG, true);
  useAccount.setState({ mode: "guest", email: null, chars: toSlots(readLocal()) });
}

/** Google 로그인 (본편과 같은 계정). 구글 화면에 갔다가 이 주소로 돌아오면 bootAccount() 가 세션을 읽음 */
export async function signInGoogle() {
  useAccount.setState({ busy: true, error: null });
  if (useAccount.getState().mode === "guest" && readLocal().length) flag(LINK_FLAG, true);
  const redirectTo = window.location.origin + window.location.pathname;
  const { error } = await supabase().auth.signInWithOAuth({ provider: "google", options: { redirectTo, queryParams: { prompt: "select_account" } } });
  if (error) useAccount.setState({ busy: false, error: ko(error) });
}

export async function signOut() {
  if (useAccount.getState().mode === "google") await supabase().auth.signOut();
  flag(GUEST_FLAG, false);
  useAccount.setState({ mode: "signedOut", email: null, chars: [null, null, null], playing: null });
}

export async function createChar(slot: number, name: string, cls: ClassId): Promise<DdChar | null> {
  const st = useAccount.getState();
  useAccount.setState({ busy: true, error: null });
  try {
    let c: DdChar;
    if (st.mode === "google") {
      const { data, error } = await supabase()
        .from("dodream_characters")
        .insert({ slot, name: name.trim(), class: cls, state: emptyState() })
        .select("id, slot, name, class, state, updated_at")
        .single<Row>();
      if (error) throw error;
      c = fromRow(data);
    } else {
      c = { id: `local-${Date.now().toString(36)}`, slot, name: name.trim(), cls, state: emptyState(), updatedAt: new Date().toISOString() };
      writeLocal([...readLocal().filter((x) => x.slot !== slot), c]);
    }
    const chars = [...useAccount.getState().chars];
    chars[slot] = c;
    useAccount.setState({ chars, busy: false });
    return c;
  } catch (e) {
    useAccount.setState({ busy: false, error: ko(e) });
    return null;
  }
}

export async function deleteChar(c: DdChar) {
  const st = useAccount.getState();
  useAccount.setState({ busy: true, error: null });
  try {
    if (st.mode === "google") {
      const { error } = await supabase().from("dodream_characters").delete().eq("id", c.id);
      if (error) throw error;
    } else writeLocal(readLocal().filter((x) => x.id !== c.id));
    const chars = [...useAccount.getState().chars];
    chars[c.slot] = null;
    useAccount.setState({ chars, busy: false });
  } catch (e) {
    useAccount.setState({ busy: false, error: ko(e) });
  }
}

/** 진행 저장 (게임 중 주기적으로·중요한 순간에). 실패해도 게임은 계속 — 다음 저장에서 다시 시도 */
export async function saveChar(c: DdChar, state: CharState) {
  c.state = state;
  c.updatedAt = new Date().toISOString();
  const st = useAccount.getState();
  const chars = st.chars.map((x) => (x?.id === c.id ? { ...c } : x));
  useAccount.setState({ chars });
  if (st.mode === "google") {
    const { error } = await supabase().from("dodream_characters").update({ state, updated_at: c.updatedAt }).eq("id", c.id);
    return !error;
  }
  writeLocal(readLocal().map((x) => (x.id === c.id ? { ...c } : x)));
  return true;
}

export const play = (c: DdChar | null) => useAccount.setState({ playing: c });
