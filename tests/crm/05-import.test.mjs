import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { BASE, Client, closeDb, db, signedIn } from "./helpers.mjs";

const XLSX = createRequire(path.join(process.cwd(), "package.json"))("xlsx");

let c;
before(async () => {
  c = await signedIn();
});
after(closeDb);

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function xlsxFile(rows, name = "leads.xlsx") {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows, { cellDates: true }), "Leads");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Other"], ["x"]]), "Notes");
  return new File([XLSX.write(wb, { type: "buffer", bookType: "xlsx" })], name, { type: XLSX_TYPE });
}

async function upload(file, { client = c, sheet, csrf = true } = {}) {
  const form = new FormData();
  form.append("file", file);
  if (sheet) form.append("sheet", sheet);
  return client.request("/api/admin/import", { method: "POST", raw: form, csrf });
}

async function runAll(id, start) {
  let r = await c.request(`/api/admin/import/${id}/run`, { method: "POST", body: { start } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  let guard = 0;
  while (!r.data.done && guard++ < 200) r = await c.request(`/api/admin/import/${id}/run`, { method: "POST", body: {} });
  return r.data;
}

describe("Excel / CSV import", () => {
  let job;
  const mappingFrom = (suggested) => Object.fromEntries(suggested.map((k, i) => [k, i]).filter(([k]) => k));
  const options = { createLeads: true, duplicateMode: "fill", defaultService: "other", defaultLeadStatus: "new", tag: "Import test" };

  test("templates download as Excel and CSV", async () => {
    const x = await fetch(`${BASE}/api/admin/import/template`, { headers: { cookie: c.cookieHeader() } });
    assert.equal(x.headers.get("content-type"), XLSX_TYPE);
    const wb = XLSX.read(Buffer.from(await x.arrayBuffer()));
    assert.deepEqual(wb.SheetNames, ["Contacts", "Allowed values"]);
    assert.equal(XLSX.utils.sheet_to_json(wb.Sheets.Contacts, { header: 1 })[0][0], "Full Name");
    const csv = await c.request("/api/admin/import/template?format=csv");
    assert.match(csv.data, /^﻿?Full Name,Email,Phone/);
  });

  test("bad uploads are refused safely", async () => {
    assert.equal((await upload(new File(["just some text"], "fake.xlsx"))).status, 415, "text pretending to be xlsx");
    assert.equal((await upload(new File([new Uint8Array([0x50, 0x4b, 3, 4])], "data.pdf"))).status, 415, "wrong extension");
    assert.equal((await upload(new File([""], "empty.csv"))).status, 400);
    assert.equal((await upload(new File(["Name,Email\n"], "header-only.csv"))).status, 422);
    const many = "Name,Email\n" + Array.from({ length: 5001 }, (_, i) => `P${i},p${i}@x.com`).join("\n");
    const tooMany = await upload(new File([many], "big.csv"));
    assert.equal(tooMany.status, 422);
    assert.match(tooMany.data.error, /more than 5,000 rows/);
    assert.equal((await upload(new File(["Name,Email\nA,a@b.co"], "x.csv"), { client: new Client() })).status, 401);
    assert.equal((await upload(new File(["Name,Email\nA,a@b.co"], "x.csv"), { csrf: false })).status, 403);
  });

  test("an Excel file is read, columns are matched automatically, phone digits and dates survive", async () => {
    await c.request("/api/admin/contacts", { method: "POST", body: { contact: { name: "Existing Person", email: "existing@example.com" } } });
    const r = await upload(
      xlsxFile([
        ["Name", "E-mail", "Mobile", "Company", "Service", "Deal Value", "Stage", "Follow up", "Tags"],
        ["Priya Sharma", "priya@sharmaarch.in", 9845076543, "Sharma Architects", "Website", "1.5 lakh", "Proposal sent", new Date("2027-01-15T00:00:00Z"), "vip; architects"],
        ["Rahul Verma", "rahul@vermalogistics.com", "+91 98860 54321", "Verma Logistics", "WhatsApp bot", 75000, "Qualified", "15/02/2027", ""],
        [],
        ["", "noname@example.com", "", "", "", "", "", "", ""],
        ["Asha Rao", "PRIYA@sharmaarch.in", "", "", "", "", "", "", ""],
        ["Existing Person", "existing@example.com", "", "New Co", "CRM", "", "", "", ""],
        ["Bad Email", "not-an-email", "", "", "", "", "", "", ""],
        ["Odd Stage", "odd@example.com", "", "", "", "", "Maybe", "", ""],
      ]),
    );
    assert.equal(r.status, 200, JSON.stringify(r.data));
    job = r.data;
    assert.deepEqual(job.sheetNames, ["Leads", "Notes"]);
    assert.equal(job.rowCount, 7, "empty row dropped");
    assert.deepEqual(job.suggested, ["name", "email", "phone", "company", "service", "value", "leadStatus", "nextFollowUp", "tags"]);
    assert.equal(job.sample[0][2], "9845076543");
    assert.equal(job.sample[0][7], "2027-01-15");
  });

  test("the review checks every row and saves nothing", async () => {
    const d = await db();
    const before = await d.collection("contacts").countDocuments();
    const r = await c.request(`/api/admin/import/${job.id}/preview`, { method: "POST", body: { mapping: mappingFrom(job.suggested), options } });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    const p = r.data;
    assert.equal(p.total, 7);
    assert.equal(p.newContacts, 2);
    assert.equal(p.existing, 1);
    assert.equal(p.inFileDuplicates, 1);
    assert.equal(p.invalid, 3);
    assert.equal(p.willImport, 3);
    const byRow = Object.fromEntries(p.issues.map((i) => [i.row, i]));
    assert.match(byRow[5].reason, /Name is missing/, "spreadsheet row numbers are kept");
    assert.match(byRow[6].reason, /Same email as row 2/);
    assert.equal(byRow[7].kind, "existing");
    assert.match(byRow[8].reason, /Email/);
    assert.match(byRow[9].reason, /Lead stage "Maybe"/);
    assert.equal(await d.collection("contacts").countDocuments(), before, "nothing saved yet");
  });

  test("an impossible mapping is refused", async () => {
    const noName = await c.request(`/api/admin/import/${job.id}/preview`, { method: "POST", body: { mapping: { email: 1 }, options } });
    assert.equal(noName.status, 422);
    const twice = await c.request(`/api/admin/import/${job.id}/preview`, { method: "POST", body: { mapping: { name: 0, email: 1, phone: 1 }, options } });
    assert.equal(twice.status, 422);
  });

  test("importing saves contacts and leads to MongoDB with the right values", async () => {
    const p = await runAll(job.id, { mapping: mappingFrom(job.suggested), options });
    assert.equal(p.done, true);
    assert.deepEqual(p.summary, { created: 2, updated: 1, unchanged: 0, skipped: 1, failed: 3, leads: 3 });

    const d = await db();
    const priya = await d.collection("contacts").findOne({ email: "priya@sharmaarch.in" });
    assert.equal(priya.source, "import");
    assert.equal(priya.phone, "9845076543");
    assert.equal(priya.phoneNormalized, "+919845076543");
    assert.deepEqual(priya.tags.sort(), ["Import test", "architects", "vip"].sort());
    const lead = await d.collection("leads").findOne({ contactId: priya._id });
    assert.equal(lead.value, 150000);
    assert.equal(lead.status, "proposal");
    assert.equal(lead.service, "web-development");
    assert.equal(lead.source, "import");
    assert.equal(lead.nextFollowUp.toISOString(), "2027-01-15T04:30:00.000Z");

    const rahul = await d.collection("leads").findOne({ email: "rahul@vermalogistics.com" });
    assert.equal(rahul.service, "ai-agents");
    assert.equal(rahul.status, "qualified");
    assert.equal(rahul.value, 75000);

    const existing = await d.collection("contacts").findOne({ email: "existing@example.com" });
    assert.equal(existing.company, "New Co", "empty field filled in");
    assert.ok(await d.collection("activities").findOne({ type: "contact.imported", contactId: priya._id }));
    assert.equal(await d.collection("contacts").countDocuments({ email: "odd@example.com" }), 0);

    const saved = await d.collection("imports").findOne({ fileName: "leads.xlsx" });
    assert.equal(saved.status, "completed");
    assert.equal(saved.rows.length, 0, "uploaded rows removed after import");
  });

  test("running it again changes nothing", async () => {
    const d = await db();
    const leads = await d.collection("leads").countDocuments();
    const p = await runAll(job.id);
    assert.equal(p.summary.created, 2);
    assert.equal(await d.collection("leads").countDocuments(), leads);
  });

  test("the report lists skipped rows with reasons and original values", async () => {
    const r = await c.request(`/api/admin/import/${job.id}/problems`);
    assert.equal(r.status, 200);
    assert.match(r.data, /^﻿?Row,Result,Reason,Name,E-mail/);
    assert.match(r.data, /5,Not imported: problem,Name is missing\.,,noname@example\.com/);
    assert.match(r.data, /Skipped: duplicate in file/);
    const x = await fetch(`${BASE}/api/admin/import/${job.id}/problems?format=xlsx`, { headers: { cookie: c.cookieHeader() } });
    assert.equal(x.headers.get("content-type"), XLSX_TYPE);
    const rows = XLSX.utils.sheet_to_json(XLSX.read(Buffer.from(await x.arrayBuffer())).Sheets["Import report"]);
    assert.equal(rows.length, 4);
  });

  test("CSV keeps leading zeros, and an unfinished import can be cancelled", async () => {
    const r = await upload(new File(["﻿Full Name,Phone,City\nKiran Rao,09845011111,Bengaluru\n"], "people.csv", { type: "text/csv" }));
    assert.equal(r.status, 200);
    assert.equal(r.data.sample[0][1], "09845011111");
    assert.deepEqual(r.data.suggested, ["name", "phone", "location"]);
    assert.equal((await c.request(`/api/admin/import/${r.data.id}`, { method: "DELETE" })).status, 200);
    const again = await c.request(`/api/admin/import/${r.data.id}/run`, { method: "POST", body: { start: { mapping: { name: 0, phone: 1 }, options } } });
    assert.equal(again.status, 409);
  });

  test("contacts and leads export as real Excel files", async () => {
    for (const [url, sheet, col] of [["/api/admin/contacts/export?format=xlsx", "Contacts", "Full Name"], ["/api/admin/leads/export?format=xlsx", "Leads", "Lead ID"]]) {
      const res = await fetch(BASE + url, { headers: { cookie: c.cookieHeader() } });
      assert.equal(res.headers.get("content-type"), XLSX_TYPE);
      const rows = XLSX.utils.sheet_to_json(XLSX.read(Buffer.from(await res.arrayBuffer())).Sheets[sheet]);
      assert.ok(rows.length > 0 && col in rows[0], url);
    }
    const page = await c.request("/admin/crm/import");
    assert.match(page.data, /leads\.xlsx/);
    assert.match(page.data, /Import history/);
  });
});
