/**
 * A local stand-in for Google's OAuth, Gmail and Gemini APIs, used only by the CRM tests
 * (the app is pointed at it with CRM_TEST_API_BASE). It checks what the real services check
 * that matters here: client id/secret, PKCE, redirect URI, scopes, bearer tokens, API key.
 */
import http from "node:http";
import { createHash, randomBytes } from "node:crypto";

export const FAKE = {
  clientId: "test-client-id.apps.googleusercontent.com",
  clientSecret: "test-secret",
  geminiKey: "test-gemini-key",
  owner: "owner@example.test",
  readScope: "https://www.googleapis.com/auth/gmail.readonly",
  waToken: "test-wa-token",
  waPhoneId: "1234567890",
};

const b64 = (s) => Buffer.from(s, "utf8").toString("base64url");
const sha = (s) => createHash("sha256").update(s).digest("base64url");

function textMessage({ id, from, to = FAKE.owner, subject, body, labels = ["INBOX"], headers = [], date }) {
  return {
    id,
    threadId: `t-${id}`,
    labelIds: labels,
    snippet: body.slice(0, 80),
    internalDate: String(date ?? Date.now() - 3600_000),
    payload: {
      mimeType: "text/plain",
      headers: [{ name: "From", value: from }, { name: "To", value: to }, { name: "Subject", value: subject }, ...headers],
      body: { data: b64(body), size: body.length },
    },
  };
}

export function initialMailbox() {
  const day = 86_400_000;
  return [
    textMessage({
      id: "m-lead",
      from: '"Ravi Menon" <Ravi@MenonClinic.in>',
      subject: "Website for our clinic",
      body: "Hi Ellora,\n\nWe need a website with online appointment booking for Menon Clinic in Pune. Our budget is around ₹80,000 and we'd like to launch next month.\nPlease call me on +91 98450 11122.\n\nThanks,\nRavi Menon\nMenon Clinic\n\nOn Mon, 1 Dec 2026 someone wrote:\n> an older quoted message",
      labels: ["INBOX", "CATEGORY_PERSONAL"],
      date: Date.now() - 2 * day,
    }),
    textMessage({
      id: "m-news",
      from: "Tools Weekly <newsletter@tools.example>",
      subject: "This week in automation",
      body: "Ten new integrations this week...",
      labels: ["INBOX", "CATEGORY_PROMOTIONS"],
      headers: [{ name: "List-Unsubscribe", value: "<mailto:unsub@tools.example>" }],
    }),
    textMessage({
      id: "m-pitch",
      from: "Growth Team <seo@growth.example>",
      subject: "We can rank your website #1 on Google",
      body: "Dear website owner, we can rank your website #1. Reply for our SEO packages.",
    }),
    textMessage({ id: "m-known", from: "Anita Rao <anita@raoexports.test>", subject: "Re: proposal", body: "Thanks Ellora, the proposal looks good. Can we talk on Friday?" }),
    textMessage({ id: "m-sent-known", from: `Ellora <${FAKE.owner}>`, to: "Anita Rao <anita@raoexports.test>", subject: "Proposal for Rao Exports", body: "Hi Anita, attached is the proposal.", labels: ["SENT"] }),
    textMessage({ id: "m-sent-other", from: `Ellora <${FAKE.owner}>`, to: "friend@elsewhere.test", subject: "Dinner?", body: "Are you free on Saturday?", labels: ["SENT"] }),
    {
      id: "m-html",
      threadId: "t-m-html",
      labelIds: ["INBOX"],
      snippet: "Hello there",
      internalDate: String(Date.now() - 5 * 3600_000),
      payload: {
        mimeType: "multipart/alternative",
        headers: [
          { name: "From", value: "=?UTF-8?B?TWVlcmEgSXllcg==?= <meera@cafe.test>" },
          { name: "To", value: FAKE.owner },
          { name: "Subject", value: "=?UTF-8?B?Q2Fmw6kgd2Vic2l0ZQ==?=" },
        ],
        parts: [
          {
            mimeType: "text/html",
            headers: [{ name: "Content-Type", value: 'text/html; charset="UTF-8"' }],
            body: { data: b64('<p>Hello&nbsp;there,</p><p>We need a <b>website</b> for our café.</p><script>alert("x")</script><img src=x onerror="alert(1)">') },
          },
          { mimeType: "application/pdf", filename: "menu.pdf", body: { attachmentId: "att-1", size: 1000 } },
        ],
      },
    },
  ];
}

export function startFakeGoogle(port) {
  const state = {
    mailbox: new Map(),
    order: [],
    historyId: 1000,
    minHistory: 0,
    codes: new Map(),
    access: new Set(),
    refresh: new Set(),
    revoked: [],
    gemini: { mode: "ok", calls: 0, lastBody: null },
    gmailCalls: 0,
    wa: { sent: [], failWith: 0, n: 0 },
  };
  const add = (m) => {
    state.historyId += 1;
    state.mailbox.set(m.id, { ...m, historyId: String(state.historyId) });
    state.order.push(m.id);
  };
  const reset = () => {
    state.mailbox.clear();
    state.order = [];
    state.historyId = 1000;
    state.minHistory = 0;
    for (const m of initialMailbox()) add(m);
  };
  reset();

  const send = (res, status, data, headers = {}) => {
    res.writeHead(status, { "content-type": "application/json", ...headers });
    res.end(JSON.stringify(data));
  };
  const readBody = (req) =>
    new Promise((resolve) => {
      let s = "";
      req.on("data", (c) => (s += c));
      req.on("end", () => resolve(s));
    });
  const authed = (req) => state.access.has((req.headers.authorization ?? "").replace(/^Bearer /, ""));

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${port}`);
    const p = url.pathname;
    try {
      /* Test controls */
      if (p === "/_test/reset") {
        reset();
        return send(res, 200, { ok: true });
      }
      if (p === "/_test/add" && req.method === "POST") {
        add(JSON.parse(await readBody(req)));
        return send(res, 200, { ok: true });
      }
      if (p === "/_test/gemini" && req.method === "POST") {
        state.gemini.mode = JSON.parse(await readBody(req)).mode;
        return send(res, 200, { ok: true });
      }
      if (p === "/_test/expire-history") {
        state.minHistory = state.historyId + 1;
        return send(res, 200, { ok: true });
      }
      if (p === "/_test/wa-fail" && req.method === "POST") {
        state.wa.failWith = JSON.parse(await readBody(req)).code;
        return send(res, 200, { ok: true });
      }
      if (p === "/_test/revoke-all") {
        state.refresh.clear();
        state.access.clear();
        return send(res, 200, { ok: true });
      }
      if (p === "/_test/state") {
        return send(res, 200, { waSent: state.wa.sent, revoked: state.revoked, geminiCalls: state.gemini.calls, lastGemini: state.gemini.lastBody, gmailCalls: state.gmailCalls });
      }

      /* OAuth */
      if (p === "/o/oauth2/v2/auth") {
        const q = url.searchParams;
        const problems = [];
        if (q.get("client_id") !== FAKE.clientId) problems.push("client_id");
        if (q.get("response_type") !== "code") problems.push("response_type");
        if (q.get("code_challenge_method") !== "S256" || !q.get("code_challenge")) problems.push("pkce");
        if (q.get("access_type") !== "offline") problems.push("access_type");
        if (!q.get("state")) problems.push("state");
        if (problems.length) return send(res, 400, { error: "invalid_request", problems });
        const redirect = new URL(q.get("redirect_uri"));
        redirect.searchParams.set("state", q.get("state"));
        if (q.get("test_deny")) {
          redirect.searchParams.set("error", "access_denied");
        } else {
          const code = `code-${randomBytes(8).toString("hex")}`;
          state.codes.set(code, { challenge: q.get("code_challenge"), redirectUri: q.get("redirect_uri"), scope: q.get("test_scope") ?? q.get("scope") });
          redirect.searchParams.set("code", code);
        }
        res.writeHead(302, { location: redirect.toString() });
        return res.end();
      }
      if (p === "/token" && req.method === "POST") {
        const f = new URLSearchParams(await readBody(req));
        if (f.get("client_id") !== FAKE.clientId || f.get("client_secret") !== FAKE.clientSecret) return send(res, 401, { error: "invalid_client" });
        if (f.get("grant_type") === "authorization_code") {
          const c = state.codes.get(f.get("code"));
          state.codes.delete(f.get("code"));
          if (!c || c.redirectUri !== f.get("redirect_uri") || sha(f.get("code_verifier") ?? "") !== c.challenge) return send(res, 400, { error: "invalid_grant" });
          const at = `at-${randomBytes(8).toString("hex")}`;
          const rt = `rt-${randomBytes(12).toString("hex")}`;
          state.access.add(at);
          state.refresh.add(rt);
          return send(res, 200, { access_token: at, refresh_token: rt, scope: c.scope, expires_in: 3599, token_type: "Bearer" });
        }
        if (f.get("grant_type") === "refresh_token") {
          if (!state.refresh.has(f.get("refresh_token"))) return send(res, 400, { error: "invalid_grant", error_description: "Token has been expired or revoked." });
          const at = `at-${randomBytes(8).toString("hex")}`;
          state.access.add(at);
          return send(res, 200, { access_token: at, expires_in: 3599, token_type: "Bearer" });
        }
        return send(res, 400, { error: "unsupported_grant_type" });
      }
      if (p === "/revoke" && req.method === "POST") {
        const t = new URLSearchParams(await readBody(req)).get("token");
        state.revoked.push(t);
        state.refresh.delete(t);
        return send(res, 200, {});
      }

      /* Gmail */
      if (p.startsWith("/gmail/v1/users/me/")) {
        state.gmailCalls++;
        if (!authed(req)) return send(res, 401, { error: { code: 401, message: "Invalid Credentials", status: "UNAUTHENTICATED" } });
        const rest = p.slice("/gmail/v1/users/me".length);
        if (rest === "/profile") return send(res, 200, { emailAddress: FAKE.owner, historyId: String(state.historyId) });
        if (rest === "/messages") {
          const ids = state.order.filter((id) => {
            const l = state.mailbox.get(id).labelIds;
            return (l.includes("INBOX") || l.includes("SENT")) && !l.includes("SPAM") && !l.includes("TRASH");
          });
          const start = Number(url.searchParams.get("pageToken") || 0);
          const size = Math.min(Number(url.searchParams.get("maxResults") || 100), 4);
          const page = ids.slice(start, start + size);
          return send(res, 200, { messages: page.map((id) => ({ id, threadId: `t-${id}` })), ...(start + size < ids.length ? { nextPageToken: String(start + size) } : {}) });
        }
        if (rest.startsWith("/messages/")) {
          const m = state.mailbox.get(decodeURIComponent(rest.slice("/messages/".length)));
          return m ? send(res, 200, m) : send(res, 404, { error: { code: 404, message: "Not Found" } });
        }
        if (rest === "/history") {
          const from = Number(url.searchParams.get("startHistoryId"));
          if (from < state.minHistory) return send(res, 404, { error: { code: 404, message: "Requested entity was not found." } });
          const added = state.order.map((id) => state.mailbox.get(id)).filter((m) => Number(m.historyId) > from);
          return send(res, 200, {
            history: added.map((m) => ({ id: m.historyId, messagesAdded: [{ message: { id: m.id, threadId: m.threadId, labelIds: m.labelIds } }] })),
            historyId: String(state.historyId),
          });
        }
        return send(res, 404, { error: { code: 404, message: "Not Found" } });
      }

      /* WhatsApp Cloud API (Meta Graph) */
      const wa = p.match(/^\/graph\/v[\d.]+\/([^/]+)\/messages$/);
      if (wa && req.method === "POST") {
        if (req.headers.authorization !== `Bearer ${FAKE.waToken}`) return send(res, 401, { error: { message: "Invalid OAuth access token.", type: "OAuthException", code: 190 } });
        if (wa[1] !== FAKE.waPhoneId) return send(res, 400, { error: { message: "Unsupported post request.", type: "GraphMethodException", code: 100 } });
        const body = JSON.parse(await readBody(req));
        if (body.messaging_product !== "whatsapp" || body.type !== "text" || !/^\d{7,15}$/.test(body.to ?? "") || !body.text?.body) return send(res, 400, { error: { message: "Invalid parameter", code: 100 } });
        if (state.wa.failWith) return send(res, 400, { error: { message: "Failure", code: state.wa.failWith } });
        state.wa.n += 1;
        state.wa.sent.push({ to: body.to, text: body.text.body });
        return send(res, 200, { messaging_product: "whatsapp", contacts: [{ input: body.to, wa_id: body.to }], messages: [{ id: `wamid.OUT${state.wa.n}` }] });
      }

      /* Gemini */
      if (p.startsWith("/gemini/v1beta/models/") && p.endsWith(":generateContent")) {
        state.gemini.calls++;
        if (req.headers["x-goog-api-key"] !== FAKE.geminiKey) return send(res, 400, { error: { code: 400, message: "API key not valid. Please pass a valid API key.", status: "INVALID_ARGUMENT" } });
        if (state.gemini.mode === "429") return send(res, 429, { error: { code: 429, message: "Resource has been exhausted", status: "RESOURCE_EXHAUSTED" } });
        if (state.gemini.mode === "503") return send(res, 503, { error: { code: 503, message: "This model is currently experiencing high demand.", status: "UNAVAILABLE" } });
        const body = JSON.parse(await readBody(req));
        // Like older Gemini models, "nothinking" mode rejects thinkingConfig; the app must retry without it.
        if (state.gemini.mode === "nothinking" && body.generationConfig?.thinkingConfig) return send(res, 400, { error: { code: 400, message: "Request contains an invalid argument.", status: "INVALID_ARGUMENT" } });
        state.gemini.lastBody = body;
        if (!body.generationConfig?.responseSchema) {
          // Reply drafting: plain text.
          const convo = body.contents?.[0]?.parts?.[0]?.text ?? "";
          if (!/<conversation>/.test(convo)) return send(res, 400, { error: { code: 400, message: "unexpected request" } });
          return send(res, 200, { candidates: [{ content: { parts: [{ text: "Thanks for getting in touch! I'd be happy to help. Could we set up a free discovery call this week?" }] }, finishReason: "STOP" }] });
        }
        if (body.generationConfig.responseMimeType !== "application/json") return send(res, 400, { error: { code: 400, message: "schema missing" } });
        const text = body.contents?.[0]?.parts?.[0]?.text ?? "";
        const from = text.match(/^From: (?:(.*) <)?([^>\s]+)>?$/m);
        let out;
        if (/rank your website/i.test(text)) out = { category: "vendor", isLead: false, confidence: 0.92, summary: "An SEO agency offering to rank the website." };
        else if (/website|booking|automation|chatbot/i.test(text))
          out = {
            category: "lead",
            isLead: true,
            confidence: 0.9,
            summary: "Wants a website with online booking.",
            name: from?.[1] ?? "",
            email: from?.[2] ?? "",
            phone: text.match(/\+91[\d\s]{10,14}\d/)?.[0] ?? "",
            company: text.match(/\n(Menon Clinic)\s*$/m)?.[1] ?? "",
            service: "web-development",
            budget: text.match(/₹[\d,]+/)?.[0] ?? "",
            requirement: "A website with online appointment booking.",
            urgency: /next month/.test(text) ? "high" : "unknown",
          };
        else out = { category: "client", isLead: false, confidence: 0.7, summary: "A client replying about a proposal.", service: "none", urgency: "unknown" };
        return send(res, 200, { candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] }, finishReason: "STOP" }] });
      }

      send(res, 404, { error: "not found" });
    } catch (err) {
      send(res, 500, { error: String(err) });
    }
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve({ server, state, close: () => new Promise((r) => server.close(r)) })));
}
