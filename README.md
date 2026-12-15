# ELLORA — Personal Brand & AI Automation Website

A premium, minimal, conversion-focused website for Ellora: web development, AI agents and business automation.
Its main conversion goal is to get visitors to **book a free discovery call**.

Behind it is a private **CRM** at `/admin/crm`, covering:
- contacts, leads, the pipeline and follow-ups;
- discovery calls from the website;
- a read-only Gmail inbox and a WhatsApp Business inbox, both sorted by AI;
- Excel/CSV import and reports.

**Live:** https://ellora-profile-website-production.up.railway.app. Every push to `main` deploys to Railway.

**Stack:** Next.js 14 (App Router) · TypeScript · Tailwind CSS · Framer Motion · Lucide · MongoDB Atlas + Mongoose · Gmail API (OAuth 2.0) · Google Gemini · WhatsApp Business Cloud API · SheetJS · React Hook Form · Zod

| Document | For |
|---|---|
| This README | The public website: content, booking flow, MongoDB and Gmail sending |
| [docs/CRM-GUIDE.md](docs/CRM-GUIDE.md) | Using the CRM, screen by screen |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Railway, every setting, connecting Gmail, Gemini and WhatsApp, go-live checklist, troubleshooting |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | CRM code layout, conventions, data model, tests |

---

## 1. Quick start

```bash
npm install
cp .env.example .env            # then fill in values (see sections 4 and 5)
npm run crm:setup               # optional: create the CRM admin login (run it in your own terminal)
npm run dev                     # http://localhost:3000, CRM at /admin/login
```

`.env` and `.env.local` are git-ignored. The scripts use `.env.local` if it exists, otherwise `.env`. Never commit either file.

The public site works without credentials. Booking submissions need `MONGODB_URI`. Without it the form shows a friendly error and the server logs the cause. Emails need the Gmail variables. Without them, bookings are still saved and email sending is skipped.

| Script | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm run gmail:token` | One-time helper that gets a Gmail refresh token for booking emails |
| `npm run crm:setup` | Creates or changes the CRM admin login and generates the CRM secrets |
| `npm run test:crm` | End-to-end CRM tests against a separate test database (see [DEVELOPMENT.md](docs/DEVELOPMENT.md#testing)) |

---

## 2. Folder structure

```
app/
  page.tsx                 Home (hero, expertise, about, services, portfolio, process, why, testimonials, contact)
  about/ services/ portfolio/ contact/ privacy/ terms/
  api/bookings/route.ts    POST endpoint: validation, spam checks, rate limit, save, emails
  layout.tsx               Fonts, SEO / Open Graph metadata, header, footer, floating actions
  sitemap.ts robots.ts opengraph-image.tsx icon.svg not-found.tsx
components/
  layout/      Header, Footer, FloatingActions (WhatsApp, scroll-to-top, sticky mobile CTA), Providers, EnquiryContext
  navigation/  Logo, MobileMenu
  sections/    Hero, HeroVisual, ExpertiseStrip, AboutSection, ProfilePhoto, SkillsSection, PhilosophySection,
               ServicesSection, PortfolioSection, ProcessSection, WhyMeSection, TestimonialsSection,
               ContactSection, CTABanner, LegalPage
  services/    ServiceCard
  portfolio/   PortfolioGrid (filters), ProjectCard
  forms/       BookingForm, EnquiryModal
  ui/          Button, BookCallButton, Reveal, SectionHeading, BrandIcons
lib/           mongodb.ts (cached connection) · gmail.ts (OAuth client + MIME) · validation.ts (shared Zod) · rateLimit.ts
models/        Booking.ts
services/      bookingService.ts · emailService.ts (email templates)
data/          site.ts (contact + social config) · services.ts · projects.ts · testimonials.ts   ← edit these
types/         index.ts
scripts/       get-gmail-refresh-token.mjs · crm-setup.mjs · test-crm.mjs
public/images/ profile.jpg · projects/*.svg
docs/          CRM-GUIDE.md · DEPLOYMENT.md · DEVELOPMENT.md
```

The CRM lives in `app/admin`, `app/api/admin`, `app/api/webhooks`, `components/crm`, `lib/crm`, `services/crm`, `models/crm` and `tests/crm`. See [DEVELOPMENT.md](docs/DEVELOPMENT.md#layout).

### Editing content
- **Contact details and social links:** set them in your env file (`NEXT_PUBLIC_*`) or edit `data/site.ts`. The WhatsApp button appears only when `NEXT_PUBLIC_WHATSAPP_NUMBER` is set.
- **Projects:** edit `data/projects.ts`. Add a screenshot to `public/images/projects/`. A project with no `liveUrl` or `githubUrl` hides the "View Project" link and shows only "Enquire about similar". Each project has a status label (`Live Demo`, `In Development` or `Concept / Demo`) so demos are clearly marked. The current images are designed placeholders; replace them with real screenshots (1600×1000 works well).
- **Testimonials:** add **real** testimonials only, to `data/testimonials.ts`. While the list is empty, the site shows an invitation section instead.
- **Profile photo:** `public/images/profile.jpg` is a copy of `Ellora_photo.jpg`, with no edits or filters. The crop is set in `components/sections/ProfilePhoto.tsx`. The source is only 639×639 px, so a higher-resolution original will look sharper on retina screens. Replace the file with the same name to use one.
- **Privacy and Terms:** these pages are templates. Review them for your jurisdiction (for example, India's DPDP Act) before launch.

---

## 3. How the booking flow works

```
Visitor submits form (React Hook Form + Zod)
 → POST /api/bookings
   → same-origin check, JSON-only, 20 KB size cap
   → Zod validation on the server (same schema as the client)
   → spam checks: hidden honeypot field + "form filled in under 3 s" check (bots get a fake success)
   → rate limit: 5 requests per IP per hour (IP is hashed, never stored)
   → save to MongoDB `bookings` (status: "Pending")
   → Gmail: admin notification ("New Discovery Call Booking – [Name]", Reply-To set to the visitor)
   → Gmail: visitor acknowledgement ("Thank You for Your Discovery Call Request")
   → CRM: create or update the contact, add a lead and a reply follow-up (a CRM failure never fails the booking)
   → success response
```

- **Duplicate prevention:** each form render gets a `submissionId` (UUID) with a unique index in the database. Re-submitting returns the original booking instead of creating a new one. The submit button is also disabled while a request is in flight.
- **Email failures don't lose bookings:** delivery result is stored per booking in `emailStatus.admin` and `emailStatus.visitor` (`sent`, `failed` or `skipped`). The success screen only promises a confirmation email if one was actually sent.
- **Booking request, not appointment:** the form, the success screen, the email and the Terms all say that the chosen time is a request to be confirmed within 1–2 business days.
- **Error hygiene:** the browser only ever gets generic messages. Details are logged on the server, including a hint if the Gmail refresh token has expired (`invalid_grant`).

### `bookings` document
`name, email, company, phone, service, preferredDate (YYYY-MM-DD), preferredTime, timezone, budget, projectDescription, status (Pending|Confirmed|Completed|Cancelled), submissionId, emailStatus, createdAt, updatedAt`
Indexes: `submissionId` (unique), `createdAt`, `status + createdAt`, `email + createdAt`.

---

## 4. MongoDB Atlas setup

1. Create a free account at https://cloud.mongodb.com and create a **free M0 cluster**.
2. **Database Access** → *Add New Database User*. Choose password auth and the role *Read and write to any database*.
3. **Network Access** → *Add IP Address*. Add your current IP for local development. For hosts with changing IPs (Railway, Vercel), add `0.0.0.0/0` and rely on a strong password.
4. **Connect** → *Drivers* → copy the connection string, insert your password, and add the database name:
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/ellora?retryWrites=true&w=majority`
5. Put it in your env file as `MONGODB_URI=...`. The `bookings` collection and its indexes are created automatically on the first booking.
6. To view bookings, use **Browse Collections** in Atlas, or MongoDB Compass with the same URI.

---

## 5. Gmail API (OAuth 2.0) setup

Emails are sent **from** the Gmail account that authorises the app (`GMAIL_USER_EMAIL`). Notifications go **to** `ADMIN_EMAIL`. If `ADMIN_EMAIL` is empty, they go to the sender.

1. Go to https://console.cloud.google.com and create a project (for example, "Ellora Website").
2. **APIs & Services → Library**. Search for **Gmail API** and click **Enable**.
3. **APIs & Services → OAuth consent screen** (shown as "Google Auth Platform" in newer consoles):
   - User type **External**. Fill in the app name, support email and developer email.
   - Scopes: add `https://www.googleapis.com/auth/gmail.send` for booking emails. The CRM's Gmail inbox also needs `gmail.readonly` (see [DEPLOYMENT.md](docs/DEPLOYMENT.md#4-google-cloud-booking-emails-and-gmail-reading)).
   - **Test users:** add the Gmail address that will send the emails.
   - **Publish the app ("In production").** While the app is in *Testing* status, Google expires refresh tokens after **7 days**. Because the app uses a sensitive scope and you are its only user, it will show an "unverified app" warning during your one-time sign-in. Click *Advanced → Go to (app)*. You do not need to complete verification for your own account.
4. **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**
   - Authorised redirect URI: `http://localhost:53682/oauth2callback`
   - Copy the **Client ID** and **Client secret** into your env file as `GMAIL_CLIENT_ID` and `GMAIL_CLIENT_SECRET`.
5. Run `npm run gmail:token`, open the printed URL, sign in with the sending Gmail account and allow access. Copy the printed `GMAIL_REFRESH_TOKEN=...` into your env file.
6. Set `GMAIL_USER_EMAIL` (the account you just authorised) and `ADMIN_EMAIL`.
7. Restart `npm run dev` and submit a test booking. You should receive the admin notification, and the visitor address should receive the acknowledgement.

**Token handling:** the Google OAuth2 client exchanges the refresh token for short-lived access tokens and refreshes them automatically. If the refresh token is revoked or expires, the server logs `invalid_grant` along with instructions. Run `npm run gmail:token` again to get a new one.

**Security:** all credentials stay on the server. They are never prefixed `NEXT_PUBLIC_` and never sent to the browser. `.env` and `.env*.local` are in `.gitignore`. User input is HTML-escaped in emails and has CR/LF stripped from headers to prevent header injection.

---

## 6. Production deployment

The app is a standard Node.js Next.js app. Any Node host works.

The site runs on **Railway** as a single long-running Node server, which suits the in-memory rate limiter.

- Every push to `main` deploys automatically through GitHub Actions (`.github/workflows/deploy-railway.yml`).
- Settings are Railway service variables.

[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) covers:
- how deploys and rollbacks work;
- every variable, and which ones are secret;
- connecting Gmail, Gemini and WhatsApp;
- a go-live checklist and troubleshooting.

Hosting on a serverless platform such as Vercel would need a shared store for rate limits (for example Upstash Redis) and longer function timeouts for imports and Gmail syncs.

After you deploy, submit your sitemap (`https://yourdomain/sitemap.xml`) in Google Search Console.

---

## 7. Testing checklist

Verified during development (production build, with a temporary local MongoDB):
- [x] `tsc`, ESLint and `next build` pass with no errors
- [x] All pages return 200 (`/`, `/about`, `/services`, `/portfolio`, `/contact`, `/contact?service=…`, `/privacy`, `/terms`, `/sitemap.xml`, `/robots.txt`, `/opengraph-image`); unknown pages return 404
- [x] Profile photo loads in the About section (desktop and mobile)
- [x] Service CTA opens the modal with the matching service preselected, and focus moves into the form
- [x] Client-side validation messages appear for empty required fields
- [x] Full browser submission → saved to MongoDB with `status: "Pending"` → success screen
- [x] Server validation rejects bad input (422 with field errors); honeypot and too-fast submissions are dropped silently
- [x] Cross-origin POST → 403; non-JSON → 415; GET → 405; missing `MONGODB_URI` → generic 503
- [x] Duplicate `submissionId` → no second document; 6th request in an hour → 429
- [x] Indexes created (`submissionId` unique, `createdAt`, `status+createdAt`, `email+createdAt`)
- [x] Gmail with invalid credentials → Google rejects the OAuth call, the booking is still saved with `emailStatus: failed`, the visitor still sees success, and no error details reach the browser
- [x] Portfolio category filters work
- [x] Mobile (390 px): no horizontal overflow, mobile menu, sticky "Book" bar, scroll-to-top

**Still to verify with your real credentials:**
- [ ] Booking saved in your **Atlas** cluster
- [ ] Admin notification and visitor acknowledgement actually arrive (check spam the first time)
- [ ] WhatsApp button appears once `NEXT_PUBLIC_WHATSAPP_NUMBER` is set
- [ ] LinkedIn link in the footer opens the right profile
- [ ] Lighthouse run on the deployed site

## CRM

The private CRM lives at `/admin/crm`. There is one administrator account and no default password.

1. In the project folder, in your own terminal, run `npm run crm:setup`. It asks for your email and a password (at least 12 characters, hidden as you type). It then writes `CRM_ADMIN_EMAIL`, `CRM_ADMIN_PASSWORD_HASH`, `CRM_SESSION_SECRET` and `CRM_ENCRYPTION_KEY` to your env file. Only a scrypt hash of the password is stored.
2. Copy those four values to the Railway service variables, then redeploy.
3. Sign in at `/admin/login`.

To change the password, run `npm run crm:setup` again, then update `CRM_ADMIN_PASSWORD_HASH` on Railway.

- How to use it: [docs/CRM-GUIDE.md](docs/CRM-GUIDE.md)
- Connecting Gmail, Gemini and WhatsApp: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
- Code and tests: [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)

The tests (`npm run test:crm`) run against a separate `ellora_test` database that is deleted afterwards. A local stand-in replaces Google and Meta during the tests, so no email or WhatsApp message is ever sent.
