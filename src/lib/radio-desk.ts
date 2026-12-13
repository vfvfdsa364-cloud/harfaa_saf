import { createServerFn } from "@tanstack/react-start";
import type { Sql } from "@/lib/db";
import { HARFAA_CHANNELS } from "@/lib/harfaa-radio/channels";

const IDS = new Set(HARFAA_CHANNELS.map((channel) => channel.id));

export type RadioDeskPolicy = {
  live: boolean;
  harfaa: boolean;
  approved: string[];
};

export function defaultRadioDesk(): RadioDeskPolicy {
  return {
    live: true,
    harfaa: true,
    approved: HARFAA_CHANNELS.map((channel) => channel.id),
  };
}

function cleanApproved(value: unknown) {
  const list = Array.isArray(value) ? value : String(value ?? "").split(",");
  return list.filter((id): id is string => typeof id === "string" && IDS.has(id));
}

function asBool(value: unknown, fallback: boolean) {
  if (typeof value === "boolean") return value;
  if (value === "t" || value === "true" || value === 1) return true;
  if (value === "f" || value === "false" || value === 0) return false;
  return fallback;
}

async function ensure(sql: Sql) {
  await sql`
    create table if not exists radio_desk (
      id text primary key,
      live_on boolean not null,
      harfaa_on boolean not null,
      channels text not null,
      updated_at bigint not null
    )
  `;
}

export const readRadioDesk = createServerFn({ method: "GET" }).handler(async (): Promise<RadioDeskPolicy> => {
  const fallback = defaultRadioDesk();
  try {
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    await ensure(sql);
    const rows = await sql<{ live_on: unknown; harfaa_on: unknown; channels: unknown }>`
      select live_on, harfaa_on, channels from radio_desk where id = 'main'
    `;
    const row = rows[0];
    if (!row) return fallback;
    return {
      live: asBool(row.live_on, true),
      harfaa: asBool(row.harfaa_on, true),
      approved: cleanApproved(row.channels),
    };
  } catch {
    return fallback;
  }
});

export const saveRadioDesk = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const row = (input ?? {}) as { live?: unknown; harfaa?: unknown; approved?: unknown };
    return {
      live: asBool(row.live, true),
      harfaa: asBool(row.harfaa, true),
      approved: cleanApproved(row.approved),
    };
  })
  .handler(async ({ data }) => {
    const { requireOwner } = await import("@/lib/owner-guard.server");
    const sql = await requireOwner("radio");
    await ensure(sql);
    const channels = data.approved.join(",");
    const now = Date.now();
    await sql`
      insert into radio_desk (id, live_on, harfaa_on, channels, updated_at)
      values ('main', ${data.live}, ${data.harfaa}, ${channels}, ${now})
      on conflict (id) do update set
        live_on = excluded.live_on,
        harfaa_on = excluded.harfaa_on,
        channels = excluded.channels,
        updated_at = excluded.updated_at
    `;
    return { ok: true as const, ...data };
  });
