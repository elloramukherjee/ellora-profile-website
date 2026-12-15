import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { BASE, closeDb, db, oid, signedIn } from "./helpers.mjs";

const GOOGLE = process.env.CRM_TEST_GOOGLE;
const OWNER = "owner@example.test";
const READ_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
const CALLBACK = `${BASE}/api/admin/integrations/gmail/callback`;

const google = async (path, body) => {
  const r = await fetch(GOOGLE + path, { method: body ? "POST" : "GET", body: body ? JSON.stringify(body) : undefined });
  return r.json();
};

let c;
let anitaId;

/** Starts the connection, lets the fake Google "approve" it, and returns the callback path. */
async function connectFlow(client, extra = {}) {
  const r = await client.request("/api/admin/integrations/gmail/connect", { method: "POST" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const url = new URL(r.data.url);
  for (const [k, v] of Object.entries(extra)) url.searchParams.set(k, v);
  const g = await fetch(url, { redirect: "manual" });
  assert.equal(g.status, 302, "fake Google accepted the request");
  const cb = new URL(g.headers.get("location"));
  return { url, state: url.searchParams.get("state"), callback: cb.pathname + cb.search };
}

const outcome = (res) => new URL(res.headers.get("location")).searchParams.get("connect");

async function syncAll(client) {
  const t = { fetched: 0, stored: 0, linked: 0, classified: 0, steps: 0, last: null };
  for (let i = 0; i < 40; i++) {
    const r = await client.request("/api/admin/gmail/sync", { method: "POST" });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    const p = r.data.progress;
    for (const k of ["fetched", "stored", "linked", "classified"]) t[k] += p[k];
    t.steps++;
    t.last = p;
    if (!p.more) return t;
  }
  throw new Error("sync did not finish");
}

const message = async (externalId) => (await db()).collection("messages").findOne({ channel: "gmail", externalId });

before(async () => {
  c = await signedIn();
  await google("/_test/reset", {});
  const r = await c.request("/api/admin/contacts", { method: "POST", body: { contact: { name: "Anita Rao", email: "anita@raoexports.test", company: "Rao Exports" } } });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  anitaId = r.data.id;
});
after(closeDb);

describe("Gmail: connect (OAuth, read-only)", () => {
  test("before connecting, the page offers Connect Gmail with the redirect URI, and sync is refused", async () => {
    const page = await c.request("/admin/crm/gmail");
    assert.equal(page.status, 200);
    assert.match(page.data, /Connect your Gmail/);
    assert.ok(page.data.includes(CALLBACK), "shows the redirect URI to add in Google Cloud");
    assert.match(page.data, /gmail\.readonly/);
    const s = await c.request("/api/admin/gmail/sync", { method: "POST" });
    assert.equal(s.status, 409);
  });

  test("starting the connection needs a signed-in session and the CSRF token", async () => {
    assert.equal((await c.request("/api/admin/integrations/gmail/connect", { method: "POST", csrf: false })).status, 403);
    assert.equal((await c.request("/api/admin/integrations/gmail/connect", { method: "POST", origin: "https://evil.example" })).status, 403);
    const { Client } = await import("./helpers.mjs");
    assert.equal((await new Client().request("/api/admin/integrations/gmail/connect", { method: "POST" })).status, 401);
  });

  test("Google is asked only for gmail.readonly, with PKCE and a one-time state stored hashed", async () => {
    const r = await c.request("/api/admin/integrations/gmail/connect", { method: "POST" });
    const url = new URL(r.data.url);
    assert.equal(url.origin + url.pathname, `${GOOGLE}/o/oauth2/v2/auth`);
    const q = url.searchParams;
    assert.equal(q.get("scope"), READ_SCOPE);
    assert.equal(q.get("redirect_uri"), CALLBACK);
    assert.equal(q.get("code_challenge_method"), "S256");
    assert.equal(q.get("access_type"), "offline");
    assert.equal(q.get("response_type"), "code");
    const state = q.get("state");
    assert.ok(state.length >= 40);
    const d = await db();
    const saved = await d.collection("oauthStates").findOne({ _id: createHash("sha256").update(state).digest("base64url") });
    assert.ok(saved, "state stored as a hash");
    assert.equal(await d.collection("oauthStates").countDocuments({ _id: state }), 0, "raw state never stored");
    assert.match(saved.verifier, /^v1\./, "PKCE verifier stored encrypted");
    assert.ok(saved.expiresAt.getTime() - Date.now() <= 10 * 60_000 + 5000);
  });

  test("the callback rejects a state from another session, a reused state, a forged state, a refusal and a missing permission", async () => {
    const other = await signedIn();
    const flow = await connectFlow(c);
    assert.equal(outcome(await other.request(flow.callback)), "state", "another session cannot use it");
    assert.equal(outcome(await c.request(flow.callback)), "state", "and it was used up");

    const forged = flow.callback.replace(/state=[^&]+/, "state=forged-state-value");
    assert.equal(outcome(await c.request(forged)), "state");

    const denied = await connectFlow(c, { test_deny: "1" });
    assert.equal(outcome(await c.request(denied.callback)), "denied");

    const wrongScope = await connectFlow(c, { test_scope: "https://www.googleapis.com/auth/userinfo.email" });
    assert.equal(outcome(await c.request(wrongScope.callback)), "scope");

    assert.equal(await (await db()).collection("integrations").countDocuments({ _id: "gmail" }), 0, "nothing connected");
  });

  test("a successful connection stores only an encrypted refresh token and the account", async () => {
    const flow = await connectFlow(c);
    const res = await c.request(flow.callback);
    assert.equal(res.status, 303);
    assert.equal(outcome(res), "ok");
    assert.equal(new URL(res.headers.get("location")).pathname, "/admin/crm/gmail");
    const d = await db();
    const integ = await d.collection("integrations").findOne({ _id: "gmail" });
    assert.equal(integ.account, OWNER);
    assert.equal(integ.status, "connected");
    assert.match(integ.secret, /^v1\./);
    assert.ok(!integ.secret.includes("rt-"), "refresh token is not stored in plain text");
    assert.equal(integ.scope, READ_SCOPE);
    assert.ok(await d.collection("auditLog").findOne({ action: "gmail.connected", target: OWNER }));

    const status = await c.request("/api/admin/integrations/gmail");
    assert.equal(status.data.status.account, OWNER);
    assert.ok(!JSON.stringify(status.data).includes("v1."), "the token never reaches the browser");
  });
});

describe("Gmail: sync and AI sorting", () => {
  test("sync reads the inbox, links known contacts, keeps sent mail only for contacts, and Gemini sorts the rest", async () => {
    const t = await syncAll(c);
    assert.equal(t.stored, 6, JSON.stringify(t));
    const d = await db();

    const lead = await message("m-lead");
    assert.equal(lead.direction, "in");
    assert.equal(lead.fromAddress, "ravi@menonclinic.in");
    assert.equal(lead.fromName, "Ravi Menon");
    assert.equal(lead.review, "pending");
    assert.equal(lead.automated, false);
    assert.equal(lead.ai.category, "lead");
    assert.equal(lead.ai.isLead, true);
    assert.equal(lead.ai.extracted.phone, "+91 98450 11122");
    assert.equal(lead.ai.extracted.budget, "₹80,000");
    assert.equal(lead.ai.extracted.company, "Menon Clinic");
    assert.equal(lead.ai.extracted.service, "web-development");
    assert.equal(lead.ai.extracted.urgency, "high");

    const news = await message("m-news");
    assert.equal(news.automated, true);
    assert.equal(news.body, "", "newsletters keep only their preview");
    assert.equal(news.ai.analyzedAt, null, "automated mail is not sent to Gemini");

    const pitch = await message("m-pitch");
    assert.equal(pitch.ai.category, "vendor");
    assert.equal(pitch.ai.isLead, false);

    const known = await message("m-known");
    assert.equal(String(known.contactId), anitaId);
    assert.equal(known.review, "linked");
    const sent = await message("m-sent-known");
    assert.equal(sent.direction, "out");
    assert.equal(String(sent.contactId), anitaId);
    assert.equal(await message("m-sent-other"), null, "sent mail to people outside the CRM is not stored");
    assert.ok(await d.collection("activities").findOne({ type: "gmail.received", contactId: await oid(anitaId) }));
    assert.ok(await d.collection("activities").findOne({ type: "gmail.sent", contactId: await oid(anitaId) }));

    const html = await message("m-html");
    assert.equal(html.subject, "Café website");
    assert.equal(html.fromName, "Meera Iyer");
    assert.match(html.body, /Hello there,\s+We need a website for our café\./);
    assert.ok(!/<|alert|onerror/.test(html.body), "HTML, scripts and attributes are stripped");

    const state = await google("/_test/state");
    assert.equal(state.geminiCalls, 4, "only real, non-automated incoming mail is sent to Gemini");
    assert.match(JSON.stringify(state.lastGemini.systemInstruction), /untrusted data/);
    assert.deepEqual(state.lastGemini.generationConfig.thinkingConfig, { thinkingLevel: "minimal" }, "asks for minimal thinking");

    const integ = await d.collection("integrations").findOne({ _id: "gmail" });
    assert.equal(integ.initialSyncDone, true);
    assert.deepEqual(integ.queue, []);
  });

  test("syncing again stores nothing twice", async () => {
    const before = await (await db()).collection("messages").countDocuments({ channel: "gmail" });
    const t = await syncAll(c);
    assert.equal(t.stored, 0);
    assert.equal(await (await db()).collection("messages").countDocuments({ channel: "gmail" }), before);
  });

  test("new mail is picked up from Gmail's history, and after the history expires from a fresh listing", async () => {
    await google("/_test/add", { id: "m-new", threadId: "t-new", labelIds: ["INBOX"], snippet: "chatbot", internalDate: String(Date.now()), payload: { mimeType: "text/plain", headers: [{ name: "From", value: "Kiran <kiran@shop.test>" }, { name: "Subject", value: "Need a WhatsApp chatbot" }], body: { data: Buffer.from("We need a WhatsApp chatbot for orders.").toString("base64url") } } });
    let t = await syncAll(c);
    assert.equal(t.stored, 1);
    assert.equal((await message("m-new")).ai.isLead, true);

    await google("/_test/expire-history", {});
    await google("/_test/add", { id: "m-new2", threadId: "t-new2", labelIds: ["INBOX"], snippet: "hello", internalDate: String(Date.now()), payload: { mimeType: "text/plain", headers: [{ name: "From", value: "sam@agency.test" }, { name: "Subject", value: "Hello from Sam" }], body: { data: Buffer.from("Just saying hello.").toString("base64url") } } });
    t = await syncAll(c);
    assert.equal(t.stored, 1);
    assert.ok(await message("m-new2"));
  });

  test("when Gemini's rate limit is hit, sync stops sorting and says so; Sort again works later", async () => {
    await google("/_test/gemini", { mode: "429" });
    await google("/_test/add", { id: "m-new3", threadId: "t-new3", labelIds: ["INBOX"], snippet: "again", internalDate: String(Date.now()), payload: { mimeType: "text/plain", headers: [{ name: "From", value: "sam@agency.test" }, { name: "Subject", value: "Following up" }], body: { data: Buffer.from("Following up on my last note.").toString("base64url") } } });
    const t = await syncAll(c);
    assert.equal(t.stored, 1);
    assert.match(t.last.aiNote, /rate limit/i);
    assert.equal(t.last.more, false);
    const m = await message("m-new3");
    assert.equal(m.ai.analyzedAt, null);

    const busy = await c.request(`/api/admin/gmail/messages/${m._id}`, { method: "POST", body: { action: "classify" } });
    assert.equal(busy.status, 429);
    await google("/_test/gemini", { mode: "ok" });
    const ok = await c.request(`/api/admin/gmail/messages/${m._id}`, { method: "POST", body: { action: "classify" } });
    assert.equal(ok.status, 200, JSON.stringify(ok.data));
    assert.ok((await message("m-new3")).ai.analyzedAt);
  });

  test("when Gemini is overloaded (503), messages stay unsorted for the next sync instead of being marked failed", async () => {
    await google("/_test/gemini", { mode: "503" });
    await google("/_test/add", { id: "m-new4", threadId: "t-new4", labelIds: ["INBOX"], snippet: "busy", internalDate: String(Date.now()), payload: { mimeType: "text/plain", headers: [{ name: "From", value: "lee@studio.test" }, { name: "Subject", value: "One more" }], body: { data: Buffer.from("Do you also build chatbots?").toString("base64url") } } });
    const t = await syncAll(c);
    assert.equal(t.stored, 1);
    assert.match(t.last.aiNote, /busy/i);
    const m = await message("m-new4");
    assert.equal(m.ai.analyzedAt, null, "not marked as analysed");
    assert.ok(!m.ai.error, "no failure recorded");

    const clicked = await c.request(`/api/admin/gmail/messages/${m._id}`, { method: "POST", body: { action: "classify" } });
    assert.equal(clicked.status, 429);
    assert.match(clicked.data.error, /try again in a minute/);
    await google("/_test/gemini", { mode: "ok" });
    const later = await syncAll(c);
    assert.ok((await message("m-new4")).ai.analyzedAt, "sorted on the next sync");
    assert.equal(later.last.aiNote ?? "", "");
  });

  test("a model that rejects the thinking setting is asked again without it", async () => {
    await google("/_test/gemini", { mode: "nothinking" });
    const m = await message("m-new4");
    const r = await c.request(`/api/admin/gmail/messages/${m._id}`, { method: "POST", body: { action: "classify" } });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    const state = await google("/_test/state");
    assert.equal(state.lastGemini.generationConfig.thinkingConfig, undefined, "the retry has no thinking setting");
    assert.equal((await message("m-new4")).ai.error ?? "", "");
    await google("/_test/gemini", { mode: "ok" });
  });
});

describe("Gmail: review and add to the CRM", () => {
  test("the Gmail page lists emails by tab with AI suggestions", async () => {
    const page = await c.request("/admin/crm/gmail");
    assert.equal(page.status, 200);
    assert.match(page.data, /Website for our clinic/);
    assert.match(page.data, /Likely lead/);
    assert.match(page.data, /Menon Clinic/);
    assert.match(page.data, /owner@example\.test/);
    assert.ok(!page.data.includes("This week in automation"), "newsletters are in their own tab");
    assert.ok(!page.data.includes('onerror="alert(1)"'));
    assert.match((await c.request("/admin/crm/gmail?tab=automated")).data, /This week in automation/);
    assert.match((await c.request("/admin/crm/gmail?tab=contacts")).data, /Re: proposal/);
    const vendor = (await c.request("/admin/crm/gmail?category=vendor")).data;
    assert.match(vendor, /rank your website/);
    assert.ok(!vendor.includes("Website for our clinic"));
    const search = (await c.request("/admin/crm/gmail?q=chatbot")).data;
    assert.match(search, /Need a WhatsApp chatbot/);
  });

  test("adding an email creates the contact and lead you approved, once", async () => {
    const m = await message("m-lead");
    const bad = await c.request(`/api/admin/gmail/messages/${m._id}/convert`, { method: "POST", body: { contact: { name: "", email: "not-an-email" }, lead: null } });
    assert.equal(bad.status, 422);

    const r = await c.request(`/api/admin/gmail/messages/${m._id}/convert`, {
      method: "POST",
      body: {
        contact: { name: "Ravi Menon", email: "ravi@menonclinic.in", phone: "+91 98450 11122", company: "Menon Clinic" },
        lead: { service: "web-development", budget: "₹80,000", value: 80000, priority: "high", status: "new", notes: "Website with online booking." },
      },
    });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    assert.equal(r.data.createdContact, true);
    const d = await db();
    const contact = await d.collection("contacts").findOne({ _id: await oid(r.data.contactId) });
    assert.equal(contact.source, "gmail");
    assert.equal(contact.company, "Menon Clinic");
    const lead = await d.collection("leads").findOne({ _id: await oid(r.data.leadId) });
    assert.equal(lead.source, "gmail");
    assert.equal(lead.value, 80000);
    assert.deepEqual({ ...lead.sourceRef }, { kind: "gmail", id: "m-lead" });
    const after = await message("m-lead");
    assert.equal(after.review, "imported");
    assert.equal(String(after.leadId), r.data.leadId);
    assert.ok(await d.collection("activities").findOne({ type: "gmail.imported", contactId: contact._id }));
    assert.ok(await d.collection("auditLog").findOne({ action: "gmail.imported", target: r.data.contactId }));

    const again = await c.request(`/api/admin/gmail/messages/${m._id}/convert`, { method: "POST", body: { contact: { name: "Ravi Menon", email: "ravi@menonclinic.in" }, lead: null } });
    assert.equal(again.status, 409);
  });

  test("adding an email from someone already in the CRM fills in their details instead of duplicating them", async () => {
    const created = await c.request("/api/admin/contacts", { method: "POST", body: { contact: { name: "Meera Iyer", email: "meera@cafe.test" } } });
    assert.equal(created.status, 201);
    const m = await message("m-html");
    const r = await c.request(`/api/admin/gmail/messages/${m._id}/convert`, { method: "POST", body: { contact: { name: "Meera Iyer", email: "meera@cafe.test", company: "Meera's Café" }, lead: null } });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    assert.equal(r.data.createdContact, false);
    assert.equal(r.data.contactId, created.data.id);
    assert.equal(r.data.leadId, null);
    const d = await db();
    assert.equal(await d.collection("contacts").countDocuments({ email: "meera@cafe.test" }), 1);
    assert.equal((await d.collection("contacts").findOne({ email: "meera@cafe.test" })).company, "Meera's Café");
  });

  test("linking an email to a contact also links the sender's other emails; ignore and restore work", async () => {
    const first = await message("m-new2");
    const link = await c.request(`/api/admin/gmail/messages/${first._id}`, { method: "POST", body: { action: "link", contactId: anitaId } });
    assert.equal(link.status, 200, JSON.stringify(link.data));
    assert.equal(link.data.alsoLinked, 1);
    assert.equal(String((await message("m-new3")).contactId), anitaId);

    assert.equal((await c.request(`/api/admin/gmail/messages/${first._id}`, { method: "POST", body: { action: "link", contactId: "0123456789abcdef01234567" } })).status, 404);
    assert.equal((await c.request(`/api/admin/gmail/messages/${first._id}`, { method: "POST", body: { action: "delete" } })).status, 422);
    assert.equal((await c.request(`/api/admin/gmail/messages/0123456789abcdef01234567`, { method: "POST", body: { action: "ignore" } })).status, 404);
    assert.equal((await c.request(`/api/admin/gmail/messages/${first._id}`, { method: "POST", body: { action: "ignore" }, csrf: false })).status, 403);

    const pitch = await message("m-pitch");
    assert.equal((await c.request(`/api/admin/gmail/messages/${pitch._id}`, { method: "POST", body: { action: "ignore" } })).status, 200);
    assert.equal((await message("m-pitch")).review, "ignored");
    assert.match((await c.request("/admin/crm/gmail?tab=ignored")).data, /rank your website/);
    assert.equal((await c.request(`/api/admin/gmail/messages/${pitch._id}`, { method: "POST", body: { action: "restore" } })).status, 200);
    assert.equal((await message("m-pitch")).review, "pending");
  });

  test("the contact's Email tab shows emails both ways, read from MongoDB", async () => {
    const page = await c.request(`/admin/crm/contacts/${anitaId}?tab=email`);
    assert.equal(page.status, 200);
    for (const s of ["Re: proposal", "Proposal for Rao Exports", "Hello from Sam", "Following up"]) assert.ok(page.data.includes(s), s);
  });
});

describe("Gmail: lost access and disconnect", () => {
  test("if Google withdraws access, sync stops and the page asks to connect again; reconnecting fixes it", async () => {
    await google("/_test/revoke-all", {});
    const first = await c.request("/api/admin/gmail/sync", { method: "POST" });
    assert.equal(first.status, 409);
    const second = await c.request("/api/admin/gmail/sync", { method: "POST" });
    assert.equal(second.status, 409);
    assert.match(second.data.error, /connect Gmail again/i);
    const integ = await (await db()).collection("integrations").findOne({ _id: "gmail" });
    assert.equal(integ.status, "error");
    assert.match((await c.request("/admin/crm/gmail")).data, /Connect Gmail again/);

    const flow = await connectFlow(c);
    assert.equal(outcome(await c.request(flow.callback)), "ok");
    assert.equal((await (await db()).collection("integrations").findOne({ _id: "gmail" })).status, "connected");
    const t = await syncAll(c);
    assert.equal(t.stored, 0, "nothing is stored twice after reconnecting");
  });

  test("disconnecting revokes the token at Google and deletes unlinked emails but keeps contact history", async () => {
    const d = await db();
    const linkedBefore = await d.collection("messages").countDocuments({ channel: "gmail", contactId: { $ne: null } });
    assert.ok(linkedBefore >= 5);
    assert.equal((await c.request("/api/admin/integrations/gmail", { method: "DELETE", csrf: false })).status, 403);
    const r = await c.request("/api/admin/integrations/gmail", { method: "DELETE" });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.ok(r.data.removed >= 2);
    assert.equal(r.data.kept, linkedBefore);
    assert.equal(await d.collection("integrations").countDocuments({ _id: "gmail" }), 0);
    assert.equal(await d.collection("messages").countDocuments({ channel: "gmail", contactId: null }), 0);
    const state = await google("/_test/state");
    assert.ok(state.revoked.some((t) => t.startsWith("rt-")), "refresh token revoked at Google");
    assert.ok(await d.collection("auditLog").findOne({ action: "gmail.disconnected" }));
    assert.equal((await c.request("/api/admin/gmail/sync", { method: "POST" })).status, 409);
    assert.match((await c.request("/admin/crm/gmail")).data, /Connect your Gmail/);
    assert.match((await c.request(`/admin/crm/contacts/${anitaId}?tab=email`)).data, /Re: proposal/);
  });
});
