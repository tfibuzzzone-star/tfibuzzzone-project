-- TBZ platform schema v1. Applied by src/migrate.ts. Never edit an applied migration; add a new one.
create table if not exists schema_version (version int primary key, applied_at timestamptz not null default now());

create table if not exists states (id text primary key, name text not null, name_te text);
create table if not exists districts (id text primary key, state_id text not null references states(id), name text not null);
create table if not exists localities (id text primary key, district_id text not null references districts(id), name text not null);

create table if not exists theatres (
  id text primary key,
  locality_id text not null references localities(id),
  name text not null,
  address text,
  pin text,
  status_note text,
  sources jsonb not null default '[]',
  demo boolean not null default false,
  verified boolean not null default false,
  search text not null default ''
);
create index if not exists theatres_locality on theatres(locality_id);
create index if not exists theatres_search on theatres using gin (to_tsvector('simple', search));

create table if not exists screens (
  id text primary key,
  theatre_id text not null references theatres(id),
  name text not null,
  reported_capacity int,
  format text not null default '2D'
);
create index if not exists screens_theatre on screens(theatre_id);

-- A layout version is immutable once a show uses it. A new chart gets a new version.
create table if not exists layouts (
  id text primary key,
  screen_id text not null references screens(id),
  version int not null,
  illustrative boolean not null,
  data jsonb not null,
  capacity int not null,
  created_at timestamptz not null default now(),
  unique (screen_id, version)
);

create table if not exists movies (
  id text primary key,
  title text not null,
  title_te text,
  language text not null,
  certificate text,
  runtime_min int,
  genres text[] not null default '{}',
  synopsis text,
  poster_url text,
  backdrop_url text,
  trailer_url text,
  demo boolean not null default false
);

create table if not exists shows (
  id text primary key,
  movie_id text not null references movies(id),
  screen_id text not null references screens(id),
  layout_id text not null references layouts(id),
  starts_at timestamptz not null,
  language text not null,
  format text not null,
  demo boolean not null default false
);
create index if not exists shows_movie_time on shows(movie_id, starts_at);
create index if not exists shows_screen_time on shows(screen_id, starts_at);

-- One row per sellable seat per show: the single source of truth for availability.
create table if not exists show_seats (
  show_id text not null references shows(id) on delete cascade,
  seat_key text not null,
  tier text not null,
  price int not null,
  status text not null default 'free' check (status in ('free', 'held', 'booked', 'blocked')),
  hold_id uuid,
  hold_expires_at timestamptz,
  booking_id uuid,
  version bigint not null default 0,
  primary key (show_id, seat_key)
);
create index if not exists show_seats_hold on show_seats(hold_id) where hold_id is not null;

create table if not exists holds (
  id uuid primary key,
  show_id text not null references shows(id) on delete cascade,
  token_hash text not null,
  seat_keys text[] not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  state text not null default 'active' check (state in ('active', 'released', 'confirmed', 'expired'))
);

create table if not exists bookings (
  id uuid primary key,
  reference text not null unique,
  hold_id uuid not null unique references holds(id),
  show_id text not null references shows(id) on delete cascade,
  seat_keys text[] not null,
  total int not null,
  created_at timestamptz not null default now()
);

-- Every inventory change is auditable.
create table if not exists seat_events (
  id bigserial primary key,
  show_id text not null,
  seat_keys text[] not null,
  action text not null,
  hold_id uuid,
  at timestamptz not null default now()
);

insert into schema_version (version) values (1) on conflict do nothing;
