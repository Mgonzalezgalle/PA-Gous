create table if not exists tenants (
  id text primary key,
  company_name text not null,
  client_name text not null,
  industry text,
  city text,
  created_at timestamptz default now()
);

create table if not exists portal_users (
  username text primary key,
  email text unique not null,
  display_name text not null,
  role text not null,
  scope text not null,
  client_name text,
  password_hash text,
  is_active boolean default true,
  created_at timestamptz default now()
);

create table if not exists portal_user_tenants (
  username text not null references portal_users(username) on delete cascade,
  tenant_id text not null references tenants(id) on delete cascade,
  primary key (username, tenant_id)
);
