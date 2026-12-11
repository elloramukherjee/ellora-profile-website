/**
 * One-time helper: obtain a Gmail API refresh token via OAuth 2.0 (loopback flow).
 *
 * Usage:
 *   1. Put GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET in .env (or .env.local)
 *   2. npm run gmail:token
 *   3. Open the printed URL, sign in with the Gmail account that will SEND emails, allow access
 *   4. The refresh token is saved into that env file automatically (never printed)
 *
 * Requests only the narrow `gmail.send` scope.
 */
import http from "node:http";
import fs from "node:fs";
import { auth } from "@googleapis/gmail";

const PORT = 53682;
const REDIRECT_URI = `http://localhost:${PORT}/oauth2callback`;
const SCOPES = ["https://www.googleapis.com/auth/gmail.send"];

for (const file of [".env.local", ".env"]) {
  if (!fs.existsSync(file)) continue;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const { GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET } = process.env;
if (!GMAIL_CLIENT_ID || !GMAIL_CLIENT_SECRET) {
  console.error("Set GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET in .env (or .env.local) first.");
  process.exit(1);
}

const oauth2 = new auth.OAuth2(GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, REDIRECT_URI);
const url = oauth2.generateAuthUrl({ access_type: "offline", prompt: "consent", scope: SCOPES });

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  if (reqUrl.pathname !== "/oauth2callback") {
    res.writeHead(404).end();
    return;
  }
  const code = reqUrl.searchParams.get("code");
  const error = reqUrl.searchParams.get("error");
  if (error || !code) {
    res.end(`Authorisation failed: ${error ?? "no code"}. You can close this tab.`);
    console.error("Authorisation failed:", error);
    server.close();
    return;
  }
  try {
    const { tokens } = await oauth2.getToken(code);
    res.end("Success! Return to your terminal. You can close this tab.");
    if (!tokens.refresh_token) {
      console.error("\nNo refresh token returned. Remove the app at https://myaccount.google.com/permissions and run again.");
    } else {
      // Write the token straight into the env file so it is never printed to the terminal.
      const target = [".env.local", ".env"].find((f) => fs.existsSync(f)) ?? ".env";
      const text = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : "";
      const line = `GMAIL_REFRESH_TOKEN=${tokens.refresh_token}`;
      const updated = /^GMAIL_REFRESH_TOKEN=.*$/m.test(text)
        ? text.replace(/^GMAIL_REFRESH_TOKEN=.*$/m, line)
        : `${text.replace(/\s*$/, "")}\n${line}\n`;
      fs.writeFileSync(target, updated);
      console.log(`\nSaved GMAIL_REFRESH_TOKEN to ${target}. Keep that file secret.\n`);
    }
  } catch (e) {
    res.end("Token exchange failed. See terminal.");
    console.error("Token exchange failed:", e instanceof Error ? e.message : e);
  } finally {
    server.close();
  }
});

server.listen(PORT, () => {
  console.log("\nOpen this URL in your browser and sign in with the sending Gmail account:\n");
  console.log(url + "\n");
});
