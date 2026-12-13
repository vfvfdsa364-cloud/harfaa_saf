import { createServerFn } from "@tanstack/react-start";
import type { Sql } from "@/lib/db";
import { HARFAA_CHANNELS } from "@/lib/harfaa-radio/channels";

const IDS = new Set(HARFAA_CHANNELS.map((channel) => channel.id));

export type RadioDeskPolicy = {
  live: boolean;
  harfaa: boolean;
  approved: string[];
  clips: string[];
};

export function defaultRadioDesk(): RadioDeskPolicy {
  return {
    live: true,
    harfaa: true,
    approved: HARFAA_CHANNELS.map((channel) => channel.id),
    clips: [],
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
  await sql`
    create table if not exists radio_clips (
      channel_id text primary key,
      file_name text not null,
      mime text not null,
      audio text not null,
      updated_at bigint not null
    )
  `;
}

const CLIP_MIME = new Set(["audio/mpeg", "audio/mp3", "audio/mp4", "audio/webm", "audio/ogg", "audio/wav", "audio/aac"]);

async function clipIds(sql: Sql) {
  const rows = await sql<{ channel_id: unknown }>`select channel_id from radio_clips`;
  return cleanApproved(rows.map((item) => String(item.channel_id ?? "")));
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
    const clips = await clipIds(sql);
    const row = rows[0];
    if (!row) return { ...fallback, clips };
    return {
      live: asBool(row.live_on, true),
      harfaa: asBool(row.harfaa_on, true),
      approved: cleanApproved(row.channels),
      clips,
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
    const clips = await clipIds(sql);
    return { ok: true as const, live: data.live, harfaa: data.harfaa, approved: data.approved, clips };
  });

export const saveRadioClip = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const row = (input ?? {}) as { channelId?: unknown; name?: unknown; mime?: unknown; audio?: unknown };
    const channelId = typeof row.channelId === "string" ? row.channelId : "";
    const mime = typeof row.mime === "string" ? row.mime.split(";")[0].trim().toLowerCase() : "";
    const audio = typeof row.audio === "string" ? row.audio.replace(/\s/g, "") : "";
    const name = typeof row.name === "string" ? row.name.replace(/[^\w.\u0600-\u06FF -]/g, "").slice(0, 80) : "تسجيل";
    return { channelId, mime, audio, name };
  })
  .handler(async ({ data }) => {
    if (!IDS.has(data.channelId) || !CLIP_MIME.has(data.mime) || data.audio.length < 32 || data.audio.length > 4_400_000) {
      throw new Error("الملف يجب أن يكون تسجيلاً صوتياً أصغر من ٣ ميغا.");
    }
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data.audio)) throw new Error("الملف غير صالح.");
    const { requireOwner } = await import("@/lib/owner-guard.server");
    const sql = await requireOwner("radio");
    await ensure(sql);
    const now = Date.now();
    await sql`
      insert into radio_clips (channel_id, file_name, mime, audio, updated_at)
      values (${data.channelId}, ${data.name || "تسجيل"}, ${data.mime}, ${data.audio}, ${now})
      on conflict (channel_id) do update set
        file_name = excluded.file_name,
        mime = excluded.mime,
        audio = excluded.audio,
        updated_at = excluded.updated_at
    `;
    return { ok: true as const, clips: await clipIds(sql) };
  });

export const readRadioClip = createServerFn({ method: "GET" })
  .validator((input: unknown) => {
    const channelId = typeof (input as { channelId?: unknown } | null)?.channelId === "string"
      ? (input as { channelId: string }).channelId
      : "";
    return { channelId };
  })
  .handler(async ({ data }) => {
    if (!IDS.has(data.channelId)) return { audio: "", mime: "", name: "" };
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    await ensure(sql);
    const rows = await sql<{ mime: unknown; audio: unknown; file_name: unknown }>`
      select mime, audio, file_name from radio_clips where channel_id = ${data.channelId}
    `;
    const row = rows[0];
    if (!row || typeof row.audio !== "string") return { audio: "", mime: "", name: "" };
    let owner = false;
    try {
      const { requireOwner } = await import("@/lib/owner-guard.server");
      await requireOwner("radio");
      owner = true;
    } catch {
      owner = false;
    }
    if (!owner) {
      const desk = await sql<{ harfaa_on: unknown; channels: unknown }>`
        select harfaa_on, channels from radio_desk where id = 'main'
      `;
      const rowDesk = desk[0];
      const approved = cleanApproved(rowDesk?.channels);
      const open = rowDesk ? asBool(rowDesk.harfaa_on, true) : true;
      const allowed = approved.length ? approved : defaultRadioDesk().approved;
      if (!open || !allowed.includes(data.channelId)) return { audio: "", mime: "", name: "" };
    }
    return {
      audio: row.audio,
      mime: typeof row.mime === "string" ? row.mime : "audio/mpeg",
      name: typeof row.file_name === "string" ? row.file_name : "تسجيل",
    };
  });
