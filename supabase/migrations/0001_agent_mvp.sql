create extension if not exists pgcrypto;

create or replace function set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create table if not exists wecom_contacts (
  id uuid primary key default gen_random_uuid(),
  wecom_userid text not null unique,
  wecom_chatid text,
  display_name text,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists openclaw_users (
  id uuid primary key default gen_random_uuid(),
  openclaw_user_id text not null unique,
  email text,
  phone text,
  company text,
  plan text,
  account_status text,
  profile jsonb not null default '{}',
  synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists user_identity_map (
  id uuid primary key default gen_random_uuid(),
  wecom_userid text not null references wecom_contacts(wecom_userid),
  openclaw_user_id text not null references openclaw_users(openclaw_user_id),
  bind_status text not null default 'active',
  bound_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_user_identity_map_bind_status check (bind_status in ('active', 'disabled')),
  unique (wecom_userid, openclaw_user_id)
);

create table if not exists support_cases (
  id uuid primary key default gen_random_uuid(),
  case_no text not null unique,
  wecom_userid text not null,
  wecom_chatid text,
  openclaw_user_id text,
  title text not null,
  original_message text not null,
  status text not null default 'received',
  priority text not null default 'normal',
  category text not null default 'unknown',
  resolution text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_support_cases_status check (status in ('received', 'pending_binding', 'pending_staff', 'resolved', 'closed')),
  constraint chk_support_cases_priority check (priority in ('low', 'normal', 'high', 'urgent'))
);

create table if not exists case_events (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references support_cases(id) on delete cascade,
  event_type text not null,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists case_context_snapshots (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references support_cases(id) on delete cascade,
  context jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists agent_runs (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references support_cases(id) on delete cascade,
  agent_name text not null,
  status text not null,
  input jsonb not null default '{}',
  output jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_agent_runs_status check (status in ('completed', 'failed'))
);

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  case_id uuid references support_cases(id) on delete cascade,
  channel text not null,
  recipient text not null,
  status text not null default 'pending',
  payload jsonb not null default '{}',
  created_at timestamptz not null default now(),
  constraint chk_notifications_status check (status in ('pending', 'sent', 'failed'))
);

create index if not exists idx_support_cases_wecom_userid on support_cases(wecom_userid);
create index if not exists idx_support_cases_openclaw_user_id on support_cases(openclaw_user_id);
create index if not exists idx_support_cases_status_created_at on support_cases(status, created_at desc);
create index if not exists idx_support_cases_wecom_chatid on support_cases(wecom_chatid);
create index if not exists idx_case_events_case_id on case_events(case_id);
create index if not exists idx_case_events_case_id_created_at on case_events(case_id, created_at desc);
create index if not exists idx_case_context_snapshots_case_id_created_at on case_context_snapshots(case_id, created_at desc);
create index if not exists idx_agent_runs_case_id on agent_runs(case_id);

drop trigger if exists set_wecom_contacts_updated_at on wecom_contacts;
create trigger set_wecom_contacts_updated_at
before update on wecom_contacts
for each row
execute function set_updated_at();

drop trigger if exists set_openclaw_users_updated_at on openclaw_users;
create trigger set_openclaw_users_updated_at
before update on openclaw_users
for each row
execute function set_updated_at();

drop trigger if exists set_user_identity_map_updated_at on user_identity_map;
create trigger set_user_identity_map_updated_at
before update on user_identity_map
for each row
execute function set_updated_at();

drop trigger if exists set_support_cases_updated_at on support_cases;
create trigger set_support_cases_updated_at
before update on support_cases
for each row
execute function set_updated_at();

drop trigger if exists set_agent_runs_updated_at on agent_runs;
create trigger set_agent_runs_updated_at
before update on agent_runs
for each row
execute function set_updated_at();
