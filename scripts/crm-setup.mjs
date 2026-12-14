#!/usr/bin/env node
/**
 * Sets up the CRM admin login in your local env file (.env.local if it exists, otherwise .env).
 *
 *   npm run crm:setup
 *
 * It asks for your admin email and a password (typed without echo), then writes:
 *   CRM_ADMIN_EMAIL           your email
 *   CRM_ADMIN_PASSWORD_HASH   a scrypt hash of the password (the password itself is never stored)
 *   CRM_SESSION_SECRET        random, only created if missing
 *   CRM_ENCRYPTION_KEY        random, only created if missing (changing it later disconnects Gmail/WhatsApp)
 *
 * Nothing is printed except the names of the variables that were written.
 * Copy the same values to Railway's service variables to use them in production.
 * Run it again any time to change the password.
 */
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { randomBytes, scrypt } from "node:crypto";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const envFile = fs.existsSync(path.join(root, ".env.local")) ? path.join(root, ".env.local") : path.join(root, ".env");

if (!process.stdin.isTTY) {
  console.error("Please run this in your own terminal (it needs to read your password without showing it).");
  process.exit(1);
}

function ask(question, { hidden = false } = {}) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    let muted = false;
    rl._writeToOutput = (s) => {
      if (!muted) rl.output.write(s);
    };
    rl.question(question, (answer) => {
      if (hidden) rl.output.write("\n");
      rl.close();
      resolve(answer);
    });
    muted = hidden;
  });
}

function hashPassword(password) {
  const N = 32768, r = 8, p = 1;
  const salt = randomBytes(16);
  return new Promise((resolve, reject) =>
    scrypt(password, salt, 64, { N, r, p, maxmem: 128 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(["scrypt", N, r, p, salt.toString("base64url"), key.toString("base64url")].join(":")),
    ),
  );
}

function readEnv() {
  return fs.existsSync(envFile) ? fs.readFileSync(envFile, "utf8") : "";
}

function getVar(text, key) {
  const m = text.match(new RegExp(`^${key}=(.*)$`, "m"));
  return m ? m[1].trim() : "";
}

function setVar(text, key, value) {
  const line = `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, "m");
  if (re.test(text)) return text.replace(re, () => line);
  return `${text.replace(/\s*$/, "")}\n${line}\n`;
}

const existing = readEnv();
const defaultEmail = getVar(existing, "CRM_ADMIN_EMAIL") || getVar(existing, "GMAIL_USER_EMAIL");

console.log(`\nEllora CRM: admin login setup (writes to ${path.basename(envFile)})\n`);
let email = (await ask(`Admin email${defaultEmail ? ` [${defaultEmail}]` : ""}: `)).trim().toLowerCase() || defaultEmail;
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("That doesn't look like an email address. Nothing was changed.");
  process.exit(1);
}

const password = await ask("New password (at least 12 characters, not shown): ", { hidden: true });
if (password.length < 12) {
  console.error("The password must be at least 12 characters. Nothing was changed.");
  process.exit(1);
}
if (password.length > 200) {
  console.error("The password must be at most 200 characters. Nothing was changed.");
  process.exit(1);
}
const again = await ask("Type it again: ", { hidden: true });
if (again !== password) {
  console.error("The passwords don't match. Nothing was changed.");
  process.exit(1);
}

let text = readEnv();
const written = [];
text = setVar(text, "CRM_ADMIN_EMAIL", email);
written.push("CRM_ADMIN_EMAIL");
text = setVar(text, "CRM_ADMIN_PASSWORD_HASH", await hashPassword(password));
written.push("CRM_ADMIN_PASSWORD_HASH");
if (getVar(text, "CRM_SESSION_SECRET").length < 32) {
  text = setVar(text, "CRM_SESSION_SECRET", randomBytes(48).toString("base64url"));
  written.push("CRM_SESSION_SECRET");
}
if (Buffer.from(getVar(text, "CRM_ENCRYPTION_KEY"), "base64").length !== 32) {
  text = setVar(text, "CRM_ENCRYPTION_KEY", randomBytes(32).toString("base64"));
  written.push("CRM_ENCRYPTION_KEY");
}
fs.writeFileSync(envFile, text);

console.log(`\nDone. Updated ${path.basename(envFile)}: ${written.join(", ")}`);
console.log("Restart the dev server to use the new login. Values were not printed, on purpose.\n");
