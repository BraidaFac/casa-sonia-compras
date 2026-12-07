// Solo lectura: contactos con crédito y deuda abiertos en cuentas a cobrar, y el ir.cron «Créditos» de Odoo.
// node --env-file=.env scripts/explorar-creditos.mts [partnerId]
const URL_ = `${process.env.ODOO_URL}/json/2`;
async function oc(model: string, method: string, body: object) {
  const r = await fetch(`${URL_}/${model}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.ODOO_API_KEY}` },
    body: JSON.stringify({ context: { lang: "es_AR" }, ...body }),
  });
  if (!r.ok) throw new Error(`${model}.${method}: ${r.status} ${await r.text()}`);
  return r.json();
}

const [cron] = await oc("ir.cron", "search_read", { domain: [["cron_name", "=", "Créditos"]], fields: ["active", "nextcall", "interval_number", "interval_type"] });
console.log("ir.cron «Créditos»:", cron ?? "NO EXISTE");
const campos = await oc("res.partner", "fields_get", { attributes: ["type"] });
console.log("x_studio_creditos_por_aplicar:", campos.x_studio_creditos_por_aplicar ?? "NO EXISTE");

const base = [["account_id.account_type", "=", "asset_receivable"], ["parent_state", "=", "posted"], ["reconciled", "=", false]];
const K = "partner_id.commercial_partner_id";
type Grupo = { [K]: [number, string]; "amount_residual:sum": number };
const grupos = async (signo: string) =>
  new Map<number, [string, number]>(
    (await oc("account.move.line", "formatted_read_group", { domain: [...base, ["amount_residual", signo, 0]], groupby: [K], aggregates: ["amount_residual:sum"] }))
      .filter((g: Grupo) => g[K])
      .map((g: Grupo) => [g[K][0], [g[K][1], g["amount_residual:sum"]]]),
  );
const creditos = await grupos("<");
const deudas = await grupos(">");
const ambos = [...creditos].filter(([id]) => deudas.has(id));
console.log(`\nContactos con crédito: ${creditos.size}; con crédito y deuda: ${ambos.length}`);
for (const [id, [nombre, c]] of ambos) console.log(`  ${id} ${nombre}: crédito ${c}, deuda ${deudas.get(id)![1]}`);

const pid = Number(process.argv[2]) || ambos[0]?.[0];
if (pid) {
  const ls = await oc("account.move.line", "search_read", {
    domain: [...base, [K, "=", pid], ["amount_residual", "!=", 0]],
    fields: ["move_name", "move_type", "journal_id", "date", "date_maturity", "amount_residual"],
    order: "date_maturity asc, id asc",
  });
  console.log(`\nLíneas abiertas de ${pid}:`);
  for (const l of ls) console.log(`  ${l.id} ${l.date_maturity} ${l.move_type.padEnd(11)} ${l.move_name.padEnd(20)} ${String(l.amount_residual).padStart(12)} ${l.journal_id[1]}`);
}
