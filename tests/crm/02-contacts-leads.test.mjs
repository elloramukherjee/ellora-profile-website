import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { BASE, Client, closeDb, db, oid, signedIn } from "./helpers.mjs";

let c;
before(async () => {
  c = await signedIn();
});
after(closeDb);

const contact = (over = {}) => ({ name: "Asha Rao", email: "Asha.Rao@Example.com", phone: "+91 98450 12345", company: "Rao Interiors", source: "manual", ...over });
const createContact = (body, allowDuplicate = false) => c.request("/api/admin/contacts", { method: "POST", body: { contact: body, allowDuplicate } });

describe("contacts", () => {
  let id;

  test("admin API refuses anonymous and CSRF-less requests", async () => {
    assert.equal((await new Client().request("/api/admin/contacts")).status, 401);
    const r = await c.request("/api/admin/contacts", { method: "POST", body: { contact: contact() }, csrf: false });
    assert.equal(r.status, 403);
  });

  test("validation: a name and one way to reach them are required", async () => {
    const r1 = await createContact({ name: "", email: "x@example.com" });
    assert.equal(r1.status, 422);
    assert.ok(r1.data.fieldErrors.name);
    const r2 = await createContact({ name: "No Contact Details" });
    assert.equal(r2.status, 422);
    assert.ok(r2.data.fieldErrors.email);
  });

  test("manual creation stores normalised email and phone, and logs the timeline", async () => {
    const r = await createContact(contact());
    assert.equal(r.status, 201);
    id = r.data.id;
    const doc = await (await db()).collection("contacts").findOne({ email: "asha.rao@example.com" });
    assert.equal(doc.phoneNormalized, "+919845012345");
    const acts = await (await db()).collection("activities").find({ contactId: doc._id }).toArray();
    assert.ok(acts.some((a) => a.type === "contact.created"));
  });

  test("duplicate prevention: same email in different case → 409 naming the existing contact", async () => {
    const r = await createContact(contact({ name: "A. Rao", email: "ASHA.RAO@example.com", phone: "" }));
    assert.equal(r.status, 409);
    assert.equal(r.data.duplicate.id, id);
  });

  test("duplicate prevention: same phone written differently → 409", async () => {
    const r = await createContact(contact({ name: "Someone", email: "other@example.com", phone: "098450 12345" }));
    assert.equal(r.status, 409);
  });

  test("'add anyway' creates a second contact when confirmed", async () => {
    const r = await createContact(contact({ name: "Asha Rao (Mumbai)", email: "asha.rao@example.com", phone: "" }), true);
    assert.equal(r.status, 201);
    await c.request(`/api/admin/contacts/${r.data.id}`, { method: "DELETE" });
  });

  test("editing records the change on the timeline", async () => {
    const r = await c.request(`/api/admin/contacts/${id}`, { method: "PATCH", body: contact({ industry: "Interior design", tags: ["referral"] }) });
    assert.equal(r.status, 200);
    assert.equal(r.data.contact.industry, "Interior design");
    const acts = await (await db()).collection("activities").find({ type: "contact.updated" }).toArray();
    assert.ok(acts.length >= 1);
  });

  test("search by name, company, phone digits and tag; filter by source", async () => {
    await createContact({ name: "Vikram Shah", email: "vikram@shahfoods.in", company: "Shah Foods", source: "manual" });
    for (const q of ["asha", "Rao Interiors", "45012345", "referral"]) {
      const r = await c.request(`/api/admin/contacts?q=${encodeURIComponent(q)}`);
      assert.equal(r.status, 200);
      assert.ok(r.data.items.some((x) => x._id === id), `search "${q}" finds Asha`);
      assert.ok(!r.data.items.some((x) => x.name === "Vikram Shah"), `search "${q}" excludes Vikram`);
    }
    const bySource = await c.request("/api/admin/contacts?source=website");
    assert.ok(!bySource.data.items.some((x) => x._id === id));
  });

  test("regex characters in search are treated as text", async () => {
    const r = await c.request(`/api/admin/contacts?q=${encodeURIComponent(".*(")}`);
    assert.equal(r.status, 200);
    assert.equal(r.data.total, 0);
  });

  test("CSV export neutralises spreadsheet formulas", async () => {
    await createContact({ name: "Formula Test", email: "formula@example.com", company: "=HYPERLINK(\"http://evil\")" });
    const r = await c.request("/api/admin/contacts/export?q=formula");
    assert.equal(r.status, 200);
    assert.match(r.headers.get("content-type"), /text\/csv/);
    assert.match(r.data, /Full Name,Email/);
    assert.match(r.data, /'=HYPERLINK/);
  });
});

describe("leads and pipeline", () => {
  let contactId, leadId;

  before(async () => {
    const r = await createContact({ name: "Meera Iyer", email: "meera@iyerclinic.com", company: "Iyer Clinic" });
    contactId = r.data.id;
  });

  test("create a lead for an existing contact; lead numbers are sequential", async () => {
    const r1 = await c.request("/api/admin/leads", { method: "POST", body: { contactId, service: "ai-agents", value: 60000, priority: "high" } });
    assert.equal(r1.status, 201);
    leadId = r1.data.id;
    const r2 = await c.request("/api/admin/leads", { method: "POST", body: { contactId, service: "web-development", value: 40000 } });
    assert.equal(r2.data.number, r1.data.number + 1);
    const lead = (await c.request(`/api/admin/leads/${leadId}`)).data.lead;
    assert.equal(lead.status, "new");
    assert.equal(lead.name, "Meera Iyer");
    const ct = await (await db()).collection("contacts").findOne({ email: "meera@iyerclinic.com" });
    assert.equal(ct.status, "active", "contact becomes an active lead");
  });

  test("creating a lead with 'new contact' details reuses a matching contact", async () => {
    const r = await c.request("/api/admin/leads", {
      method: "POST",
      body: { newContact: { name: "Meera I.", email: "MEERA@iyerclinic.com" }, service: "crm-solutions" },
    });
    assert.equal(r.status, 201);
    const n = await (await db()).collection("contacts").countDocuments({ email: "meera@iyerclinic.com" });
    assert.equal(n, 1);
  });

  test("moving a lead records the previous status on the timeline", async () => {
    for (const s of ["contacted", "qualified", "proposal"]) {
      const r = await c.request(`/api/admin/leads/${leadId}/status`, { method: "POST", body: { status: s } });
      assert.equal(r.status, 200);
    }
    const acts = await (await db()).collection("activities").find({ type: "lead.status_changed" }).sort({ createdAt: 1 }).toArray();
    assert.deepEqual(acts.slice(-3).map((a) => [a.meta.from, a.meta.to]), [["new", "contacted"], ["contacted", "qualified"], ["qualified", "proposal"]]);
  });

  test("won → contact becomes a customer, conversion logged", async () => {
    const r = await c.request(`/api/admin/leads/${leadId}/status`, { method: "POST", body: { status: "won" } });
    assert.equal(r.status, 200);
    const d = await db();
    assert.equal((await d.collection("contacts").findOne({ email: "meera@iyerclinic.com" })).status, "customer");
    assert.ok(await d.collection("activities").findOne({ type: "lead.converted" }));
    assert.ok((await d.collection("leads").findOne({ status: "won" })).wonAt);
  });

  test("an invalid status is rejected", async () => {
    const r = await c.request(`/api/admin/leads/${leadId}/status`, { method: "POST", body: { status: "maybe" } });
    assert.equal(r.status, 422);
  });

  test("setting a next follow-up creates a follow-up; completing it clears the lead's date", async () => {
    const lead2 = (await c.request("/api/admin/leads?q=Meera")).data.items.find((l) => l.status === "new");
    const due = new Date(Date.now() + 2 * 864e5).toISOString();
    const r = await c.request(`/api/admin/leads/${lead2._id}`, { method: "PATCH", body: { nextFollowUp: due } });
    assert.equal(r.status, 200);
    assert.ok(r.data.lead.nextFollowUp);
    const d = await db();
    const task = await d.collection("tasks").findOne({ leadId: await oid(r.data.lead._id) });
    assert.ok(task, "follow-up created");
    const done = await c.request(`/api/admin/tasks/${task._id}`, { method: "PATCH", body: { status: "done" } });
    assert.equal(done.status, 200);
    const after = (await c.request(`/api/admin/leads/${lead2._id}`)).data.lead;
    assert.equal(after.nextFollowUp, null);
  });

  test("list filters: open leads only", async () => {
    const r = await c.request("/api/admin/leads?status=open");
    assert.ok(r.data.items.every((l) => !["won", "lost"].includes(l.status)));
  });

  test("lead CSV export has the lead ID column", async () => {
    const r = await c.request("/api/admin/leads/export");
    assert.match(r.data, /Lead ID,Lead Name/);
    assert.match(r.data, /L-\d{4}/);
  });
});

describe("follow-ups", () => {
  test("create, reschedule, complete; overdue view", async () => {
    const past = new Date(Date.now() - 3 * 864e5).toISOString();
    const r = await c.request("/api/admin/tasks", { method: "POST", body: { title: "Call back Vikram", dueAt: past, priority: "high", reminderMinutes: 60 } });
    assert.equal(r.status, 201);
    const overdue = await c.request("/api/admin/tasks?view=overdue");
    assert.ok(overdue.data.tasks.some((t) => t._id === r.data.id));
    const later = new Date(Date.now() + 5 * 864e5).toISOString();
    assert.equal((await c.request(`/api/admin/tasks/${r.data.id}`, { method: "PATCH", body: { dueAt: later } })).status, 200);
    const upcoming = await c.request("/api/admin/tasks?view=upcoming");
    assert.ok(upcoming.data.tasks.some((t) => t._id === r.data.id));
    assert.equal((await c.request(`/api/admin/tasks/${r.data.id}`, { method: "PATCH", body: { status: "done" } })).status, 200);
    const completed = await c.request("/api/admin/tasks?view=completed");
    assert.ok(completed.data.tasks.some((t) => t._id === r.data.id));
    assert.ok(await (await db()).collection("activities").findOne({ type: "task.rescheduled" }));
  });
});

describe("website forms → CRM", () => {
  const booking = (over = {}) => ({
    name: "Rohan Gupta",
    email: "Rohan@GuptaTextiles.in",
    company: "Gupta Textiles",
    phone: "98450 77777",
    service: "crm-solutions",
    preferredDate: new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10),
    preferredTime: "11:00 AM",
    budget: "₹75,000 – ₹2,00,000",
    projectDescription: "We need a CRM connected to our website enquiry form and WhatsApp.",
    timezone: "Asia/Kolkata",
    submissionId: randomUUID(),
    website: "",
    startedAt: Date.now() - 10_000,
    ...over,
  });
  const submit = (body) => fetch(`${BASE}/api/bookings`, { method: "POST", headers: { "content-type": "application/json", origin: BASE }, body: JSON.stringify(body) });

  test("a booking creates contact, lead, timeline entry and a reply follow-up (and still succeeds as before)", async () => {
    const res = await submit(booking());
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.ok, true);
    const d = await db();
    const ct = await d.collection("contacts").findOne({ email: "rohan@guptatextiles.in" });
    assert.ok(ct, "contact created");
    assert.equal(ct.source, "website");
    assert.deepEqual(ct.services, ["crm-solutions"]);
    const lead = await d.collection("leads").findOne({ "sourceRef.kind": "booking", "sourceRef.id": body.id });
    assert.ok(lead, "lead created");
    assert.equal(lead.source, "website");
    assert.equal(lead.budget, "₹75,000 – ₹2,00,000");
    assert.ok(await d.collection("activities").findOne({ type: "booking.submitted", "ref.id": body.id }));
    const task = await d.collection("tasks").findOne({ "sourceRef.id": body.id });
    assert.ok(task && task.status === "open", "reply follow-up created");
    const b = await d.collection("bookings").findOne({ _id: await oid(body.id) });
    assert.equal(String(b.crmLeadId), String(lead._id));
    assert.equal(b.emailStatus.admin, "skipped", "no emails during tests");
  });

  test("a second booking from the same person reuses the contact and adds a new lead", async () => {
    const res = await submit(booking({ email: "rohan@guptatextiles.in", service: "web-development", submissionId: randomUUID() }));
    assert.equal(res.status, 201);
    const d = await db();
    assert.equal(await d.collection("contacts").countDocuments({ email: "rohan@guptatextiles.in" }), 1);
    const ct = await d.collection("contacts").findOne({ email: "rohan@guptatextiles.in" });
    assert.equal(await d.collection("leads").countDocuments({ contactId: ct._id }), 2);
    assert.deepEqual([...ct.services].sort(), ["crm-solutions", "web-development"]);
  });

  test("bookings saved before the CRM are added by the backfill, once", async () => {
    const d = await db();
    await d.collection("bookings").insertOne({
      name: "Old Booking", email: "old@example.com", company: "", phone: "", service: "business-automation",
      preferredDate: "2026-11-01", preferredTime: "10:00 AM", timezone: "", budget: "", status: "Pending",
      projectDescription: "Booked before the CRM existed, needs to be imported.", submissionId: randomUUID(),
      emailStatus: { admin: "sent", visitor: "sent" }, createdAt: new Date("2026-11-01T05:00:00Z"), updatedAt: new Date(),
    });
    const r1 = await c.request("/api/admin/bookings/backfill", { method: "POST" });
    assert.equal(r1.status, 200);
    assert.equal(r1.data.done, 1);
    assert.equal((await c.request("/api/admin/bookings/backfill", { method: "POST" })).data.done, 0);
    assert.ok(await d.collection("contacts").findOne({ email: "old@example.com" }));
  });
});

describe("deleting a contact", () => {
  test("removes their leads, follow-ups and timeline", async () => {
    const d = await db();
    const ct = await d.collection("contacts").findOne({ email: "rohan@guptatextiles.in" });
    const r = await c.request(`/api/admin/contacts/${ct._id}`, { method: "DELETE" });
    assert.equal(r.status, 200);
    assert.equal(await d.collection("contacts").countDocuments({ _id: ct._id }), 0);
    assert.equal(await d.collection("leads").countDocuments({ contactId: ct._id }), 0);
    assert.equal(await d.collection("tasks").countDocuments({ contactId: ct._id }), 0);
    assert.equal(await d.collection("activities").countDocuments({ contactId: ct._id }), 0);
    assert.ok(await d.collection("auditLog").findOne({ action: "contact.deleted" }));
  });

  test("unknown or malformed ids → 404", async () => {
    assert.equal((await c.request("/api/admin/contacts/000000000000000000000000", { method: "DELETE" })).status, 404);
    assert.equal((await c.request("/api/admin/contacts/not-an-id")).status, 404);
  });
});
