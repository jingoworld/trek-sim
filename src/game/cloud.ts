/**
 * 회원가입·로그인·진행 저장 (Supabase 무료 요금제).
 * - 인증: 이메일 + 비밀번호 (Supabase Auth). 세션은 이 브라우저 localStorage 에 유지
 * - 데이터: public.players 한 줄 = 계정 하나 (닉네임·성별·외형 + 게임 진행 JSON). RLS 로 자기 줄만 읽고 씀
 * - 서버에 닿지 않으면(오프라인, 외부 접속을 막는 페이지) '체험 모드'로 이 브라우저에만 저장
 *
 * 아래 주소·키는 공개용(publishable) 키라 브라우저 코드에 들어가도 된다 (데이터 보호는 RLS 가 맡음).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { create } from "zustand";
import type { Appearance } from "./appearance";
import { savedOf, useProfile, type SavedProfile } from "./profile";

const SUPABASE_URL = "https://ephistrmxldsbitznnfj.supabase.co";
const SUPABASE_KEY = "sb_publishable_2aLjVE2I0qJE4y1tG8W1_w_I4Y179uD";

let client: SupabaseClient | null = null;
function sb() {
  client ??= createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: "jgw-auth", detectSessionInUrl: true },
  });
  return client;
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
  /** 비밀번호 재설정 메일의 링크로 들어옴 → 새 비밀번호 입력 */
  recovery: boolean;
}

export const useAuth = create<AuthState>(() => ({
  phase: "boot",
  user: null,
  offline: false,
  reachable: null,
  saving: false,
  lastSaved: null,
  recovery: false,
}));

/** Supabase 오류 → 한국어 안내 */
export function koError(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e);
  if (/invalid login credentials/i.test(m)) return "이메일 또는 비밀번호가 맞지 않습니다";
  if (/already registered|already exists/i.test(m)) return "이미 가입된 이메일입니다. 로그인해 주세요";
  if (/email not confirmed/i.test(m)) return "메일 인증을 마친 뒤 로그인해 주세요 (받은 편지함·스팸함 확인)";
  if (/password should be at least|weak password/i.test(m)) return "비밀번호는 6자 이상, 영문과 숫자를 섞어 주세요";
  if (/rate limit|too many/i.test(m)) return "요청이 많습니다. 잠시 뒤 다시 시도해 주세요";
  if (/invalid email|unable to validate email|email address .* is invalid/i.test(m)) return "사용할 수 없는 이메일 주소입니다. 실제로 받을 수 있는 주소를 넣어 주세요";
  if (/error sending (confirmation|recovery) email|not authorized/i.test(m)) return "인증 메일을 보내지 못했습니다. 잠시 뒤 다시 시도하거나 관리자에게 알려 주세요";
  if (/failed to fetch|network|load failed|fetch/i.test(m)) return "로그인 서버에 연결할 수 없습니다";
  return m;
}

const isNetwork = (e: unknown) => /failed to fetch|networkerror|load failed|network request failed|fetch/i.test((e as { message?: string })?.message ?? "");

type PlayerRow = { nickname: string; gender: "male" | "female"; appearance: Partial<Appearance>; state: Partial<SavedProfile> };

/** 로그인된 계정의 캐릭터·진행을 불러옴 → 없으면 캐릭터 만들기로 */
async function loadPlayer(user: { id: string; email: string }) {
  const { data, error } = await sb().from("players").select("nickname, gender, appearance, state").eq("id", user.id).maybeSingle<PlayerRow>();
  if (error) throw error;
  if (!data) {
    useAuth.setState({ user, phase: "needCharacter", offline: false });
    return;
  }
  const look: Appearance = { ...(data.appearance as Appearance), nickname: data.nickname, gender: data.gender };
  useProfile.getState().load(look, data.state);
  useAuth.setState({ user, phase: "ready", offline: false });
}

/** 앱 시작: 저장된 세션이 있으면 바로 들어감 */
export async function boot() {
  try {
    sb().auth.onAuthStateChange((ev) => {
      if (ev === "PASSWORD_RECOVERY") useAuth.setState({ recovery: true, phase: "signedOut" });
    });
    const { data, error } = await sb().auth.getSession();
    if (error) throw error;
    useAuth.setState({ reachable: true });
    const u = data.session?.user;
    if (u) await loadPlayer({ id: u.id, email: u.email ?? "" });
    else useAuth.setState({ phase: "signedOut" });
    // 서버 연결 확인 (세션이 없으면 getSession 은 네트워크를 쓰지 않으므로 따로)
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

export async function signIn(email: string, password: string) {
  const { data, error } = await sb().auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
  await loadPlayer({ id: data.user.id, email: data.user.email ?? "" });
}

/** 가입: 메일 인증이 켜져 있으면 세션 없이 돌아옴 → true(메일 확인 필요) */
export async function signUp(email: string, password: string): Promise<boolean> {
  const redirect = typeof window !== "undefined" ? window.location.origin + window.location.pathname : undefined;
  const { data, error } = await sb().auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: redirect } });
  if (error) throw error;
  if (!data.session || !data.user) return true;
  // 이미 가입된 이메일이면 identities 가 비어 있음
  if (!data.user.identities?.length) throw new Error("User already registered");
  await loadPlayer({ id: data.user.id, email: data.user.email ?? "" });
  return false;
}

export async function resetPassword(email: string) {
  const redirect = typeof window !== "undefined" ? window.location.origin + window.location.pathname : undefined;
  const { error } = await sb().auth.resetPasswordForEmail(email.trim(), { redirectTo: redirect });
  if (error) throw error;
}

/** 재설정 링크로 들어온 뒤 새 비밀번호 저장 → 바로 들어감 */
export async function updatePassword(password: string) {
  const { data, error } = await sb().auth.updateUser({ password });
  if (error) throw error;
  useAuth.setState({ recovery: false });
  await loadPlayer({ id: data.user.id, email: data.user.email ?? "" });
}

export async function signOut() {
  await flush();
  try {
    await sb().auth.signOut();
  } catch {
    /* 오프라인이어도 화면은 로그아웃 */
  }
  useProfile.getState().load(null, null);
  useAuth.setState({ user: null, phase: "signedOut", offline: false });
}

/** 체험 모드: 서버 없이 이 브라우저에만 저장 */
export function startOffline() {
  const has = useProfile.getState().character;
  useAuth.setState({ user: null, offline: true, phase: has ? "ready" : "needCharacter" });
}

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
    if (s.xp === prev.xp && s.points === prev.points && s.owned === prev.owned && s.equipped === prev.equipped && s.completed === prev.completed && s.character === prev.character && s.totalM === prev.totalM)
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
