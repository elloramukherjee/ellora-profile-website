import { after, describe, test } from "node:test";
import assert from "node:assert/strict";
import { BASE, Client, EMAIL, closeDb, db, signedIn } from "./helpers.mjs";

after(closeDb);

describe("public website still works", () => {
  for (const p of ["/", "/about", "/services", "/portfolio", "/contact", "/privacy", "/terms"]) {
    test(`GET ${p} → 200`, async () => {
      const r = await new Client().request(p);
      assert.equal(r.status, 200);
      assert.match(r.data, /<header/i, "public pages keep the site header");
    });
  }

  test("robots.txt keeps /admin out of search engines", async () => {
    const r = await new Client().request("/robots.txt");
    assert.match(r.data, /Disallow: \/admin\//);
  });
});

describe("unauthorised access is blocked", () => {
  test("admin page redirects to login", async () => {
    const r = await new Client().request("/admin/crm/settings");
    assert.equal(r.status, 307);
    assert.match(r.headers.get("location"), /\/admin\/login\?next=%2Fadmin%2Fcrm%2Fsettings/);
  });

  test("admin API returns 401", async () => {
    const r = await new Client().request("/api/admin/auth/session");
    assert.equal(r.status, 401);
  });

  test("a forged session cookie is rejected", async () => {
    const c = new Client();
    c.cookies.set("crm_session", "made-up-token.fake-signature");
    assert.equal((await c.request("/api/admin/auth/session")).status, 401);
    assert.equal((await c.request("/admin/crm")).status, 307);
  });

  test("admin pages are marked noindex and not cached", async () => {
    const r = await new Client().request("/admin/login");
    assert.equal(r.status, 200);
    assert.match(r.headers.get("x-robots-tag"), /noindex/);
    assert.match(r.headers.get("cache-control"), /no-store/);
  });
});

describe("admin login", () => {
  test("wrong password → 401 with a generic message", async () => {
    const r = await new Client().login(EMAIL, "not-the-password");
    assert.equal(r.status, 401);
    assert.equal(r.data.error, "Incorrect email or password.");
  });

  test("login from another site's origin is refused", async () => {
    const c = new Client();
    const r = await c.request("/api/admin/auth/login", {
      method: "POST",
      body: { email: EMAIL, password: "x" },
      csrf: false,
      origin: "https://evil.example",
    });
    assert.equal(r.status, 403);
  });

  test("correct login sets secure cookies and opens the CRM", async () => {
    const c = new Client();
    const res = await fetch(`${BASE}/api/admin/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: BASE },
      body: JSON.stringify({ email: EMAIL, password: process.env.CRM_TEST_PASSWORD }),
    });
    assert.equal(res.status, 200);
    const cookies = res.headers.getSetCookie();
    const session = cookies.find((x) => x.startsWith("crm_session="));
    assert.ok(session, "session cookie set");
    assert.match(session, /HttpOnly/i);
    assert.match(session, /SameSite=lax/i);
    assert.match(session, /Secure/i);
    assert.ok(cookies.find((x) => x.startsWith("crm_csrf=")), "csrf cookie set");

    for (const x of cookies) {
      const [pair] = x.split(";");
      c.cookies.set(pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1));
    }
    const s = await c.request("/api/admin/auth/session");
    assert.equal(s.status, 200);
    assert.equal(s.data.email, EMAIL);
    const page = await c.request("/admin/crm");
    assert.equal(page.status, 200);
    assert.match(page.data, /Setup checklist|Dashboard/);
    assert.doesNotMatch(page.data, /<footer/i, "admin area has no public footer");
  });

  test("the session is stored only as a hash", async () => {
    await signedIn();
    const sessions = await (await db()).collection("sessions").find().toArray();
    assert.ok(sessions.length > 0);
    for (const s of sessions) assert.match(s.tokenHash, /^[a-f0-9]{64}$/);
  });
});

describe("CSRF protection and logout", () => {
  test("logout without the CSRF token → 403", async () => {
    const c = await signedIn();
    const r = await c.request("/api/admin/auth/logout", { method: "POST", csrf: false });
    assert.equal(r.status, 403);
    assert.equal((await c.request("/api/admin/auth/session")).status, 200, "still signed in");
  });

  test("logout from another origin → 403", async () => {
    const c = await signedIn();
    const r = await c.request("/api/admin/auth/logout", { method: "POST", origin: "https://evil.example" });
    assert.equal(r.status, 403);
  });

  test("logout ends the session on the server, even if the old cookie is replayed", async () => {
    const c = await signedIn();
    const oldCookie = c.cookies.get("crm_session");
    const r = await c.request("/api/admin/auth/logout", { method: "POST" });
    assert.equal(r.status, 200);
    const replay = new Client();
    replay.cookies.set("crm_session", oldCookie);
    assert.equal((await replay.request("/api/admin/auth/session")).status, 401);
  });
});

describe("session expiry", () => {
  test("an expired session is refused", async () => {
    const c = await signedIn();
    const d = await db();
    const latest = await d.collection("sessions").find().sort({ createdAt: -1 }).limit(1).next();
    await d.collection("sessions").updateOne({ _id: latest._id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    assert.equal((await c.request("/api/admin/auth/session")).status, 401);
  });
});

describe("login rate limiting", () => {
  test("5 failed attempts lock that email for 15 minutes", async () => {
    const c = new Client();
    for (let i = 0; i < 5; i++) assert.equal((await c.login("intruder@example.test", "wrong")).status, 401);
    const blocked = await c.login("intruder@example.test", "wrong");
    assert.equal(blocked.status, 429);
    const events = await (await db()).collection("auditLog").countDocuments({ action: "login.blocked" });
    assert.ok(events >= 1, "blocked attempt is audited");
  });
});
