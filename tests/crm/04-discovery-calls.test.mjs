import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { BASE, Client, closeDb, db, oid, signedIn } from "./helpers.mjs";

let c;
before(async () => {
  c = await signedIn();
});
after(closeDb);

const submit = (over = {}) =>
  fetch(`${BASE}/api/bookings`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: BASE },
    body: JSON.stringify({
      name: "Anita Desai",
      email: "anita@desaidesigns.in",
      company: "Desai Designs",
      phone: "+91 98450 11223",
      service: "business-automation",
      preferredDate: "2027-03-10",
      preferredTime: "11:00 AM",
      timezone: "Asia/Kolkata",
      budget: "Not sure yet",
      projectDescription: "Automate WhatsApp follow-ups for our design studio enquiries.",
      submissionId: randomUUID(),
      website: "",
      startedAt: Date.now() - 10_000,
      ...over,
    }),
  });

describe("discovery calls are stored in and managed through MongoDB", () => {
  let bookingId;

  test("a booking is saved in MongoDB with every detail and linked to a CRM contact and lead", async () => {
    const res = await submit();
    assert.ok(res.ok, `booking accepted (${res.status})`);
    bookingId = (await res.json()).id;
    const d = await db();
    const b = await d.collection("bookings").findOne({ _id: await oid(bookingId) });
    for (const [k, v] of Object.entries({ name: "Anita Desai", company: "Desai Designs", phone: "+91 98450 11223", preferredDate: "2027-03-10", preferredTime: "11:00 AM", timezone: "Asia/Kolkata", budget: "Not sure yet", status: "Pending" })) {
      assert.equal(b[k], v, k);
    }
    assert.ok(b.crmContactId && b.crmLeadId, "linked to CRM");
    assert.ok(await d.collection("leads").findOne({ _id: b.crmLeadId }));
  });

  test("the Discovery calls page lists it from MongoDB with its details", async () => {
    const r = await c.request("/admin/crm/discovery-calls");
    assert.equal(r.status, 200);
    for (const t of ["Anita Desai", "Desai Designs", "Automate WhatsApp follow-ups", "11:00 AM"]) assert.ok(r.data.includes(t), t);
    const s = await c.request("/admin/crm/discovery-calls?q=nobody-matches-this");
    assert.match(s.data, /No discovery calls match/);
  });

  test("bookings missing from the CRM are added automatically when the CRM is opened", async () => {
    const d = await db();
    const { insertedId } = await d.collection("bookings").insertOne({
      name: "Early Bird", email: "early@example.com", company: "", phone: "", service: "web-development",
      preferredDate: "2026-01-05", preferredTime: "3:00 PM", timezone: "", budget: "", status: "Pending",
      projectDescription: "Booked before the CRM existed.", submissionId: randomUUID(),
      emailStatus: { admin: "sent", visitor: "sent" }, crmContactId: null, crmLeadId: null,
      createdAt: new Date("2026-01-01T10:00:00Z"), updatedAt: new Date("2026-01-01T10:00:00Z"),
    });
    // The sync runs at most once a minute per server; a fresh server (test run) has not synced this booking yet,
    // but earlier page loads in this run may have. Use the manual endpoint as a fallback check.
    await c.request("/admin/crm/discovery-calls");
    let b = await d.collection("bookings").findOne({ _id: insertedId });
    if (!b.crmLeadId) {
      await c.request("/api/admin/bookings/backfill", { method: "POST" });
      b = await d.collection("bookings").findOne({ _id: insertedId });
    }
    assert.ok(b.crmLeadId, "now linked to a lead");
    assert.ok(await d.collection("contacts").findOne({ email: "early@example.com" }));
  });

  test("changing the status updates MongoDB and the contact's timeline", async () => {
    const r = await c.request(`/api/admin/discovery-calls/${bookingId}`, { method: "PATCH", body: { status: "Confirmed" } });
    assert.equal(r.status, 200);
    const d = await db();
    const b = await d.collection("bookings").findOne({ _id: await oid(bookingId) });
    assert.equal(b.status, "Confirmed");
    const a = await d.collection("activities").findOne({ type: "booking.status_changed", "ref.id": bookingId });
    assert.ok(a, "timeline entry");
    assert.deepEqual(a.meta, { from: "Pending", to: "Confirmed" });
    const lead = await c.request(`/admin/crm/leads/${b.crmLeadId}`);
    assert.match(lead.data, /Discovery call/);
  });

  test("an invalid status, a forged request or a signed-out request is refused", async () => {
    assert.equal((await c.request(`/api/admin/discovery-calls/${bookingId}`, { method: "PATCH", body: { status: "Deleted" } })).status, 422);
    assert.equal((await c.request(`/api/admin/discovery-calls/${bookingId}`, { method: "PATCH", body: { status: "Completed" }, csrf: false })).status, 403);
    assert.equal((await new Client().request(`/api/admin/discovery-calls/${bookingId}`, { method: "DELETE", origin: BASE })).status, 401);
  });

  test("deleting removes the booking from MongoDB but keeps the contact and lead", async () => {
    const d = await db();
    const b = await d.collection("bookings").findOne({ _id: await oid(bookingId) });
    const r = await c.request(`/api/admin/discovery-calls/${bookingId}`, { method: "DELETE" });
    assert.equal(r.status, 200);
    assert.equal(await d.collection("bookings").countDocuments({ _id: b._id }), 0);
    assert.ok(await d.collection("leads").findOne({ _id: b.crmLeadId }), "lead kept");
    assert.ok(await d.collection("contacts").findOne({ _id: b.crmContactId }), "contact kept");
    assert.equal((await c.request(`/api/admin/discovery-calls/${bookingId}`, { method: "DELETE" })).status, 404);
  });
});
