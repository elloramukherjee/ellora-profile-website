# Deployment and setup (Railway)

How the site and the CRM run in production, every setting they read, and how to connect Gmail, Gemini and WhatsApp.

- Live site: https://ellora-profile-website-production.up.railway.app
- CRM: https://ellora-profile-website-production.up.railway.app/admin/login
- Hosting: Railway project `ellora-profile-website`, environment `production`, one service.
- Database: MongoDB Atlas.

---

## 1. How a deploy happens

Every push to `main` on GitHub runs `.github/workflows/deploy-railway.yml`, which uploads the code with `railway up --ci`. Railway then builds it (`npm run build`) and starts it (`npm start`).

- The workflow needs the repository secret **`RAILWAY_TOKEN`**: a Railway *project token* for the production environment (Railway → project → Settings → Tokens).
- Only the newest push deploys. An older run that is still in progress is cancelled.
- To see progress: GitHub → Actions, then Railway → the service → Deployments.
- **Rolling back:** in Railway → Deployments, open an earlier successful deployment and choose **Redeploy** (or **Rollback**). Then fix the problem on `main` so the next push doesn't bring it back.

`NEXT_PUBLIC_*` values are built into the pages at build time. After changing one, redeploy. Any other variable takes effect on the next restart, and Railway restarts the service when variables change unless you choose to skip it.

---

## 2. Settings (environment variables)

Set these in Railway → the service → **Variables**. Locally they go in `.env` or `.env.local`, which are git-ignored and must never be committed. `.env.example` lists them all with short comments.

Keep secret values out of chat, email, screenshots and code. To copy a value from `.env` to Railway without displaying it, pipe it in:
`railway variable set NAME --stdin --service <service-id>`

### Website

| Variable | Needed for | Secret | Notes |
|---|---|---|---|
| `MONGODB_URI` | Bookings and the whole CRM | **Yes** | Atlas connection string, including the database name (`/ellora`). |
| `NEXT_PUBLIC_SITE_URL` | Sitemap, Open Graph, origin checks, OAuth redirect | No | `https://ellora-profile-website-production.up.railway.app`, or your custom domain later. |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Contact links | No | |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | Floating WhatsApp button | No | Digits only, for example `919876543210`. Leave blank to hide the button. |
| `NEXT_PUBLIC_LINKEDIN_URL` | Footer link | No | |
| `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET` | Booking emails, and Gmail reading (unless `GOOGLE_*` is set) | **Secret: yes** | Google OAuth client. See section 4. |
| `GMAIL_REFRESH_TOKEN` | Booking emails | **Yes** | From `npm run gmail:token` (`gmail.send` scope only). |
| `GMAIL_USER_EMAIL` | Booking emails | No | The Gmail account that sends. |
| `ADMIN_EMAIL` | Booking notifications | No | Where new-booking emails go. Defaults to `GMAIL_USER_EMAIL`. |

### CRM

| Variable | Needed for | Secret | Notes |
|---|---|---|---|
| `CRM_ADMIN_EMAIL` | Sign-in | No | Written by `npm run crm:setup`. |
| `CRM_ADMIN_PASSWORD_HASH` | Sign-in | **Yes** | scrypt hash, written by `npm run crm:setup`. The password itself is never stored. |
| `CRM_SESSION_SECRET` | Sign-in | **Yes** | At least 32 random characters. Changing it signs everyone out. |
| `CRM_ENCRYPTION_KEY` | Storing the Gmail token | **Yes** | 32 random bytes, base64. **Don't change it once Gmail is connected**: the stored token could no longer be read, and you would have to connect Gmail again. |
| `CRM_SESSION_HOURS` | Optional | No | Sign-in length, 1–168 hours (default 12). |
| `CRM_DEFAULT_COUNTRY_CODE` | Optional | No | Assumed for phone numbers written without a country code (default `91`). |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional | **Secret: yes** | A separate Google OAuth client for reading Gmail. Leave blank to reuse the `GMAIL_*` client. |
| `CRM_GMAIL_SYNC_DAYS` | Optional | No | How far back the first Gmail sync reads (default 30 days, maximum 365). |
| `GEMINI_API_KEY` | AI sorting and reply suggestions | **Yes** | See section 5. Without it, you sort messages yourself. |
| `GEMINI_MODEL` | Optional | No | Default `gemini-flash-latest`. Production uses `gemini-3.5-flash` (set 2026-12-15, because the default was overloaded). |
| `WHATSAPP_APP_SECRET` | Receiving WhatsApp messages | **Yes** | Meta app secret, used to check each webhook signature. |
| `WHATSAPP_VERIFY_TOKEN` | Receiving WhatsApp messages | **Yes** | Any long random string; enter the same one in Meta. |
| `WHATSAPP_ACCESS_TOKEN` | Sending WhatsApp replies | **Yes** | A permanent System User token. |
| `WHATSAPP_PHONE_NUMBER_ID` | Sending replies; filtering the webhook | No | From Meta → WhatsApp → API setup. |
| `WHATSAPP_API_VERSION` | Optional | No | Graph API version (default `v23.0`). |

Development and test only (never set these on Railway):
- `MONGODB_DNS_SERVERS` works around local DNS problems with `mongodb+srv` addresses.
- `CRM_TEST_API_BASE` is used by the automated tests, and the code only accepts a localhost address for it.

---

## 3. MongoDB Atlas

1. **Network access:** Railway's outgoing addresses change, so Atlas must allow `0.0.0.0/0`. Use a database user with a long random password and only the access it needs (read and write on the `ellora` database).
2. **Backups:** turn on Atlas backups for the cluster if your plan offers them (free M0 clusters don't). Otherwise, export regularly: CRM → Contacts / Leads → Export → Excel, or `mongodump`.
3. Collections and indexes are created automatically. See [DEVELOPMENT.md](DEVELOPMENT.md#data-model) for what each collection holds.

---

## 4. Google Cloud: booking emails and Gmail reading

Both features use the same Google Cloud project and OAuth client, with two different permissions:

| Feature | Permission (scope) | How it's authorised |
|---|---|---|
| Booking emails | `gmail.send` | Once, with `npm run gmail:token`; the refresh token goes into `GMAIL_REFRESH_TOKEN` |
| CRM Gmail inbox | `gmail.readonly` | In the CRM: **Gmail → Connect Gmail**; the token is stored encrypted in MongoDB |

Setup in https://console.cloud.google.com, in the project that already sends booking emails:

1. **APIs & Services → Library → Gmail API**: it should already be enabled.
2. **Google Auth Platform → Data access** (older consoles: *OAuth consent screen → Scopes*): add `https://www.googleapis.com/auth/gmail.readonly` next to `gmail.send`.
3. **Audience / Publishing status:** set it to **In production**. In *Testing* status, Google cancels access after 7 days. Because these are sensitive scopes and you're the only user, Google shows an "unverified app" warning when you sign in. Choose *Advanced → Go to (app name)*. You don't need verification for your own account.
4. **Clients → your OAuth client:** it must be a **Web application** client. Under *Authorized redirect URIs*, add:
   `https://ellora-profile-website-production.up.railway.app/api/admin/integrations/gmail/callback`
   Keep `http://localhost:53682/oauth2callback`, which `npm run gmail:token` uses. To use Gmail reading locally, also add `http://localhost:3000/api/admin/integrations/gmail/callback`.
   If your existing client is a *Desktop* client, it can't have redirect URIs. Create a Web client and set `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` to its values.
5. In the CRM, open **Inbox → Gmail → Connect Gmail**, sign in, and allow reading email. The first sync starts automatically.

If you use a custom domain later, add its callback URL too, and update `NEXT_PUBLIC_SITE_URL`.

---

## 5. Google Gemini (AI sorting)

1. Create an API key at https://aistudio.google.com/apikey, in the same Google Cloud project or a new one.
2. Set `GEMINI_API_KEY` on Railway.
3. **Privacy:** on the free tier, Google may use the content you send to improve its products. These will be your clients' messages, so turn on billing for the key's project (the paid tier excludes that). The cost for a few hundred messages a month is very small.
4. To limit spending, set a budget alert in Google Cloud Billing.

What Gemini receives:
- Incoming emails that aren't newsletters or notifications.
- WhatsApp messages from numbers not yet in the CRM.
- The recent messages of a WhatsApp chat, when you click **Suggest a reply**.

It only suggests. Nothing is created or sent without your approval.

---

## 6. Meta: WhatsApp Business Cloud API

1. At https://developers.facebook.com, create an app of type **Business** and add the **WhatsApp** product. Add your business phone number, or start with Meta's test number.
2. **WhatsApp → API setup:** copy the *Phone number ID* into `WHATSAPP_PHONE_NUMBER_ID`.
3. **Access token:** the token shown on the API setup page expires after 24 hours. For production:
   1. In Meta Business Settings → **System users**, create a system user (Admin).
   2. Assign it the app and your WhatsApp account.
   3. Generate a token with `whatsapp_business_messaging` and `whatsapp_business_management`, set to **never expire**.
   4. Put it in `WHATSAPP_ACCESS_TOKEN`.
4. **App settings → Basic:** copy the *App secret* into `WHATSAPP_APP_SECRET`.
5. Choose a long random verify token (for example from a password generator) and set it as `WHATSAPP_VERIFY_TOKEN`.
6. **Deploy with these variables first.** Then go to **WhatsApp → Configuration → Webhook**:
   - Callback URL: `https://ellora-profile-website-production.up.railway.app/api/webhooks/whatsapp`
   - Verify token: the same value as `WHATSAPP_VERIFY_TOKEN`
   - Click *Verify and save*, then **subscribe to the `messages` field**.
7. Meta asks for a privacy policy URL: `https://ellora-profile-website-production.up.railway.app/privacy`
8. Send a WhatsApp message to the business number. It should appear in the CRM under **Inbox → WhatsApp** within a few seconds.

Limits that come from WhatsApp itself:
- **Free-form replies only work within 24 hours** of the customer's last message. After that, WhatsApp only allows pre-approved template messages. The CRM doesn't send templates, so it explains this and blocks the reply.
- Photos, voice notes and documents are shown as a description (for example "[Photo] caption"). They aren't downloaded.

---

## 7. Go-live checklist

- [ ] `CRM_*`, `MONGODB_URI` and `NEXT_PUBLIC_SITE_URL` are set on Railway.
- [ ] You can sign in at `/admin/login`. Settings → **Setup status** shows what is connected.
- [ ] A test booking on the website appears in CRM → Discovery calls, with a contact and a lead.
- [ ] Gmail: connected as the right account. **Sync now** finishes, and an enquiry email can be added to the CRM.
- [ ] Gemini: emails show categories ("Enquiry", "Sales pitch", …).
- [ ] WhatsApp: a message to the business number appears. A test reply arrives on your phone after you approve it.
- [ ] Atlas backups or a regular export are in place.

---

## 8. Troubleshooting

| What you see | Likely cause | Fix |
|---|---|---|
| Login page says the CRM is not set up | `CRM_ADMIN_*` / `CRM_SESSION_SECRET` missing | Run `npm run crm:setup` and copy the four values to Railway. |
| "Too many failed attempts" | 5 wrong passwords for this email, or 10 from this connection, in 15 minutes | Wait 15 minutes. |
| Gmail: "Google did not accept the sign-in" | Redirect URI not listed, or a Desktop-type client | Section 4, step 4. |
| Gmail: "access has expired or was removed" | App in *Testing* status (7-day limit), password change, or access removed in your Google account | Publish the app (section 4, step 3), then **Connect Gmail again**. |
| Emails never get categories | `GEMINI_API_KEY` missing or the rate limit was reached | Check Settings → Setup status. Sorting continues on the next sync. |
| Gemini: model "… was not found" | The model name was retired | Set `GEMINI_MODEL` to a current model. |
| "Gemini is busy or could not be reached" for hours | That model is overloaded at Google (it happens with the newest models) | Set `GEMINI_MODEL` to another model, for example `gemini-3.5-flash` or `gemini-flash-lite-latest`. Messages are sorted on the next sync. |
| Meta can't verify the webhook | Verify token doesn't match, or the variables weren't deployed yet | Section 6, step 6. |
| WhatsApp messages don't arrive | Not subscribed to `messages`, wrong app secret, or a different phone number ID | Railway logs show `Invalid signature` (401) when the secret is wrong. |
| "WhatsApp rejected the access token" | Temporary 24-hour token | Use a permanent System User token (section 6, step 3). |
| Bookings save but no emails | Gmail sending token expired | Run `npm run gmail:token` again and update `GMAIL_REFRESH_TOKEN`. |

Logs: Railway → the service → **Logs**. CRM errors start with `[crm]`. Secret values are never written to the logs.
