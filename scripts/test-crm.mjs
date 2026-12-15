#!/usr/bin/env node
/**
 * End-to-end tests for the CRM, run against a real production build.
 *
 *   npm run test:crm              build, start, test, clean up
 *   npm run test:crm -- --no-build   reuse the existing .next build
 *
 * Safety:
 *  - uses a separate database, "ellora_test", on the same cluster, and deletes it at the end
 *  - uses a throwaway admin login generated here (never your real password)
 *  - blanks the booking-email settings, and points Google (Gmail, Gemini) and Meta (WhatsApp) at a
 *    local stand-in server (tests/crm/fake-google.mjs), so no email or message is ever sent
 */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import dns from "node:dns";
import { randomBytes, scryptSync } from "node:crypto";
import { createRequire } from "node:module";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const require = createRequire(path.join(root, "package.json"));
const PORT = Number(process.env.CRM_TEST_PORT || 3457);
const GOOGLE_PORT = PORT + 1; // local stand-in for Google OAuth, Gmail and Gemini (tests/crm/fake-google.mjs)
const FAKE_GOOGLE = `http://127.0.0.1:${GOOGLE_PORT}`;
const BASE = `http://localhost:${PORT}`;

function envValue(key) {
  for (const f of [".env.local", ".env"]) {
    const p = path.join(root, f);
    if (!fs.existsSync(p)) continue;
    const m = fs.readFileSync(p, "utf8").match(new RegExp(`^${key}=(.*)$`, "m"));
    if (m && m[1].trim()) return m[1].trim();
  }
  return process.env[key] || "";
}

const prodUri = envValue("MONGODB_URI");
if (!prodUri) {
  console.error("MONGODB_URI is not set in .env; the CRM tests need a MongoDB cluster.");
  process.exit(1);
}
const url = new URL(prodUri);
url.pathname = "/ellora_test";
const TEST_URI = url.toString();

const dnsServers = process.env.MONGODB_DNS_SERVERS || envValue("MONGODB_DNS_SERVERS");
if (dnsServers) dns.setServers(dnsServers.split(","));

// Throwaway test login.
const TEST_EMAIL = "crm-test@example.test";
const TEST_PASSWORD = randomBytes(18).toString("base64url");
const salt = randomBytes(16);
const hash = ["scrypt", 32768, 8, 1, salt.toString("base64url"),
  scryptSync(TEST_PASSWORD, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 }).toString("base64url")].join(":");

const serverEnv = {
  ...process.env,
  NODE_ENV: "production",
  PORT: String(PORT),
  MONGODB_URI: TEST_URI,
  MONGODB_DNS_SERVERS: dnsServers,
  CRM_ADMIN_EMAIL: TEST_EMAIL,
  CRM_ADMIN_PASSWORD_HASH: hash,
  CRM_SESSION_SECRET: randomBytes(48).toString("base64url"),
  CRM_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
  NEXT_PUBLIC_SITE_URL: BASE,
  // Never send anything during tests.
  GMAIL_CLIENT_ID: "", GMAIL_CLIENT_SECRET: "", GMAIL_REFRESH_TOKEN: "", GMAIL_USER_EMAIL: "", ADMIN_EMAIL: "",
  GOOGLE_CLIENT_ID: "test-client-id.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "test-secret",
  // Google OAuth, Gmail and Gemini calls go to the local fake, never to Google.
  CRM_TEST_API_BASE: FAKE_GOOGLE,
  GEMINI_API_KEY: "test-gemini-key",
  GEMINI_MODEL: "",
  // WhatsApp sends go to the local fake Graph API (CRM_TEST_API_BASE), never to Meta.
  WHATSAPP_ACCESS_TOKEN: "test-wa-token", WHATSAPP_PHONE_NUMBER_ID: "1234567890", WHATSAPP_API_VERSION: "",
  WHATSAPP_APP_SECRET: "test-app-secret-for-signature-checks",
  WHATSAPP_VERIFY_TOKEN: "test-verify-token",
};

const npx = process.platform === "win32" ? "npx.cmd" : "npx";

if (!process.argv.includes("--no-build")) {
  console.log("Building…");
  const b = spawnSync(npx, ["next", "build"], { cwd: root, env: { ...serverEnv, NODE_ENV: "production" }, stdio: "inherit", shell: process.platform === "win32" });
  if (b.status !== 0) process.exit(b.status ?? 1);
}

const { startFakeGoogle } = await import(new URL("../tests/crm/fake-google.mjs", import.meta.url));
const fakeGoogle = await startFakeGoogle(GOOGLE_PORT);

console.log(`Starting test server on ${BASE} (database: ellora_test)…`);
const server = spawn(npx, ["next", "start", "-p", String(PORT)], {
  cwd: root,
  env: serverEnv,
  stdio: ["ignore", "pipe", "pipe"],
  shell: process.platform === "win32",
});
let serverLog = "";
server.stdout.on("data", (d) => (serverLog += d));
server.stderr.on("data", (d) => (serverLog += d));

async function waitForServer() {
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(`${BASE}/robots.txt`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("The test server did not start in time.");
}

function stopServer() {
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
  else server.kill("SIGTERM");
}

let status = 1;
try {
  await waitForServer();
  const testDir = path.join(root, "tests", "crm");
  const files = fs.readdirSync(testDir).filter((f) => f.endsWith(".test.mjs")).sort().map((f) => path.join(testDir, f));
  // Async, so the fake Google server in this process keeps answering while the tests run.
  const t = await new Promise((resolve) => {
    const child = spawn(process.execPath, ["--test", "--test-concurrency=1", ...files], {
    cwd: root,
    stdio: "inherit",
    env: {
      ...process.env,
      CRM_TEST_BASE: BASE,
      CRM_TEST_EMAIL: TEST_EMAIL,
      CRM_TEST_PASSWORD: TEST_PASSWORD,
      CRM_TEST_MONGODB_URI: TEST_URI,
      CRM_TEST_WA_SECRET: serverEnv.WHATSAPP_APP_SECRET,
      CRM_TEST_WA_VERIFY: serverEnv.WHATSAPP_VERIFY_TOKEN,
      CRM_TEST_GOOGLE: FAKE_GOOGLE,
      MONGODB_DNS_SERVERS: dnsServers,
    },
    });
    child.on("exit", (code) => resolve({ status: code }));
  });
  status = t.status ?? 1;
} catch (err) {
  console.error(err.message);
} finally {
  stopServer();
  await fakeGoogle.close();
  if (status !== 0) {
    const errors = serverLog.split("\n").filter((l) => /error|\[crm\]/i.test(l)).slice(-20);
    if (errors.length) console.error("\nServer log (errors):\n" + errors.join("\n"));
  }
  try {
    const mongoose = require("mongoose");
    await mongoose.connect(TEST_URI, { serverSelectionTimeoutMS: 10000 });
    if (mongoose.connection.db.databaseName !== "ellora_test") throw new Error("refusing to drop a non-test database");
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
    console.log("Test database ellora_test removed.");
  } catch (err) {
    console.error("Could not remove the test database:", err.message);
  }
}
process.exit(status);
