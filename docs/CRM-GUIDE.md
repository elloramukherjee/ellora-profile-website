# Ellora CRM: user guide

The CRM is the private part of the website at `/admin/crm`. It keeps your contacts, leads, discovery calls, follow-ups, emails and WhatsApp chats in one place. Everything is stored in your MongoDB database. The CRM never sends an email or WhatsApp message on its own.

Sign in at **/admin/login** with the email and password you set with `npm run crm:setup`.

---

## The basics

- **Contact:** a person or business (name, email, phone, WhatsApp, company and so on).
- **Lead:** one piece of potential work for a contact (for example "Website · Menon Clinic"). It has a service, value, priority and stage. One contact can have several leads. Leads are numbered `L-0001`, `L-0002`, ….
- **Stages:** New → Contacted → Qualified → Proposal Sent → Negotiation → Won / Lost.
- **Source:** where it came from. One of Website, Gmail, WhatsApp, Excel Import or Manual Entry.
- **Timeline:** every contact has a history of everything that happened: created, notes, stage changes, follow-ups, emails, WhatsApp messages.

### Duplicates
When a contact is added from any source, the CRM first looks for an existing contact with the same email or phone/WhatsApp number. You can switch either check off in Settings. If a match is found:
- **Manual entry:** you're warned and can open the existing contact instead.
- **Website, Gmail, WhatsApp, import:** the existing contact is used, and only its **empty** details are filled in. Nothing you entered is overwritten (unless you choose "Update" in an import).

Phone numbers are compared in full international form. A number written without a country code is assumed to be Indian (+91).

---

## Screens

### Dashboard
A summary of:
- totals, this month's new contacts and leads, open pipeline value and win rate;
- follow-ups due today and overdue reminders;
- recent leads, contacts, website enquiries, emails added from Gmail, and WhatsApp messages from contacts.

Opening the dashboard also adds any website bookings that are not yet in the CRM.

### Contacts
Search by name, email, phone or company. Filter by source, status, service, tag or date, then sort.

Each contact page has four tabs:
- **Overview:** details, leads and follow-ups.
- **Timeline:** every activity.
- **Emails:** emails to and from them, once Gmail is connected.
- **WhatsApp:** their chat, with a link to reply.

Here you can also add notes, new leads and follow-ups, edit the contact, or delete it. Deleting a contact also deletes its leads, follow-ups and timeline.

**Export** downloads the filtered list as Excel or CSV.

### Leads and Pipeline
- **Leads** is a list with the same kind of filters and export.
- **Pipeline** shows open leads as columns by stage. Drag a card to change its stage.
- Marking a lead **Lost** asks for a reason. Marking it **Won** makes the contact a customer.

### Discovery calls
Every request from the website's booking form, read live from MongoDB. You can:
- change each call's status (Pending, Confirmed, Completed, Cancelled);
- open the linked contact or lead;
- delete a request (this deletes only the booking, not the contact or lead).

Each website booking automatically creates or updates a contact and a lead, plus a follow-up due within the number of days set in Settings.

### Follow-ups
Your to-do list: title, due date, priority, optional reminder, linked contact or lead.
- Reminders appear here and on the dashboard. They aren't emailed.
- Completing a follow-up records it on the timeline.
- Changing a lead's "Next follow-up" date creates or moves its follow-up.

### Inbox → Gmail (read-only)
Connect your Gmail once (see [DEPLOYMENT.md](DEPLOYMENT.md#4-google-cloud-booking-emails-and-gmail-reading)). The CRM can only **read** email. It can't send, change or delete anything in Gmail.

**What the sync does:**
- It runs when you open the page (if it has been 10 minutes or more since the last one) or when you click **Sync now**.
- The first sync reads the last 30 days; after that, only new mail.

**Where emails go:**
- **To review:** emails from people who aren't in the CRM.
- **From contacts:** emails to or from existing contacts. These are also added to each contact's Emails tab automatically.
- **Newsletters & notifications:** kept separately, with only a short preview stored.
- **Ignored:** emails you chose to ignore.

Email you sent to people outside the CRM isn't stored.

**AI sorting:** with Gemini set up, each email gets a category (Enquiry, Client, Support, Sales pitch, Job, Newsletter, Spam, Personal, Other). Real enquiries are marked **Likely lead**, with the name, phone, company, service, budget and requirement pulled out. Filter by category with **AI category**.

**On each email:**
- **Add to CRM** opens a form already filled in from the email. Check it, optionally tick **Also create a lead**, and save. If the person already exists, only their empty details are filled in.
- **Link to contact** attaches the email (and other emails from that sender) to an existing contact.
- **Ignore** / **Move back to review**.
- **Sort again** asks the AI again.
- **Show email** shows the full text. Formatting and images are removed for safety.

**Disconnect** stops the CRM's access and asks Google to withdraw it. Emails you never added to the CRM are deleted from the CRM, but they stay in Gmail. Emails in a contact's history are kept.

### Inbox → WhatsApp
Messages to your WhatsApp Business number arrive within seconds (see [DEPLOYMENT.md](DEPLOYMENT.md#6-meta-whatsapp-business-cloud-api)).

**The chat list:**
- **To review:** chats from numbers that aren't in the CRM.
- **Contacts:** chats linked to a contact.
- **Ignored**, and **All**.

**Inside a chat:**
- The AI summary and details (for unknown numbers, when Gemini is set up).
- **Add to CRM**, **Link to contact**, **Ignore chat**, **Sort again**.
  - Linking applies to the whole chat and to later messages from that number.
  - An ignored chat stays ignored when they write again, until you move it back.

**Replying:**
1. Type a reply, or click **Suggest a reply** to have the AI write a draft into the box. Edit it as needed.
2. Click **Review and send**. You see the exact text and number.
3. Click **Approve and send** to send it. Nothing is ever sent without this step.

Ticks under your reply show **Sent**, **Delivered**, **Read** or **Not delivered** (with the reason).

WhatsApp allows free-form replies only **within 24 hours** of the customer's last message. After that, the reply box explains why and is disabled. Reply from the WhatsApp Business app (with a template) or call them.

### Data → Import
Bring contacts and leads in from Excel (.xlsx, .xls) or CSV. Up to 5 MB and 5,000 rows, with column names in the first row.

1. **Upload** the file, and choose the sheet if there are several. Download the template if you're unsure of the layout.
2. **Match columns:** the CRM guesses each column (for example "Mobile No" → Phone, "Deal Value" → Lead value). Change any match. Then choose:
   - contacts only, or contacts plus a lead per row;
   - what happens to people already in the CRM: **Skip**, **Fill in missing details** (default) or **Update them**;
   - a tag for the batch.
3. **Review:** see new contacts, people already in the CRM, duplicates within the file, and rows with problems, each with its spreadsheet row number and the reason. Nothing is saved before this step.
4. **Import:** a progress bar runs while the rows are saved. Afterwards, download the **report of skipped rows** (Excel or CSV), fix them and import them again.

**Formats it understands:**
- Phone numbers keep all their digits, including leading zeros.
- Dates can be Excel dates, `2027-01-31` or `31/01/2027`.
- Values can be written like `₹1,50,000`, `1.5 lakh` or `50k`.

The **Import history** lists every import. If an import was interrupted, finish it with **Resume**. Uploaded rows are deleted from MongoDB when an import finishes, is cancelled, or is left for 24 hours.

### Reports
For a chosen period (last 30 or 90 days, this year, last 12 months, all time, or your own dates), counted by the date each lead was created:
- leads by source, service and stage;
- leads per month;
- conversion rates;
- won vs lost, with value.

**Export** downloads the figures as CSV.

### Settings
- **Account and security** summary, and the **Setup status** of every connection (encryption key, booking emails, Gmail, WhatsApp, Gemini).
- **Duplicates and follow-ups:**
  - which details count as a duplicate (email, phone);
  - the default reminder for new follow-ups;
  - how many days you have to reply to a website enquiry.
- **Website bookings:** add any earlier bookings that are not yet in the CRM.
- **Recent security activity:** sign-ins, failed sign-ins, deletions, imports, Gmail and WhatsApp actions. These entries are kept for a year.

---

## Good to know

- **Signing in:** sessions last 12 hours. After 5 wrong passwords, sign-in pauses for 15 minutes. To change your password, run `npm run crm:setup` again and update `CRM_ADMIN_PASSWORD_HASH` on Railway.
- **Nothing is sent automatically:** no emails or WhatsApp messages go out from the CRM without your explicit approval. The only automatic emails are the website's booking notification and confirmation.
- **AI is a suggestion:** check the AI's details before saving. It can be wrong, and it never acts on its own.
- **Your data:** contacts and leads can be exported to Excel at any time. Deleting a contact deletes its leads, follow-ups and timeline.
