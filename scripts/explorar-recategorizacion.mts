// Solo lectura: última factura de cliente confirmada por contacto y cuántos entrarían en la recategorización automática.
// node --env-file=.env scripts/explorar-recategorizacion.mts [partnerId]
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

type Grupo = { commercial_partner_id: [number, string] | false; "invoice_date:max": string | false };
// Los intereses (diario "Intereses Cuentas Corrientes") son facturas de cliente pero no compras.
const [diario] = await oc("account.journal", "search_read", { domain: [["name", "=", "Intereses Cuentas Corrientes"]], fields: ["id"], limit: 1 });
const grupos: Grupo[] = await oc("account.move", "formatted_read_group", {
  domain: [["move_type", "=", "out_invoice"], ["state", "=", "posted"], ["journal_id", "!=", diario.id]],
  groupby: ["commercial_partner_id"],
  aggregates: ["invoice_date:max"],
});
const ultimas = grupos.filter((g) => g.commercial_partner_id && g["invoice_date:max"]);
const corte = new Date();
corte.setFullYear(corte.getFullYear() - 1);
const corteStr = corte.toISOString().slice(0, 10);
const viejos = ultimas.filter((g) => (g["invoice_date:max"] as string) <= corteStr);
const fechas = ultimas.map((g) => g["invoice_date:max"] as string).sort();
console.log(`Última factura más vieja: ${fechas[0]}; más nueva: ${fechas.at(-1)}`);
console.log(`Clientes con facturas: ${ultimas.length}; última factura <= ${corteStr}: ${viejos.length}`);
for (const g of viejos.slice(0, 10)) console.log(`  ${(g.commercial_partner_id as [number, string]).join(" ")}: ${g["invoice_date:max"]}`);

const pid = Number(process.argv[2]);
if (pid) {
  const g = ultimas.find((x) => (x.commercial_partner_id as [number, string])[0] === pid);
  console.log(`\nContacto ${pid}: última factura ${g ? g["invoice_date:max"] : "NINGUNA"}`);
}
