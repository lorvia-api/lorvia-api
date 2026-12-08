begin;

create table public.lorvia_menus (
  business_id uuid primary key references public.lorvia_businesses(id) on delete cascade,
  qr_id uuid not null unique default gen_random_uuid(),
  draft jsonb not null check (jsonb_typeof(draft) = 'array'),
  source_name text,
  source_base64 text check (length(source_base64) <= 5600000),
  revision uuid not null default gen_random_uuid(),
  published jsonb check (jsonb_typeof(published) = 'array'),
  published_revision uuid,
  reviewed_by text,
  published_at timestamptz,
  check ((published is null and published_revision is null and reviewed_by is null and published_at is null)
      or (published is not null and published_revision is not null and reviewed_by is not null and published_at is not null))
);

create table public.lorvia_menu_translations (
  business_id uuid references public.lorvia_menus(business_id) on delete cascade,
  revision uuid not null,
  language text not null,
  content jsonb not null,
  primary key (business_id, revision, language)
);

create table public.lorvia_menu_activity (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.lorvia_businesses(id) on delete cascade,
  occurred_at timestamptz not null default now(),
  event text not null check (event in ('qr_open','question','language','extract','translate','answer')),
  language text,
  model text,
  input_tokens integer check (input_tokens >= 0),
  output_tokens integer check (output_tokens >= 0),
  cost_usd numeric check (cost_usd >= 0)
);
create index lorvia_menu_activity_date_idx on public.lorvia_menu_activity(occurred_at);

alter table public.lorvia_menus enable row level security;
alter table public.lorvia_menu_translations enable row level security;
alter table public.lorvia_menu_activity enable row level security;
revoke all on public.lorvia_menus, public.lorvia_menu_translations, public.lorvia_menu_activity from anon, authenticated;
grant select, insert, update on public.lorvia_menus, public.lorvia_menu_translations to service_role;
grant select, insert on public.lorvia_menu_activity to service_role;
grant usage on sequence public.lorvia_menu_activity_id_seq to service_role;

create function public.lorvia_menu_metrics()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(m)), '[]'::jsonb)
  from (
    select event, language, count(*) as total,
      sum(input_tokens) as input_tokens, sum(output_tokens) as output_tokens,
      sum(cost_usd) as known_cost_usd, count(cost_usd) as priced_events
    from public.lorvia_menu_activity
    where occurred_at >= now() - interval '30 days'
    group by event, language
    order by event, language
  ) m;
$$;
revoke all on function public.lorvia_menu_metrics() from public, anon, authenticated;
grant execute on function public.lorvia_menu_metrics() to service_role;

commit;
