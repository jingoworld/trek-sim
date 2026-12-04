/**
 * Supabase 연결 (진고월드 본편·두드림 온라인 공용).
 * 같은 storageKey 로 세션을 브라우저에 두므로, 같은 사이트에서 본편에 로그인했으면 두드림에서도 그대로 로그인돼 있다.
 * 주소·키는 공개용(publishable) 키라 브라우저 코드에 들어가도 된다 (데이터 보호는 RLS 가 맡음).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const SUPABASE_URL = "https://ephistrmxldsbitznnfj.supabase.co";
export const SUPABASE_KEY = "sb_publishable_2aLjVE2I0qJE4y1tG8W1_w_I4Y179uD";

let client: SupabaseClient | null = null;
export function supabase() {
  client ??= createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: "jgw-auth", detectSessionInUrl: true },
  });
  return client;
}
