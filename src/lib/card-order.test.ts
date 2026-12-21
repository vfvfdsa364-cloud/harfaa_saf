import assert from "node:assert/strict";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import type { Sql } from "./db.ts";
import { parseCardOrder, saveCardOrder } from "./wallet.ts";

function wrapPg(pg: PGlite): Sql {
  const run = async <T>(text: string, params: unknown[]) => {
    const res = await pg.query<T>(text, params);
    return res.rows;
  };
  const sql = (async <T = Record<string, unknown>>(
    strings: TemplateStringsArray,
    ...values: unknown[]
  ): Promise<T[]> => {
    let text = strings[0];
    for (let i = 0; i < values.length; i += 1) text += `$${i + 1}${strings[i + 1]}`;
    return run<T>(text, values);
  }) as unknown as Sql;
  sql.query = <T = Record<string, unknown>>(text: string, params: unknown[] = []) => run<T>(text, params);
  return sql;
}

test("طلب البطاقة اليدوي توقف ولا يُحفظ", async () => {
  const parsed = parseCardOrder({ phone: "07700000000", amount: 5000, reference: "ZX998877" });
  assert.equal(parsed.image, "");
  assert.equal(parsed.amount, 5000);
  const pg = new PGlite({ parsers: { 20: Number } });
  const sql = wrapPg(pg);
  await assert.rejects(saveCardOrder(sql, parsed.phone, parsed.amount, parsed.reference, ""), /توقف/);
  const tables = await pg.query<{ name: string | null }>("select to_regclass('public.card_orders') as name");
  assert.equal(tables.rows[0]?.name, null);
});
