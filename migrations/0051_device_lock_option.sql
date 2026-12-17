alter table app_control add column if not exists device_lock_enabled boolean not null default true;
