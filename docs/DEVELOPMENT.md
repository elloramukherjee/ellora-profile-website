# CRM: developer notes

How the CRM code is organised, the rules it follows, and how to test it. For setup and settings see [DEPLOYMENT.md](DEPLOYMENT.md); for how to use it see [CRM-GUIDE.md](CRM-GUIDE.md).

---

## Layout

```
app/admin/login, app/admin/crm/*      Pages (server components; read data through services/)
app/api/admin/*                       Admin JSON API, every route wrapped in adminRoute()
app/api/webhooks/whatsapp             Public webhook for Meta (signature-checked)
app/api/bookings                      Public booking form endpoint (also feeds the CRM)
middleware.ts                         Redirects signed-out requests for /admin/* and /api/admin/*
components/crm/                       Client components (forms, wizard, pipeline board, charts, ...)
lib/crm/
  auth/        session.ts (sessions in MongoDB, signed cookie), guard.ts (adminRoute), password.ts (scrypt), sign.ts
  http.ts      HttpError, ok(), JSON body limits      schemas.ts   zod schemas for every API body
  crypto.ts    AES-256-GCM for stored OAuth tokens    audit.ts     security log
  normalize.ts email/phone normalisation used for duplicate checks
  google.ts    Google OAuth + API helper              gmail/parse.ts  Gmail message → text
  gemini.ts    classification + reply drafts          whatsapp.ts  webhook parsing, signature, sending
  import/      field matching, file parsing, row conversion for Excel/CSV import
  constants.ts stages, sources, services, activity types, AI categories
services/crm/  Business logic: contacts, leads, tasks, activities, dashboard, discovery calls,
               website intake, import, gmail, whatsapp, messageService (shared Gmail/WhatsApp review)
models/crm/    Mongoose models (see Data model)
tests/crm/     End-to-end tests and the local Google/Meta stand-in
scripts/       crm-setup.mjs (admin login + secrets), test-crm.mjs (test runner), get-gmail-refresh-token.mjs
```

---

## Rules the code follows

- **No sample data.** Every number and list comes from MongoDB. A service that isn't configured shows "Not connected" with setup steps, never placeholder content.
- **Nothing is sent automatically.** The CRM only sends a WhatsApp reply after a request with `approved: true`, which the UI only makes from the confirmation dialog. Gmail access is read-only (`gmail.readonly`). The only automatic emails are the website booking emails, which existed before the CRM.
- **AI suggests, never acts.** Gemini output only fills in fields and labels. Message content is wrapped in tags, and the system prompts tell the model to treat it as untrusted data. The output is validated against a JSON schema and the allowed values.
- **Secrets stay on the server.** No CRM setting is `NEXT_PUBLIC_`. OAuth refresh tokens are encrypted with `CRM_ENCRYPTION_KEY` before they are stored. Logs never include tokens or message bodies.

### Admin API conventions
Every `/api/admin/*` route uses `adminRoute(handler)` from `lib/crm/auth/guard.ts`, which does the following:
- checks the session cookie against the `sessions` collection (returns 401 if it's missing or expired);
- for any method other than GET, requires a same-origin `Origin` header and an `x-csrf-token` header matching the `crm_csrf` cookie (returns 403 otherwise);
- rate-limits each session to 600 requests per minute. Sending, suggesting and syncing have their own lower limits.

Inside a route:
- validate the body with a schema from `lib/crm/schemas.ts` (a failure returns 422 with field errors);
- throw `HttpError(status, message)` for expected errors;
- return `ok(data, status)`;
- call `audit()` for anything security-relevant.

Unexpected errors return a generic 500. The detail is logged on the server with a `[crm]` prefix.

### Rate limits
`lib/rateLimit.ts` keeps its counts in memory, which is right for a single Railway instance. Running more than one instance would need a shared store (for example Redis).

---

## Data model

All collections live in the database named in `MONGODB_URI`. Indexes are declared in the models and created automatically.

| Collection | What it holds | Notes |
|---|---|---|
| `contacts` | People and businesses | `emailNormalized`, `phoneNormalized` and `whatsappNormalized` are used for duplicate checks |
| `leads` | Opportunities | `leadNumber` (L-0001, …), `status` = stage, `source`, `sourceRef` (which booking, email or chat it came from) |
| `counters` | Sequence counters | Generates lead numbers |
| `tasks` | Follow-ups | `remindAt` is calculated from `dueAt` and `reminderMinutes` |
| `activities` | Timeline entries | `type` comes from `ACTIVITY_TYPES` in `lib/crm/constants.ts` |
| `bookings` | Website discovery-call requests | Written by `/api/bookings`; the CRM links each one to a contact and lead |
| `messages` | Gmail and WhatsApp messages | Unique on `(channel, externalId)`. `review` is one of pending, imported, linked, ignored. `ai` holds the classification |
| `integrations` | Gmail connection | Encrypted token, sync cursor and lock |
| `oauthStates` | OAuth sign-in in progress | Hashed state and PKCE verifier; expires after 10 minutes (TTL) |
| `imports` | Excel/CSV import jobs | Rows are kept only until the import finishes, is cancelled or is 24 hours old |
| `crmSettings` | Settings page values | One document |
| `sessions` | Admin sign-ins | Expire automatically (TTL) |
| `auditLog` | Security log | Expires after 365 days (TTL) |

---

## Integrations in brief

**Gmail** (`services/crm/gmailService.ts`):
- OAuth with PKCE, plus a one-time `state` tied to the admin session.
- The first sync lists messages from the last N days; later syncs use the Gmail History API starting from the stored `historyId`.
- Work happens in small steps under a lock, so one request never runs long. The page calls `/api/admin/gmail/sync` repeatedly until `more` is false.

**WhatsApp** (`app/api/webhooks/whatsapp`, `services/crm/whatsappService.ts`):
- Meta's GET verification compares `hub.verify_token` in constant time.
- Each POST is checked against `X-Hub-Signature-256`: an HMAC-SHA256 of the exact raw body, keyed with the app secret.
- Storage is idempotent (upsert on the message id), because Meta retries deliveries.
- Delivery statuses only move forward: sent → delivered → read, or failed.
- Sending uses the Graph API `/{phone-number-id}/messages`, only within 24 hours of the customer's last message.

**Gemini** (`lib/crm/gemini.ts`):
- `classifyMessage` returns JSON constrained by `responseSchema`.
- `suggestReply` returns plain text, capped at 1,000 characters.
- A 429 response stops the current sort run, and sorting continues on the next sync.

**Shared review actions** (`services/crm/messageService.ts`): add to the CRM, link, ignore and restore, sort again. These work for both channels. For WhatsApp they apply to the whole chat with that number.

---

## Testing

```bash
npm run typecheck
npm run lint
npm run test:crm                  # builds, then runs everything (about 3–4 minutes)
npm run test:crm -- --no-build    # reuse the last build
```

Stop `npm run dev` before running `npm run test:crm`, because both use the `.next` folder.

`scripts/test-crm.mjs` does the following:
1. Builds the app.
2. Starts it on port 3457 against a separate database, **`ellora_test`**, on the same cluster.
3. Creates a throwaway admin login.
4. Runs `tests/crm/*.test.mjs` with Node's test runner.
5. Drops `ellora_test`. It refuses to drop any other database.

It needs `MONGODB_URI` in `.env`. If your network can't resolve `mongodb+srv` addresses, prefix the command with `MONGODB_DNS_SERVERS=8.8.8.8,1.1.1.1`.

Google and Meta are never contacted during tests:
- `tests/crm/fake-google.mjs` stands in for Google OAuth, the Gmail API, Gemini and the WhatsApp Graph API on port 3458.
- The app only uses it because `CRM_TEST_API_BASE` is set, and the code accepts that override only for a localhost address.
- Booking-email settings are blanked.

| File | Covers |
|---|---|
| `01-auth` | Sign-in, lockout, sessions, CSRF, origin checks, signed-out access |
| `02-contacts-leads` | Contacts, leads, duplicates, stages, follow-ups, exports, deleting; website booking → contact, lead and follow-up; backfill |
| `03-dashboard-reports` | Dashboard and report figures, date ranges, CSV export |
| `04-discovery-calls` | Discovery calls page from MongoDB, status changes, deleting, missing bookings added when the CRM opens |
| `05-import` | Excel/CSV upload, column matching, preview, duplicates, run, resume, problem report |
| `06-gmail` | OAuth (state, PKCE, wrong session), sync, parsing, AI sorting, add to CRM, link and ignore, disconnect |
| `07-whatsapp` | Webhook verification and signatures, storage, statuses, AI sorting, approved replies, 24-hour window, errors, add to CRM, ignore |
