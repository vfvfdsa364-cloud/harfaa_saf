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

test("طلب البطاقة يُقبل بلا صورة ويُحفظ بانتظار التأكيد", async () => {
  const parsed = parseCardOrder({ phone: "07700000000", amount: 5000, reference: "ZX998877" });
  assert.equal(parsed.image, "");
  assert.equal(parsed.amount, 5000);
  assert.throws(() => parseCardOrder({ phone: "07700000000", amount: 5000, reference: "ZX998877", image: "not-a-photo" }), /يُسمح بالصور فقط/);

  const pg = new PGlite({ parsers: { 20: Number } });
  const sql = wrapPg(pg);
  const first = await saveCardOrder(sql, parsed.phone, parsed.amount, parsed.reference, parsed.image);
  assert.match(first.message, /تأكيد/);
  const rows = await sql<{ status: string; image: string; amount: number; wallet: string }>`
    select status, image, amount, wallet from card_orders where id = ${first.id}
  `;
  assert.equal(rows[0]?.status, "PENDING");
  assert.equal(rows[0]?.image, "");
  assert.equal(Number(rows[0]?.amount), 5000);
  assert.equal(rows[0]?.wallet, "captain");
  await assert.rejects(saveCardOrder(sql, parsed.phone, 10000, parsed.reference, ""), /مستخدم مسبقاً/);
});
