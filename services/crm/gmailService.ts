import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { Types, type QueryFilter as FilterQuery } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { HttpError } from "@/lib/crm/http";
import { decryptSecret, encryptSecret, encryptionReady } from "@/lib/crm/crypto";
import { GMAIL_READ_SCOPE, GOOGLE, GoogleApiError, googleClient, googleFetch } from "@/lib/crm/google";
import { geminiConfigured, geminiModel } from "@/lib/crm/gemini";
import { parseGmailMessage, type GmailMessage } from "@/lib/crm/gmail/parse";
import { escapeRegex, normalizeEmail } from "@/lib/crm/normalize";
import { AI_CATEGORIES, Message, type MessageDoc } from "@/models/crm/Message";
import { Integration, type IntegrationDoc } from "@/models/crm/Integration";
import { OAuthState } from "@/models/crm/OAuthState";
import { Contact, type ContactDoc } from "@/models/crm/Contact";
import { logActivity } from "./activityService";
import { classifyPending, countUnsorted } from "./messageService";

const ID = "gmail";
const sha256 = (s: string) => createHash("sha256").update(s).digest("base64url");
const SYNC_DAYS = () => Math.min(365, Math.max(1, Number(process.env.CRM_GMAIL_SYNC_DAYS) || 30));
const MAX_INITIAL = 500;
const FETCH_PER_STEP = 20;
const CLASSIFY_PER_STEP = 5;

/* ─── Status ─── */

export async function gmailStatus() {
  await connectToDatabase();
  const doc = await Integration.findById(ID).lean();
  const client = googleClient();
  return {
    clientConfigured: client.configured,
    encryption: encryptionReady(),
    connected: Boolean(doc),
    account: doc?.account ?? "",
    healthy: Boolean(doc) && doc?.status === "connected",
    lastError: doc?.lastError ?? "",
    connectedAt: doc?.connectedAt ?? null,
    lastSyncAt: doc?.lastSyncAt ?? null,
    initialSyncDone: doc?.initialSyncDone ?? false,
    queued: doc?.queue?.length ?? 0,
    ai: geminiConfigured(),
    aiModel: geminiConfigured() ? geminiModel() : "",
  };
}

/* ─── Connect (OAuth 2.0 authorization code + PKCE, state bound to the admin session) ─── */

export async function startGmailConnect(sessionId: string, redirectUri: string): Promise<string> {
  const client = googleClient();
  if (!client.configured) throw new HttpError(409, "Google sign-in is not set up on the server (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).");
  if (!encryptionReady()) throw new HttpError(409, "CRM_ENCRYPTION_KEY is not set, so the Gmail token could not be stored safely.");
  await connectToDatabase();
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  await OAuthState.create({
    _id: sha256(state),
    provider: ID,
    sessionId,
    verifier: encryptSecret(verifier),
    redirectUri,
    expiresAt: new Date(Date.now() + 10 * 60_000),
  });
  const url = new URL(GOOGLE.authorize);
  url.search = new URLSearchParams({
    client_id: client.id,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: GMAIL_READ_SCOPE,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "false",
    state,
    code_challenge: sha256(verifier),
    code_challenge_method: "S256",
  }).toString();
  return url.toString();
}

/** Why a connection attempt failed, as a short code for the Gmail page. */
export type ConnectError = "state" | "denied" | "scope" | "token" | "config";

export async function finishGmailConnect(
  params: { code: string | null; state: string | null; error: string | null },
  sessionId: string,
  actor: string,
): Promise<{ ok: true; account: string } | { ok: false; reason: ConnectError }> {
  await connectToDatabase();
  if (!params.state) return { ok: false, reason: "state" };
  // One-time use: the state is deleted whether or not the rest succeeds.
  const saved = await OAuthState.findOneAndDelete({ _id: sha256(params.state), provider: ID }).lean();
  if (!saved || saved.sessionId !== sessionId || saved.expiresAt.getTime() < Date.now()) return { ok: false, reason: "state" };
  if (params.error || !params.code) return { ok: false, reason: "denied" };
  const client = googleClient();
  if (!client.configured || !encryptionReady()) return { ok: false, reason: "config" };

  let tokens: { access_token?: string; refresh_token?: string; scope?: string };
  try {
    tokens = await googleFetch(GOOGLE.token, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: params.code,
        client_id: client.id,
        client_secret: client.secret,
        redirect_uri: saved.redirectUri,
        grant_type: "authorization_code",
        code_verifier: decryptSecret(saved.verifier),
      }),
    });
  } catch (err) {
    console.error("[crm] gmail token exchange failed:", err instanceof Error ? err.message : err);
    return { ok: false, reason: "token" };
  }
  if (!tokens.access_token || !tokens.refresh_token) return { ok: false, reason: "token" };
  if (!(tokens.scope ?? "").split(" ").includes(GMAIL_READ_SCOPE)) return { ok: false, reason: "scope" };

  let profile: { emailAddress?: string; historyId?: string };
  try {
    profile = await gmailGet("/profile", tokens.access_token);
  } catch (err) {
    console.error("[crm] gmail profile failed:", err instanceof Error ? err.message : err);
    return { ok: false, reason: "token" };
  }
  const account = normalizeEmail(profile.emailAddress);
  await Integration.findOneAndUpdate(
    { _id: ID },
    {
      $set: {
        account,
        secret: encryptSecret(tokens.refresh_token),
        scope: tokens.scope,
        status: "connected",
        lastError: "",
        connectedAt: new Date(),
        connectedBy: actor,
        cursor: String(profile.historyId ?? ""),
        queue: [],
        initialSyncDone: false,
        syncLockUntil: null,
      },
    },
    { upsert: true },
  );
  tokenCache.delete(ID);
  return { ok: true, account };
}

/**
 * Removes the connection: Google is asked to revoke the token, and stored emails that were
 * never linked to a contact are deleted. Emails already in a contact's history are kept.
 */
export async function disconnectGmail(): Promise<{ removed: number; kept: number }> {
  await connectToDatabase();
  const doc = await Integration.findById(ID).lean();
  if (!doc) throw new HttpError(404, "Gmail is not connected.");
  try {
    await googleFetch(GOOGLE.revoke, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: decryptSecret(doc.secret) }),
      timeoutMs: 10_000,
    });
  } catch (err) {
    // Already revoked or unreachable: the token is deleted below either way.
    console.error("[crm] gmail revoke:", err instanceof Error ? err.message : err);
  }
  await Integration.deleteOne({ _id: ID });
  tokenCache.delete(ID);
  const removed = await Message.deleteMany({ channel: "gmail", contactId: null });
  const kept = await Message.countDocuments({ channel: "gmail" });
  return { removed: removed.deletedCount ?? 0, kept };
}

/* ─── Gmail API access ─── */

const tokenCache = new Map<string, { token: string; expires: number }>();

async function accessToken(doc: IntegrationDoc): Promise<string> {
  const cached = tokenCache.get(ID);
  if (cached && cached.expires > Date.now() + 60_000) return cached.token;
  const client = googleClient();
  try {
    const t = await googleFetch<{ access_token: string; expires_in?: number }>(GOOGLE.token, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: client.id,
        client_secret: client.secret,
        refresh_token: decryptSecret(doc.secret),
        grant_type: "refresh_token",
      }),
    });
    tokenCache.set(ID, { token: t.access_token, expires: Date.now() + (t.expires_in ?? 3600) * 1000 });
    return t.access_token;
  } catch (err) {
    if (err instanceof GoogleApiError && (err.code === "invalid_grant" || err.status === 400 || err.status === 401)) {
      await Integration.updateOne(
        { _id: ID },
        { $set: { status: "error", lastError: "Google no longer accepts the saved access (it was removed or expired). Please connect Gmail again." } },
      );
      throw new HttpError(409, "Gmail access has expired or was removed. Please connect Gmail again.");
    }
    throw err;
  }
}

async function gmailGet<T>(path: string, token: string): Promise<T> {
  return googleFetch<T>(`${GOOGLE.gmail}${path}`, { headers: { authorization: `Bearer ${token}` } });
}

/* ─── Sync ─── */

export interface SyncProgress {
  busy?: boolean;
  fetched: number;
  stored: number;
  linked: number;
  classified: number;
  queued: number;
  unsorted: number;
  aiNote: string;
  more: boolean;
}

const SKIP_LABELS = ["SPAM", "TRASH", "DRAFT", "CHAT"];

async function findIdsToFetch(doc: IntegrationDoc, token: string): Promise<{ ids: string[]; cursor?: string; initialDone?: boolean }> {
  const listQuery = async (q: string, max: number) => {
    const ids: string[] = [];
    let pageToken = "";
    do {
      const params = new URLSearchParams({ q, maxResults: "100", includeSpamTrash: "false" });
      if (pageToken) params.set("pageToken", pageToken);
      const r = await gmailGet<{ messages?: { id: string }[]; nextPageToken?: string }>(`/messages?${params}`, token);
      ids.push(...(r.messages ?? []).map((m) => m.id));
      pageToken = r.nextPageToken ?? "";
    } while (pageToken && ids.length < max);
    return ids.slice(0, max);
  };

  if (!doc.initialSyncDone) {
    return { ids: await listQuery(`(in:inbox OR in:sent) newer_than:${SYNC_DAYS()}d`, MAX_INITIAL), initialDone: true };
  }
  if (!doc.cursor) {
    const profile = await gmailGet<{ historyId?: string }>("/profile", token);
    return { ids: await listQuery("(in:inbox OR in:sent) newer_than:7d", 200), cursor: String(profile.historyId ?? "") };
  }
  try {
    const ids: string[] = [];
    let pageToken = "";
    let latest = doc.cursor;
    do {
      const params = new URLSearchParams({ startHistoryId: doc.cursor, historyTypes: "messageAdded", maxResults: "500" });
      if (pageToken) params.set("pageToken", pageToken);
      const r = await gmailGet<{ history?: { messagesAdded?: { message: { id: string; labelIds?: string[] } }[] }[]; nextPageToken?: string; historyId?: string }>(
        `/history?${params}`,
        token,
      );
      for (const h of r.history ?? []) {
        for (const a of h.messagesAdded ?? []) {
          const labels = a.message.labelIds ?? [];
          if ((labels.includes("INBOX") || labels.includes("SENT")) && !labels.some((l) => SKIP_LABELS.includes(l))) ids.push(a.message.id);
        }
      }
      if (r.historyId) latest = r.historyId;
      pageToken = r.nextPageToken ?? "";
    } while (pageToken && ids.length < 1000);
    return { ids, cursor: latest };
  } catch (err) {
    // Gmail keeps about a week of history; after that, start again from recent mail.
    if (err instanceof GoogleApiError && err.status === 404) {
      const profile = await gmailGet<{ historyId?: string }>("/profile", token);
      return { ids: await listQuery("(in:inbox OR in:sent) newer_than:7d", 200), cursor: String(profile.historyId ?? "") };
    }
    throw err;
  }
}

async function contactsByEmail(addresses: string[]): Promise<Map<string, ContactDoc>> {
  const list = [...new Set(addresses.map(normalizeEmail).filter(Boolean))];
  if (!list.length) return new Map();
  const found = (await Contact.find({ email: { $in: list } }).lean()) as ContactDoc[];
  return new Map(found.map((c) => [c.email, c]));
}

/** Saves one email. Returns whether it was new and whether it was linked to a contact. */
async function storeEmail(raw: GmailMessage, account: string): Promise<{ stored: boolean; linked: boolean }> {
  const m = parseGmailMessage(raw);
  if (m.labels.some((l) => SKIP_LABELS.includes(l))) return { stored: false, linked: false };
  const out = m.labels.includes("SENT") || (account !== "" && m.fromAddress === account);

  let contact: ContactDoc | undefined;
  if (out) {
    // Sent mail is kept only when it went to someone already in the CRM (their email history).
    const map = await contactsByEmail(m.to.filter((a) => a !== account));
    contact = m.to.map((a) => map.get(a)).find(Boolean);
    if (!contact) return { stored: false, linked: false };
  } else {
    if (!m.fromAddress) return { stored: false, linked: false };
    contact = (await contactsByEmail([m.fromAddress])).get(m.fromAddress);
  }

  const res = await Message.updateOne(
    { channel: "gmail", externalId: m.externalId },
    {
      $setOnInsert: {
        channel: "gmail",
        externalId: m.externalId,
        threadId: m.threadId,
        direction: out ? "out" : "in",
        fromName: m.fromName,
        fromAddress: m.fromAddress,
        to: m.to,
        subject: m.subject,
        snippet: m.snippet,
        // Newsletters and notifications keep only their preview, not the full text.
        body: m.automated && !contact ? "" : m.body,
        receivedAt: m.receivedAt,
        automated: m.automated,
        contactId: contact?._id ?? null,
        review: contact ? "linked" : "pending",
      },
    },
    { upsert: true },
  );
  const stored = res.upsertedCount > 0;
  if (stored && contact) {
    await logActivity({
      type: out ? "gmail.sent" : "gmail.received",
      contactId: contact._id,
      source: "gmail",
      description: m.subject,
      ref: { kind: "message", id: String(res.upsertedId) },
      at: m.receivedAt,
    });
  }
  return { stored, linked: stored && Boolean(contact) };
}

/**
 * One sync step: finds new emails, downloads up to 20, links them to known contacts and has
 * Gemini sort a few. The browser repeats it while `more` is true. Only one step runs at a time.
 */
export async function syncGmailStep(): Promise<SyncProgress> {
  await connectToDatabase();
  const now = new Date();
  const doc = (await Integration.findOneAndUpdate(
    { _id: ID, status: "connected", $or: [{ syncLockUntil: null }, { syncLockUntil: { $lt: now } }] },
    { $set: { syncLockUntil: new Date(now.getTime() + 90_000) } },
    { new: true },
  ).lean()) as IntegrationDoc | null;
  if (!doc) {
    const exists = await Integration.findById(ID).lean();
    if (!exists) throw new HttpError(409, "Gmail is not connected.");
    if (exists.status !== "connected") throw new HttpError(409, exists.lastError || "Gmail needs to be connected again.");
    return { busy: true, fetched: 0, stored: 0, linked: 0, classified: 0, queued: exists.queue.length, unsorted: 0, aiNote: "", more: true };
  }

  const p: SyncProgress = { fetched: 0, stored: 0, linked: 0, classified: 0, queued: 0, unsorted: 0, aiNote: "", more: false };
  try {
    const token = await accessToken(doc);
    let queue = [...(doc.queue ?? [])];
    if (!queue.length) {
      const found = await findIdsToFetch(doc, token);
      const known = new Set(
        (await Message.find({ channel: "gmail", externalId: { $in: found.ids } }, { externalId: 1 }).lean()).map((m) => m.externalId),
      );
      queue = [...new Set(found.ids)].filter((id) => !known.has(id));
      await Integration.updateOne(
        { _id: ID },
        { $set: { queue, ...(found.cursor !== undefined ? { cursor: found.cursor } : {}), ...(found.initialDone ? { initialSyncDone: true } : {}) } },
      );
    }

    const batch = queue.slice(0, FETCH_PER_STEP);
    const done: string[] = [];
    for (let i = 0; i < batch.length; i += 5) {
      await Promise.all(
        batch.slice(i, i + 5).map(async (id) => {
          try {
            const raw = await gmailGet<GmailMessage>(`/messages/${encodeURIComponent(id)}?format=full`, token);
            p.fetched++;
            const r = await storeEmail(raw, doc.account);
            if (r.stored) p.stored++;
            if (r.linked) p.linked++;
            done.push(id);
          } catch (err) {
            if (err instanceof GoogleApiError && err.status === 404) done.push(id); // deleted since
            else throw err;
          }
        }),
      );
    }
    if (done.length) await Integration.updateOne({ _id: ID }, { $pull: { queue: { $in: done } } });
    p.queued = queue.length - done.length;

    const ai = await classifyPending("gmail", CLASSIFY_PER_STEP);
    p.classified = ai.classified;
    p.aiNote = ai.note;
    p.unsorted = await countUnsorted("gmail");
    p.more = p.queued > 0 || (p.unsorted > 0 && !ai.note);

    await Integration.updateOne(
      { _id: ID },
      { $set: { lastSyncAt: new Date(), lastSyncResult: { fetched: p.fetched, stored: p.stored, linked: p.linked, classified: p.classified } } },
    );
    return p;
  } catch (err) {
    if (err instanceof GoogleApiError) {
      if (err.status === 401 || err.status === 403) {
        tokenCache.delete(ID);
        const msg = err.status === 403 ? "Google refused access to Gmail. Please connect Gmail again and allow reading email." : "Gmail access was rejected. Please try again.";
        if (err.status === 403) await Integration.updateOne({ _id: ID }, { $set: { status: "error", lastError: msg } });
        throw new HttpError(409, msg);
      }
      throw new HttpError(502, err.status === 0 ? err.message : "Gmail did not respond as expected. Please try again in a minute.");
    }
    throw err;
  } finally {
    await Integration.updateOne({ _id: ID }, { $set: { syncLockUntil: null } });
  }
}

/* ─── Review queue ─── */

export const GMAIL_TABS = ["review", "contacts", "automated", "ignored"] as const;
export type GmailTab = (typeof GMAIL_TABS)[number];

function tabQuery(tab: GmailTab): FilterQuery<MessageDoc> {
  switch (tab) {
    case "contacts":
      return { channel: "gmail", review: { $in: ["linked", "imported"] } };
    case "automated":
      return { channel: "gmail", review: "pending", automated: true };
    case "ignored":
      return { channel: "gmail", review: "ignored" };
    default:
      return { channel: "gmail", review: "pending", automated: false };
  }
}

const PAGE_SIZE = 20;

export async function listGmailMessages(f: { tab?: string; category?: string; q?: string; page?: number }) {
  await connectToDatabase();
  const tab: GmailTab = (GMAIL_TABS as readonly string[]).includes(f.tab ?? "") ? (f.tab as GmailTab) : "review";
  const query: FilterQuery<MessageDoc> = { ...tabQuery(tab) };
  if (f.category === "unsorted") query["ai.analyzedAt"] = null;
  else if (f.category === "likely-lead") query["ai.isLead"] = true;
  else if ((AI_CATEGORIES as readonly string[]).includes(f.category ?? "")) query["ai.category"] = f.category as (typeof AI_CATEGORIES)[number];
  const q = f.q?.trim().slice(0, 100);
  if (q) {
    const rx = new RegExp(escapeRegex(q), "i");
    query.$or = [{ subject: rx }, { fromName: rx }, { fromAddress: rx }, { snippet: rx }];
  }
  const page = Math.max(1, Math.min(500, f.page ?? 1));
  const [items, total, ...counts] = await Promise.all([
    Message.find(query).sort({ receivedAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean(),
    Message.countDocuments(query),
    ...GMAIL_TABS.map((t) => Message.countDocuments(tabQuery(t))),
  ]);
  const contactIds = [...new Set(items.map((m) => m.contactId?.toString()).filter(Boolean))] as string[];
  const contacts = await Contact.find({ _id: { $in: contactIds } }, { name: 1, company: 1 }).lean();
  const names = new Map(contacts.map((c) => [c._id.toString(), c.name]));
  return {
    tab,
    items: items.map((m) => ({ ...m, contactName: m.contactId ? names.get(m.contactId.toString()) ?? "" : "" })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    counts: Object.fromEntries(GMAIL_TABS.map((t, i) => [t, counts[i] as number])) as Record<GmailTab, number>,
  };
}
