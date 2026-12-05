-- 두드림 온라인 캐릭터 (계정당 슬롯 3개). 진고월드 본편(players)과 같은 로그인 계정, 데이터는 따로.
-- 2026-12-04 Supabase 프로젝트 ephistrmxldsbitznnfj 에 적용함 (migration: dodream_characters)
create table public.dodream_characters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  slot smallint not null check (slot between 0 and 2),
  name text not null check (char_length(name) between 2 and 12),
  class text not null check (class in ('office', 'professor', 'doctor', 'student', 'guide')),
  state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, slot)
);

alter table public.dodream_characters enable row level security;

create policy "dodream chars read own" on public.dodream_characters
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "dodream chars insert own" on public.dodream_characters
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "dodream chars update own" on public.dodream_characters
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "dodream chars delete own" on public.dodream_characters
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.dodream_characters from anon;
grant select, insert, update, delete on public.dodream_characters to authenticated;

-- 2026-12-04 (migration: dodream_characters_add_stewardess) 스튜어디스(아마존 대응) 직업 추가
alter table public.dodream_characters drop constraint if exists dodream_characters_class_check;
alter table public.dodream_characters add constraint dodream_characters_class_check
  check (class in ('office', 'professor', 'doctor', 'student', 'stewardess', 'guide'));

-- 2026-12-05 (migration: dodream_characters_stewardess_to_soldier) 스튜어디스 → 군인 (훈련병 → 특전사·행보관)
alter table public.dodream_characters drop constraint dodream_characters_class_check;
update public.dodream_characters set class = 'soldier' where class = 'stewardess';
alter table public.dodream_characters add constraint dodream_characters_class_check
  check (class in ('office', 'professor', 'doctor', 'student', 'soldier', 'guide'));
