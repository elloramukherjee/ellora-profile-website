import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { BASE, closeDb, db, oid, signedIn } from "./helpers.mjs";

const SECRET = process.env.CRM_TEST_WA_SECRET;
const VERIFY = process.env.CRM_TEST_WA_VERIFY;
const GOOGLE = process.env.CRM_TEST_GOOGLE;
const PHONE_ID = "1234567890";
const HOOK = `${BASE}/api/webhooks/whatsapp`;

const fake = async (path, body) => (await fetch(GOOGLE + path, { method: body ? "POST" : "GET", body: body ? JSON.stringify(body) : undefined })).json();

let seq = 0;
const wamid = () => `wamid.TEST${Date.now()}${++seq}`;
const now = () => Math.floor(Date.now() / 1000);

function payload({ messages = [], statuses = [], contacts = [], phoneId = PHONE_ID }) {
  return {
    object: "whatsapp_business_account",
    entry: [{ id: "WABA", changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { display_phone_number: "15550001111", phone_number_id: phoneId }, contacts, messages, statuses } }] }],
  };
}
const textMsg = (from, body, extra = {}) => ({ from, id: wamid(), timestamp: String(now()), type: "text", text: { body }, ...extra });
const who = (wa_id, name) => ({ wa_id, profile: { name } });

async function hook(body, { secret = SECRET, raw, signature } = {}) {
  const text = raw ?? JSON.stringify(body);
  const sig = signature ?? "sha256=" + createHmac("sha256", secret).update(text).digest("hex");
  return fetch(HOOK, { method: "POST", headers: { "content-type": "application/json", "x-hub-signature-256": sig }, body: text });
}
async function receive(from, name, text, extra) {
  const m = textMsg(from, text, extra);
  const r = await hook(payload({ messages: [m], contacts: [who(from, name)] }));
  assert.equal(r.status, 200);
  return m.id;
}
const msg = async (externalId) => (await db()).collection("messages").findOne({ channel: "whatsapp", externalId });

let c;
let farhanId;
before(async () => {
  c = await signedIn();
  const r = await c.request("/api/admin/contacts", { method: "POST", body: { contact: { name: "Farhan Ali", whatsapp: "+91 98450 33344", company: "Ali Traders" } } });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  farhanId = r.data.id;
});
after(closeDb);

describe("WhatsApp webhook (Meta Cloud API)", () => {
  test("Meta's verification answers the challenge only with the right verify token", async () => {
    const ok = await fetch(`${HOOK}?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(VERIFY)}&hub.challenge=1158201444`);
    assert.equal(ok.status, 200);
    assert.equal(await ok.text(), "1158201444");
    assert.equal((await fetch(`${HOOK}?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=1`)).status, 403);
    assert.equal((await fetch(`${HOOK}?hub.verify_token=${encodeURIComponent(VERIFY)}&hub.challenge=1`)).status, 403);
    assert.equal((await fetch(`${HOOK}?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(VERIFY)}&hub.challenge=%3Cscript%3E`)).status, 403);
  });

  test("only requests signed with the app secret are accepted", async () => {
    const body = payload({ messages: [textMsg("919845000001", "forged")] });
    const before = await (await db()).collection("messages").countDocuments({ channel: "whatsapp" });
    assert.equal((await fetch(HOOK, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).status, 401);
    assert.equal((await hook(body, { secret: "not-the-secret" })).status, 401);
    const sigForOther = "sha256=" + createHmac("sha256", SECRET).update("{}").digest("hex");
    assert.equal((await hook(body, { signature: sigForOther })).status, 401, "signature must match this exact body");
    assert.equal((await hook(null, { raw: "{not json" })).status, 400);
    assert.equal((await hook({ object: "page", entry: [] })).status, 200);
    assert.equal(await (await db()).collection("messages").countDocuments({ channel: "whatsapp" }), before, "nothing stored");
  });

  test("messages are stored once, linked to known contacts by number, and media is described", async () => {
    const known = await receive("919845033344", "Farhan", "Hi Ellora, can we add a payment page to our site?");
    const m = await msg(known);
    assert.equal(String(m.contactId), farhanId);
    assert.equal(m.review, "linked");
    assert.equal(m.peer, "+919845033344");
    assert.equal(m.fromName, "Farhan");
    assert.ok(await (await db()).collection("activities").findOne({ type: "whatsapp.received", contactId: await oid(farhanId) }));

    const lead = textMsg("919845055566", "Hello! I need a website with online booking for my salon in Indiranagar.");
    const p = payload({ messages: [lead], contacts: [who("919845055566", "Kavya")] });
    assert.equal((await hook(p)).status, 200);
    assert.equal((await hook(p)).status, 200, "Meta retries are fine");
    assert.equal(await (await db()).collection("messages").countDocuments({ channel: "whatsapp", externalId: lead.id }), 1, "stored once");
    const stored = await msg(lead.id);
    assert.equal(stored.review, "pending");
    assert.equal(stored.contactId, null);

    const photo = { from: "919845055566", id: wamid(), timestamp: String(now()), type: "image", image: { caption: "Our current logo", mime_type: "image/jpeg", id: "media1" } };
    const reaction = { from: "919845055566", id: wamid(), timestamp: String(now()), type: "reaction", reaction: { message_id: lead.id, emoji: "👍" } };
    assert.equal((await hook(payload({ messages: [photo, reaction] }))).status, 200);
    assert.equal((await msg(photo.id)).body, "[Photo] Our current logo");
    assert.equal(await msg(reaction.id), null, "reactions are not stored");

    const otherNumber = textMsg("919845055566", "to another business number");
    assert.equal((await hook(payload({ messages: [otherNumber], phoneId: "999" }))).status, 200);
    assert.equal(await msg(otherNumber.id), null, "messages for a different phone number id are ignored");
  });

  test("Gemini sorts messages from unknown numbers; the inbox shows the chat", async () => {
    let r;
    for (let i = 0; i < 10; i++) {
      r = await c.request("/api/admin/whatsapp/sort", { method: "POST" });
      assert.equal(r.status, 200, JSON.stringify(r.data));
      if (!r.data.more) break;
    }
    const d = await db();
    const sorted = await d.collection("messages").findOne({ channel: "whatsapp", peer: "+919845055566", body: /salon/ });
    assert.equal(sorted.ai.category, "lead");
    assert.equal(sorted.ai.isLead, true);
    const known = await d.collection("messages").findOne({ channel: "whatsapp", peer: "+919845033344" });
    assert.equal(known.ai.analyzedAt, null, "messages from known contacts are not sent to the AI");
    const last = (await fake("/_test/state")).lastGemini;
    assert.match(last.contents[0].parts[0].text, /<whatsapp>/);

    const list = await c.request("/admin/crm/whatsapp");
    assert.equal(list.status, 200);
    assert.match(list.data, /Kavya/);
    assert.match(list.data, /Likely lead/);
    const chat = await c.request("/admin/crm/whatsapp?c=919845055566");
    assert.match(chat.data, /online booking for my salon/);
    assert.match(chat.data, /Our current logo/);
    assert.match(chat.data, /Review and send/);
    assert.match((await c.request("/admin/crm/whatsapp?tab=contacts")).data, /Farhan Ali/);
  });
});

describe("WhatsApp replies (sent only after approval)", () => {
  test("a reply is refused without explicit approval, CSRF, text, or a chat to reply to", async () => {
    const body = { to: "+919845055566", text: "Hello Kavya!" };
    assert.equal((await c.request("/api/admin/whatsapp/reply", { method: "POST", body })).status, 422);
    assert.equal((await c.request("/api/admin/whatsapp/reply", { method: "POST", body: { ...body, approved: false } })).status, 422);
    assert.equal((await c.request("/api/admin/whatsapp/reply", { method: "POST", body: { ...body, text: "  ", approved: true } })).status, 422);
    assert.equal((await c.request("/api/admin/whatsapp/reply", { method: "POST", body: { ...body, approved: true }, csrf: false })).status, 403);
    const stranger = await c.request("/api/admin/whatsapp/reply", { method: "POST", body: { to: "+919845000777", text: "Hi", approved: true } });
    assert.equal(stranger.status, 422, "cannot message numbers that never wrote");
    assert.deepEqual((await fake("/_test/state")).waSent, [], "nothing reached WhatsApp");
  });

  test("AI suggestions only return a draft; nothing is sent", async () => {
    const r = await c.request("/api/admin/whatsapp/suggest", { method: "POST", body: { to: "+919845055566" } });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.match(r.data.text, /discovery call/);
    const last = (await fake("/_test/state")).lastGemini;
    assert.match(JSON.stringify(last.systemInstruction), /untrusted/);
    assert.deepEqual((await fake("/_test/state")).waSent, []);
  });

  test("an approved reply is sent through the Cloud API, stored and audited", async () => {
    const r = await c.request("/api/admin/whatsapp/reply", { method: "POST", body: { to: "+919845033344", text: "Yes, happy to add a payment page. Shall we talk tomorrow?", approved: true } });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    const sent = (await fake("/_test/state")).waSent;
    assert.deepEqual(sent.at(-1), { to: "919845033344", text: "Yes, happy to add a payment page. Shall we talk tomorrow?" });
    const out = await msg(r.data.wamid);
    assert.equal(out.direction, "out");
    assert.equal(out.delivery.status, "sent");
    assert.equal(String(out.contactId), farhanId);
    const d = await db();
    assert.ok(await d.collection("activities").findOne({ type: "whatsapp.sent", contactId: await oid(farhanId) }));
    assert.ok(await d.collection("auditLog").findOne({ action: "whatsapp.sent", target: "+919845033344" }));
  });

  test("delivery reports update the reply's status and never move it backwards", async () => {
    const r = await c.request("/api/admin/whatsapp/reply", { method: "POST", body: { to: "+919845033344", text: "Sharing the details shortly.", approved: true } });
    const id = r.data.wamid;
    const st = (status, extra = {}) => ({ id, status, timestamp: String(now()), recipient_id: "919845033344", ...extra });
    assert.equal((await hook(payload({ statuses: [st("delivered")] }))).status, 200);
    assert.equal((await msg(id)).delivery.status, "delivered");
    await hook(payload({ statuses: [st("read")] }));
    await hook(payload({ statuses: [st("delivered")] }));
    assert.equal((await msg(id)).delivery.status, "read");

    const r2 = await c.request("/api/admin/whatsapp/reply", { method: "POST", body: { to: "+919845033344", text: "One more thing.", approved: true } });
    await hook(payload({ statuses: [{ id: r2.data.wamid, status: "failed", timestamp: String(now()), errors: [{ code: 131026, title: "Message undeliverable", error_data: { details: "Receiver is incapable of receiving this message" } }] }] }));
    const failed = await msg(r2.data.wamid);
    assert.equal(failed.delivery.status, "failed");
    assert.match(failed.delivery.error, /incapable/);
    assert.match((await c.request("/admin/crm/whatsapp?tab=all&c=919845033344")).data, /Not delivered/);
  });

  test("outside WhatsApp's 24-hour window, replies are refused with an explanation", async () => {
    const old = { ...textMsg("919845077788", "Are you available next month?"), timestamp: String(now() - 25 * 3600) };
    assert.equal((await hook(payload({ messages: [old], contacts: [who("919845077788", "Old Chat")] }))).status, 200);
    const r = await c.request("/api/admin/whatsapp/reply", { method: "POST", body: { to: "+919845077788", text: "Hi!", approved: true } });
    assert.equal(r.status, 422);
    assert.match(r.data.error, /24 hours/);
    assert.match((await c.request("/admin/crm/whatsapp?tab=all&c=919845077788")).data, /More than 24 hours/);
  });

  test("errors from WhatsApp are explained", async () => {
    await fake("/_test/wa-fail", { code: 190 });
    const bad = await c.request("/api/admin/whatsapp/reply", { method: "POST", body: { to: "+919845033344", text: "Hi again", approved: true } });
    assert.equal(bad.status, 502);
    assert.match(bad.data.error, /access token/);
    await fake("/_test/wa-fail", { code: 131047 });
    const window = await c.request("/api/admin/whatsapp/reply", { method: "POST", body: { to: "+919845033344", text: "Hi again", approved: true } });
    assert.equal(window.status, 422);
    await fake("/_test/wa-fail", { code: 0 });
  });
});

describe("WhatsApp: add to the CRM, link, ignore", () => {
  test("adding a chat creates the contact and lead, links the whole chat, and later messages follow", async () => {
    const first = await (await db()).collection("messages").findOne({ channel: "whatsapp", peer: "+919845055566", body: /salon/ });
    const r = await c.request(`/api/admin/whatsapp/messages/${first._id}/convert`, {
      method: "POST",
      body: {
        contact: { name: "Kavya Reddy", whatsapp: "+91 98450 55566", phone: "+91 98450 55566", company: "Kavya's Salon" },
        lead: { service: "web-development", value: 60000, priority: "medium", status: "new", notes: "Salon website with booking." },
      },
    });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    const d = await db();
    const contact = await d.collection("contacts").findOne({ _id: await oid(r.data.contactId) });
    assert.equal(contact.source, "whatsapp");
    assert.equal(contact.whatsappNormalized, "+919845055566");
    const lead = await d.collection("leads").findOne({ _id: await oid(r.data.leadId) });
    assert.equal(lead.source, "whatsapp");
    assert.deepEqual({ ...lead.sourceRef }, { kind: "whatsapp", id: first.externalId });
    assert.equal(await d.collection("messages").countDocuments({ channel: "whatsapp", peer: "+919845055566", contactId: null }), 0, "the whole chat is linked");
    assert.ok(await d.collection("auditLog").findOne({ action: "whatsapp.imported" }));

    const later = await receive("919845055566", "Kavya", "Also, can you add Instagram photos?");
    assert.equal(String((await msg(later)).contactId), r.data.contactId);
    assert.equal((await msg(later)).review, "linked");
    const page = await c.request(`/admin/crm/contacts/${r.data.contactId}?tab=whatsapp`);
    assert.match(page.data, /Instagram photos/);
    assert.match(page.data, /Open the chat to reply/);
  });

  test("ignoring a chat mutes it, including new messages, until it is restored; linking works", async () => {
    const id = await receive("919845099900", "Promo Bot", "Get 1000 followers now!!!");
    const m = await msg(id);
    assert.equal((await c.request(`/api/admin/whatsapp/messages/${m._id}`, { method: "POST", body: { action: "ignore" } })).status, 200);
    assert.equal((await msg(id)).review, "ignored");
    const again = await receive("919845099900", "Promo Bot", "Last chance!!!");
    assert.equal((await msg(again)).review, "ignored", "stays muted");
    assert.match((await c.request("/admin/crm/whatsapp?tab=ignored")).data, /Promo Bot/);
    assert.ok(!(await c.request("/admin/crm/whatsapp")).data.includes("Promo Bot"));
    assert.equal((await c.request(`/api/admin/whatsapp/messages/${m._id}`, { method: "POST", body: { action: "restore" } })).status, 200);
    assert.equal((await msg(again)).review, "pending");

    const link = await c.request(`/api/admin/whatsapp/messages/${m._id}`, { method: "POST", body: { action: "link", contactId: farhanId } });
    assert.equal(link.status, 200);
    assert.equal(link.data.alsoLinked, 1);
    // The Gmail endpoints cannot touch WhatsApp messages and vice versa.
    assert.equal((await c.request(`/api/admin/gmail/messages/${m._id}`, { method: "POST", body: { action: "ignore" } })).status, 404);
  });
});
