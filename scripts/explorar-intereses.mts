// Solo lectura: muestra pares INTER/RINTER reales y verifica el campo de exención.
// node --env-file=.env scripts/explorar-intereses.mts
const URL_ = `${process.env.ODOO_URL}/json/2`;
async function oc(model: string, method: string, body: object) {
  const r = await fetch(`${URL_}/${model}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.ODOO_API_KEY}` },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${model}.${method}: ${r.status} ${await r.text()}`);
  return r.json();
}

const campos = await oc("res.partner", "fields_get", { attributes: ["type", "string"] });
console.log("x_studio_exento_interes:", campos.x_studio_exento_interes ?? "NO EXISTE");

const diarios = await oc("account.journal", "search_read", {
  domain: [["name", "ilike", "inter"]],
  fields: ["name", "code", "type"],
});
console.log("Diarios:", diarios);

const rev = await oc("account.move", "search_read", {
  domain: [["journal_id", "in", diarios.map((d: { id: number }) => d.id)], ["reversed_entry_id", "!=", false], ["state", "=", "posted"]],
  fields: ["name", "move_type", "date", "ref", "reversed_entry_id", "partner_id", "amount_total", "journal_id", "create_uid"],
  order: "id desc",
  limit: 3,
});
console.log("Reversiones:", rev);
for (const r of rev) {
  const [orig] = await oc("account.move", "search_read", {
    domain: [["id", "=", r.reversed_entry_id[0]]],
    fields: ["name", "move_type", "date", "ref", "amount_total", "state", "reversal_move_ids", "amount_residual"],
  });
  const lineas = await oc("account.move.line", "search_read", {
    domain: [["move_id", "in", [r.id, orig.id]], ["account_id.account_type", "=", "asset_receivable"]],
    fields: ["move_id", "debit", "credit", "amount_residual", "reconciled", "matching_number", "date_maturity"],
  });
  console.log("Original:", orig, "\nLíneas CxC:", lineas);
}

const pend = await oc("account.move", "search_count", {
  domain: [["journal_id", "in", diarios.map((d: { id: number }) => d.id)], ["state", "=", "posted"], ["reversed_entry_id", "=", false], ["reversal_move_ids", "=", false]],
});
console.log("Intereses publicados sin revertir (todos los contactos):", pend);
const exentos = campos.x_studio_exento_interes
  ? await oc("res.partner", "search_count", { domain: [["x_studio_exento_interes", "=", true]] })
  : "-";
console.log("Contactos exentos:", exentos);
