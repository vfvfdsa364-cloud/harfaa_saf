/** تشغيل التطبيق أو إطفاؤه. محفوظة ومحمية على السيرفر فقط. */
export async function readAppOpen(): Promise<boolean> {
  const { getSql } = await import("@/lib/db");
  const sql = await getSql();
  await sql`alter table app_control add column if not exists app_open boolean not null default true`;
  const rows = await sql<{ app_open: boolean }>`select app_open from app_control where id = 1`;
  return rows[0]?.app_open !== false;
}

export async function writeAppOpen(open: boolean): Promise<boolean> {
  const { getSql } = await import("@/lib/db");
  const sql = await getSql();
  await sql`alter table app_control add column if not exists app_open boolean not null default true`;
  await sql`update app_control set app_open = ${open} where id = 1`;
  return open;
}

/** تفعيل أو حذف خيار تأمين الحساب على جهاز واحد. */
export async function readDeviceLockEnabled(): Promise<boolean> {
  const { getSql } = await import("@/lib/db");
  const sql = await getSql();
  await sql`alter table app_control add column if not exists device_lock_enabled boolean not null default true`.catch(() => undefined);
  const rows = await sql<{ device_lock_enabled: boolean }>`select device_lock_enabled from app_control where id = 1`;
  return rows[0]?.device_lock_enabled !== false;
}

export async function writeDeviceLockEnabled(enabled: boolean): Promise<boolean> {
  const { getSql } = await import("@/lib/db");
  const sql = await getSql();
  await sql`alter table app_control add column if not exists device_lock_enabled boolean not null default true`.catch(() => undefined);
  await sql`update app_control set device_lock_enabled = ${enabled} where id = 1`;
  return enabled;
}

