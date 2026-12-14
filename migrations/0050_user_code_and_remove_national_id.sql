-- Replace National ID requirement with an auto-generated unique per-user code (HRF-XXXXXX)

alter table members add column if not exists user_code text;

do $$
declare
  alphabet text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  rec record;
  candidate text;
  idx integer;
  exists_flag boolean;
begin
  -- Backfill unique user_code (HRF-XXXXXX) for all existing members
  for rec in
    select phone
    from members
    where user_code is null
       or user_code = ''
       or user_code !~ '^HRF-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$'
  loop
    loop
      candidate := 'HRF-';
      for idx in 1..6 loop
        candidate := candidate || substr(alphabet, floor(random() * 32)::integer + 1, 1);
      end loop;

      select exists(
        select 1 from members m where m.user_code = candidate
      ) into exists_flag;

      if not exists_flag and to_regclass('public.harfaa_member_codes') is not null then
        select exists(
          select 1 from harfaa_member_codes c where c.code = candidate
        ) into exists_flag;
      end if;

      exit when not exists_flag;
    end loop;

    update members
    set user_code = candidate
    where phone = rec.phone;
  end loop;

  -- Upgrade any legacy HRF-K- / HRF-U- rows in harfaa_member_codes to unified HRF-XXXXXX format
  if to_regclass('public.harfaa_member_codes') is not null then
    for rec in
      select c.phone, c.role, m.user_code as member_code
      from harfaa_member_codes c
      left join members m on m.phone = c.phone and m.role = c.role
      where c.code !~ '^HRF-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$'
    loop
      candidate := null;
      if rec.member_code is not null and rec.member_code ~ '^HRF-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$' then
        select exists(
          select 1 from harfaa_member_codes c2 where c2.code = rec.member_code
        ) into exists_flag;
        if not exists_flag then
          candidate := rec.member_code;
        end if;
      end if;

      if candidate is null then
        loop
          candidate := 'HRF-';
          for idx in 1..6 loop
            candidate := candidate || substr(alphabet, floor(random() * 32)::integer + 1, 1);
          end loop;
          select exists(
            select 1 from harfaa_member_codes c2 where c2.code = candidate
          ) into exists_flag;
          if not exists_flag then
            select exists(
              select 1 from members m2 where m2.user_code = candidate and m2.phone <> rec.phone
            ) into exists_flag;
          end if;
          exit when not exists_flag;
        end loop;
      end if;

      update harfaa_member_codes
      set code = candidate
      where phone = rec.phone and role = rec.role;
    end loop;
  end if;

  -- Remove NOT NULL / clear stored Iraqi National IDs cleanly
  if to_regclass('public.captain_identity_forms') is not null then
    alter table captain_identity_forms alter column national_id drop not null;
    alter table captain_identity_forms alter column national_id set default '';
    update captain_identity_forms set national_id = '' where coalesce(national_id, '') <> '';
  end if;

  if to_regclass('public.user_national_id_records') is not null then
    update user_national_id_records
    set national_id_encrypted = '',
        national_id_hash = null,
        national_id_masked = '',
        national_id_image_path = '',
        status = 'approved',
        team_allowed = true,
        rejection_reason = ''
    where coalesce(national_id_encrypted, '') <> ''
       or national_id_hash is not null
       or coalesce(national_id_masked, '') <> ''
       or coalesce(national_id_image_path, '') <> ''
       or status <> 'approved'
       or team_allowed <> true;
  end if;

  if to_regclass('public.identity_links') is not null then
    update identity_links
    set national_id = '',
        national_sha = ''
    where coalesce(national_id, '') <> ''
       or coalesce(national_sha, '') <> '';
  end if;

  if to_regclass('public.private_verification_files') is not null then
    delete from private_verification_files where slot = 'national_id';
  end if;
end $$;

create unique index if not exists members_user_code_uidx
  on members (user_code)
  where user_code is not null and user_code <> '';
