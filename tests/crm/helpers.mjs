/** Shared helpers for the CRM end-to-end tests (run through scripts/test-crm.mjs). */
import dns from "node:dns";
import { createRequire } from "node:module";
import path from "node:path";

export const BASE = process.env.CRM_TEST_BASE;
export const EMAIL = process.env.CRM_TEST_EMAIL;
export const PASSWORD = process.env.CRM_TEST_PASSWORD;
if (!BASE || !EMAIL || !PASSWORD) throw new Error("Run these tests with: npm run test:crm");

if (process.env.MONGODB_DNS_SERVERS) dns.setServers(process.env.MONGODB_DNS_SERVERS.split(","));

/** A tiny cookie-keeping client, like a browser tab. */
export class Client {
  cookies = new Map();

  cookieHeader() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }

  get csrf() {
    return decodeURIComponent(this.cookies.get("crm_csrf") ?? "");
  }

  async request(pathname, { method = "GET", body, headers = {}, csrf = true, origin = BASE, raw } = {}) {
    const h = { cookie: this.cookieHeader(), ...headers };
    if (method !== "GET" && origin) h.origin = origin;
    if (method !== "GET" && csrf) h["x-csrf-token"] = this.csrf;
    if (body !== undefined && !raw) h["content-type"] = "application/json";
    const res = await fetch(BASE + pathname, {
      method,
      headers: h,
      body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
      redirect: "manual",
    });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(";");
      const i = pair.indexOf("=");
      const name = pair.slice(0, i), value = pair.slice(i + 1);
      if (value === "" || /expires=Thu, 01 Jan 1970/i.test(c)) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    const type = res.headers.get("content-type") ?? "";
    const data = type.includes("application/json") ? await res.json() : await res.text();
    return { status: res.status, data, headers: res.headers };
  }

  async login(email = EMAIL, password = PASSWORD) {
    return this.request("/api/admin/auth/login", { method: "POST", body: { email, password }, csrf: false });
  }
}

export async function signedIn() {
  const c = new Client();
  const r = await c.login();
  if (r.status !== 200) throw new Error(`Test login failed: ${r.status} ${JSON.stringify(r.data)}`);
  return c;
}

/** Direct access to the test database, for checks and setup. */
let mongoose;
export async function db() {
  if (!mongoose) {
    const require = createRequire(path.join(process.cwd(), "package.json"));
    mongoose = require("mongoose");
    await mongoose.connect(process.env.CRM_TEST_MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
    if (mongoose.connection.db.databaseName !== "ellora_test") throw new Error("Not the test database");
  }
  return mongoose.connection.db;
}

/** An ObjectId from a string, using the app's own mongoose copy. */
export async function oid(id) {
  await db();
  return new mongoose.Types.ObjectId(String(id));
}

export async function closeDb() {
  if (mongoose) await mongoose.disconnect();
  mongoose = undefined;
}
