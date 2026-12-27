-- Solo campaign: missions won by each player. Kept apart from the games, which
-- are deleted once finished. Service-role only (no policy), like the game data.
create table if not exists public.campaign_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  mission_id text not null,
  best_turn integer not null,
  completed_at timestamptz not null default now(),
  primary key (user_id, mission_id)
);

alter table public.campaign_progress enable row level security;
