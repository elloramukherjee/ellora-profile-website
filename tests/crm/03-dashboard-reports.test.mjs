import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { closeDb, db, signedIn } from "./helpers.mjs";

let c;
before(async () => {
  c = await signedIn();
  // Make sure there is a lost lead and an overdue follow-up to count.
  const ct = await c.request("/api/admin/contacts", { method: "POST", body: { contact: { name: "Report Person", email: "report@example.com" } } });
  const l = await c.request("/api/admin/leads", { method: "POST", body: { contactId: ct.data.id, service: "other", value: 10000 } });
  await c.request(`/api/admin/leads/${l.data.id}/status`, { method: "POST", body: { status: "lost", lostReason: "budget" } });
});
after(closeDb);

/** Parses the reports CSV into { "Report|Group": [count, value] }. */
function parse(csv) {
  const out = {};
  for (const line of csv.replace(/^\uFEFF/, "").split(/\r\n/).slice(1)) {
    const cells = line.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map((x) => x.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"'));
    out[`${cells[0]}|${cells[1]}`] = [cells[2], cells[3]];
  }
  return out;
}

describe("dashboard and reports use real database figures", () => {
  test("dashboard renders the KPI tiles with the real contact count", async () => {
    const r = await c.request("/admin/crm");
    assert.equal(r.status, 200);
    const n = await (await db()).collection("contacts").countDocuments();
    assert.match(r.data, /Total contacts/);
    assert.ok(r.data.includes(`>${n.toLocaleString("en-IN")}<`), `shows ${n} contacts`);
    for (const t of ["New leads", "Qualified", "Follow-ups due", "Customers", "Lost leads", "Monthly lead acquisition", "Leads by source", "Sales pipeline"]) {
      assert.ok(r.data.includes(t), `has "${t}"`);
    }
  });

  test("all-time report figures match direct database counts", async () => {
    const r = await c.request("/api/admin/reports/export?range=all");
    assert.equal(r.status, 200);
    const rows = parse(r.data);
    const d = await db();
    const leads = d.collection("leads");
    assert.equal(Number(rows["Lead conversion rate|All leads"][0]), await leads.countDocuments());
    assert.equal(Number(rows["Won vs lost|Won"][0]), await leads.countDocuments({ status: "won" }));
    assert.equal(Number(rows["Won vs lost|Lost"][0]), await leads.countDocuments({ status: "lost" }));
    assert.equal(Number(rows["Leads by source|Website"][0]), await leads.countDocuments({ source: "website" }));
    assert.equal(Number(rows["Leads by service|CRM Solutions"][0]), await leads.countDocuments({ service: "crm-solutions" }));
    const open = await leads.find({ status: { $nin: ["won", "lost"] } }).toArray();
    assert.equal(Number(rows["Pipeline value|Open pipeline (estimated)"][1]), open.reduce((s, l) => s + (l.value || 0), 0));
    assert.match(r.data, /estimate, not revenue/);
  });

  test("a date range with no leads reports zero, not made-up numbers", async () => {
    const r = await c.request("/api/admin/reports/export?from=2001-01-01&to=2001-12-31");
    const rows = parse(r.data);
    assert.equal(Number(rows["Lead conversion rate|All leads"][0]), 0);
    assert.equal(rows["Lead conversion rate|Win rate"][1], "");
  });

  test("reports page renders for each preset", async () => {
    for (const range of ["30d", "90d", "ytd", "12m", "all"]) {
      const r = await c.request(`/admin/crm/reports?range=${range}`);
      assert.equal(r.status, 200, range);
      assert.match(r.data, /Won vs lost/);
    }
  });
});
