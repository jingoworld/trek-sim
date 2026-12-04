/**
 * 로그인·진행 저장 (Supabase 무료 요금제).
 * - v2.37: 회원가입 없음. '게스트(이 기기에만 저장)' 또는 'Google 로그인(Supabase Auth OAuth)' 두 가지만.
 *   게스트가 Google 을 연결하면 이 기기의 진행을 계정으로 옮긴다 (LINK_FLAG). 세션은 이 브라우저 localStorage 에 유지
 * - 예전 이메일 계정: Supabase 는 같은 (인증된) 이메일의 Google 로그인을 같은 사용자로 자동 연결한다
 * - 데이터: public.players 한 줄 = 계정 하나 (닉네임·성별·외형 + 게임 진행 JSON). RLS 로 자기 줄만 읽고 씀
 * - 서버에 닿지 않으면(오프라인, 외부 접속을 막는 페이지) '체험 모드'로 이 브라우저에만 저장
 *
 * 아래 주소·키는 공개용(publishable) 키라 브라우저 코드에 들어가도 된다 (데이터 보호는 RLS 가 맡음).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { create } from "zustand";
import type { Appearance } from "./appearance";
import { migrateXp, savedOf, useProfile, XP_VERSION, type SavedProfile } from "./profile";

const SUPABASE_URL = "https://ephistrmxldsbitznnfj.supabase.co";
const SUPABASE_KEY = "sb_publishable_2aLjVE2I0qJE4y1tG8W1_w_I4Y179uD";

let client: SupabaseClient | null = null;
function sb() {
  client ??= createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: "jgw-auth", detectSessionInUrl: true },
  });
  return client;
}

/** 멀티 모드용 Realtime 클라이언트 (서버에 닿지 않는 환경이면 null) */
export function realtime(): SupabaseClient | null {
  return useAuth.getState().reachable === false ? null : sb();
}

export type Phase = "boot" | "signedOut" | "needCharacter" | "ready";

interface AuthState {
  phase: Phase;
  /** 로그인한 계정 (체험 모드면 null) */
  user: { id: string; email: string } | null;
  /** 서버에 닿지 않아 체험 모드인가 */
  offline: boolean;
  /** 서버 연결 확인 결과 (false = 이 환경에서 로그인 불가) */
  reachable: boolean | null;
  saving: boolean;
  lastSaved: number | null;
}

export const useAuth = create<AuthState>(() => ({
  phase: "boot",
  user: null,
  offline: false,
  reachable: null,
  saving: false,
  lastSaved: null,
}));

/** Supabase 오류 → 한국어 안내 */
export function koError(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e);
  if (/provider is not enabled|unsupported provider/i.test(m)) return "Google 로그인이 아직 서버에서 켜져 있지 않습니다. 게스트로 시작해 주세요";
  if (/rate limit|too many/i.test(m)) return "요청이 많습니다. 잠시 뒤 다시 시도해 주세요";
  if (/failed to fetch|network|load failed|fetch/i.test(m)) return "로그인 서버에 연결할 수 없습니다";
  return m;
}

const isNetwork = (e: unknown) => /failed to fetch|networkerror|load failed|network request failed|fetch/i.test((e as { message?: string })?.message ?? "");

type PlayerRow = { nickname: string; gender: "male" | "female"; appearance: Partial<Appearance>; state: Partial<SavedProfile> };

/** 로그인된 계정의 캐릭터·진행을 불러옴 → 없으면 캐릭터 만들기로 */
async function loadPlayer(user: { id: string; email: string }) {
  const { data, error } = await sb().from("players").select("nickname, gender, appearance, state").eq("id", user.id).maybeSingle<PlayerRow>();
  if (error) throw error;
  const linking = takeLinkFlag();
  const local = useProfile.getState();
  if (!data) {
    // 게스트 → Google 연결: 이 기기의 캐릭터·진행을 그대로 새 계정에 저장
    if (linking && local.character) {
      useAuth.setState({ user, offline: false });
      await createCharacter(local.character, true);
      return;
    }
    useAuth.setState({ user, phase: "needCharacter", offline: false });
    return;
  }
  // 이미 계정이 있는데 게스트 진행이 더 많으면(경험치 기준) 그쪽을 남김 — 같은 사람의 두 기록이므로 더 앞선 쪽
  if (linking && local.character && local.xp > migratedXp(data.state)) {
    useAuth.setState({ user, phase: "ready", offline: false });
    dirty = true;
    await flush();
    return;
  }
  const look: Appearance = { ...(data.appearance as Appearance), nickname: data.nickname, gender: data.gender };
  useProfile.getState().load(look, data.state);
  useAuth.setState({ user, phase: "ready", offline: false });
}

/** 게스트 → Google 연결 중 표시 (OAuth 로 다른 페이지에 갔다 돌아오므로 localStorage) */
const LINK_FLAG = "jgw-link-guest";
function takeLinkFlag() {
  try {
    const v = localStorage.getItem(LINK_FLAG) === "1";
    localStorage.removeItem(LINK_FLAG);
    return v;
  } catch {
    return false;
  }
}
const migratedXp = (st: Partial<SavedProfile> | null) => {
  if (!st || st.xp === undefined) return 0;
  return (st.xpVer ?? 1) < XP_VERSION ? migrateXp(st.xp) : st.xp;
};

/** 앱 시작: 저장된 세션이 있으면 바로 들어감 (Google 로그인에서 돌아온 경우 포함) */
export async function boot() {
  try {
    const { data, error } = await sb().auth.getSession();
    if (error) throw error;
    useAuth.setState({ reachable: true });
    const u = data.session?.user;
    if (u) await loadPlayer({ id: u.id, email: u.email ?? "" });
    else if (useProfile.getState().character && wasGuest()) startGuest();
    else useAuth.setState({ phase: "signedOut" });
    if (!u) void ping();
  } catch (e) {
    useAuth.setState({ phase: "signedOut", reachable: isNetwork(e) ? false : null });
  }
}

/** 인증 서버에 닿는지 (외부 접속이 막힌 페이지에서는 false) */
async function ping() {
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/health`, { headers: { apikey: SUPABASE_KEY } });
    useAuth.setState({ reachable: r.ok || r.status < 500 });
  } catch {
    useAuth.setState({ reachable: false });
  }
}

/**
 * Google 로그인 (Supabase OAuth). 구글 화면으로 갔다가 이 주소로 돌아오면 boot() 가 세션을 읽는다.
 * linkGuest: 게스트 진행을 계정으로 옮김
 */
export async function signInWithGoogle(linkGuest = false) {
  try {
    if (linkGuest) localStorage.setItem(LINK_FLAG, "1");
  } catch {
    /* 저장이 막혀 있으면 이어받기 없이 로그인만 */
  }
  const redirectTo = typeof window !== "undefined" ? window.location.origin + window.location.pathname + window.location.search : undefined;
  const { error } = await sb().auth.signInWithOAuth({ provider: "google", options: { redirectTo, queryParams: { prompt: "select_account" } } });
  if (error) {
    takeLinkFlag();
    throw error;
  }
}

export async function signOut() {
  await flush();
  try {
    await sb().auth.signOut();
  } catch {
    /* 오프라인이어도 화면은 로그아웃 */
  }
  useProfile.getState().load(null, null);
  try {
    localStorage.removeItem(GUEST_FLAG);
  } catch {
    /* 무시 */
  }
  useAuth.setState({ user: null, phase: "signedOut", offline: false });
}

/** 게스트: 서버 없이 이 브라우저에만 저장 (기기를 바꾸거나 브라우저 데이터를 지우면 사라질 수 있음) */
const GUEST_FLAG = "jgw-guest";
function wasGuest() {
  try {
    return localStorage.getItem(GUEST_FLAG) === "1";
  } catch {
    return false;
  }
}
export function startGuest() {
  try {
    localStorage.setItem(GUEST_FLAG, "1");
  } catch {
    /* 메모리만 */
  }
  const has = useProfile.getState().character;
  useAuth.setState({ user: null, offline: true, phase: has ? "ready" : "needCharacter" });
}
/** 예전 이름 */
export const startOffline = startGuest;

/** 캐릭터 만들기 완료 → 서버에 첫 저장 */
export async function createCharacter(look: Appearance, keepLocal: boolean) {
  const p = useProfile.getState();
  if (keepLocal) p.setCharacter(look);
  else p.load(look, null);
  const { user, offline } = useAuth.getState();
  if (user && !offline) {
    const s = useProfile.getState();
    const { error } = await sb()
      .from("players")
      .insert({ id: user.id, nickname: look.nickname.trim(), gender: look.gender, appearance: look, state: savedOf(s) });
    if (error) throw error;
  }
  useAuth.setState({ phase: "ready" });
}

// ---------- 진행 자동 저장: 바뀌고 2초 뒤 (한꺼번에) ----------
let timer: ReturnType<typeof setTimeout> | null = null;
let dirty = false;

export async function flush() {
  if (timer) clearTimeout(timer);
  timer = null;
  const { user, offline, phase } = useAuth.getState();
  const s = useProfile.getState();
  if (!dirty || !user || offline || phase !== "ready" || !s.character) return;
  dirty = false;
  useAuth.setState({ saving: true });
  const { error } = await sb()
    .from("players")
    .update({ nickname: s.character.nickname, gender: s.character.gender, appearance: s.character, state: savedOf(s) })
    .eq("id", user.id);
  useAuth.setState({ saving: false, lastSaved: error ? useAuth.getState().lastSaved : Date.now() });
  if (error) dirty = true; // 다음 변경 때 다시 시도
}

let started = false;
export function startAutoSave() {
  if (started || typeof window === "undefined") return;
  started = true;
  useProfile.subscribe((s, prev) => {
    if (s.xp === prev.xp && s.points === prev.points && s.owned === prev.owned && s.equipped === prev.equipped && s.completed === prev.completed && s.visited === prev.visited && s.character === prev.character && s.totalM === prev.totalM)
      return;
    dirty = true;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void flush(), 2000);
  });
  // 창을 닫거나 다른 앱으로 갈 때 바로 저장
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void flush();
  });
}
