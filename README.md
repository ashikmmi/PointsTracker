# Points Tracker (v2) – Google Sheet + Apps Script + GitHub Pages

```
Phones / PC ──► GitHub Pages (static pages)  ──HTTPS──►  Apps Script Web app (Code.gs)  ◄──►  Your Google Sheet
                no data, no passwords in the pages             checks password, role, writes the ledger        (private)
```

GitHub Pages can only host static files, so the data lives in **your private Google Sheet** and the small **Apps Script** program is the secure API in front of it. Nothing secret is stored in the repository.

## 1. The workbook (`POINTS_Tracker.xlsx`) – how it works
The **TRANS** sheet is the ledger and the single source of truth. The month cells on POINTS/BM and "Paid" on MANDALAM are formulas that read TRANS, so the app **only ever adds rows to TRANS** and never overwrites a formula.

| Sheet | Required columns (keep these headings) | Notes |
|---|---|---|
| **POINTS**, **BM** | Member Name, MOBILE, Points, Jan…Dec, Pending LY, Collected LY | Jan–Dec are `SUMIFS` formulas. *Pending LY* is typed by you at year end. |
| **TRANS** | Sl.No, Date, Mobile, Month, Type, Credit (Incoming), Debit (Outgoing), Balance (In-hand), Remarks | Balance is a formula (never written). Formulas cover **rows 2–500**. |
| **MANDALAM** | Month, Due, Paid, Balance | Due = 650 per month (edit in the sheet). |
| **PINS** | MOBILE, NAME, ROLE (and optional WHATSAPP); HASH and SETUP are added automatically | ROLE = `Admin` or `Member`. Passwords are stored only as salted hashes (HASH). An old PIN column, if present, is converted and emptied by **setup**. |
| **AUDIT** | created by `setup` | who changed what and when |

Transaction **Type** values written by the app: `Point`, `BM`, `Mandalam` (always debit), `Others IN` (credit), `Others OUT` (debit). Credits = Points, BM, Others IN. Debits = Mandalam, Others OUT.

Rules that keep the sheet healthy
- Add new members by copying a row in POINTS/BM (formulas included), then use **Add missing users** on the Users/Admin page (or simply add them on the **Members** page).
- Never leave an empty row in the middle of TRANS (the running balance would break). The app always appends in order, and **Void** keeps the row with amount 0.
- TRANS holds 499 entries. The Home page shows rows used; before it fills, extend the formulas in POINTS/BM/MANDALAM/TRANS to more rows.
- New year: change `YEAR` in Code.gs, start a new workbook copy (or move old TRANS rows to an archive sheet), and put unpaid balances into *Pending LY*.

## 2. Set up the backend (about 10 minutes)
1. Upload `POINTS_Tracker.xlsx` to Google Drive → **Open with Google Sheets** → **File → Save as Google Sheets**. Use the new Sheets copy (the title bar must not show ".xlsx"). The original Excel file is never touched.
2. **Extensions → Apps Script.** Paste all of `apps-script/Code.gs`, **Save**.
   Optional but recommended: Project Settings (gear) → tick **Show "appsscript.json" manifest file** → open it and paste `apps-script/appsscript.json` (sets Riyadh time zone and "Anyone" access for the Web app).
3. Editor → choose **setup** → **Run** → **Review permissions → Advanced → Go to project → Allow** (normal for your own script). It checks the workbook, creates AUDIT, converts any old plain PINs into encrypted passwords, and creates the secret key used for hashing.
4. **Deploy → New deployment → ⚙ Web app** → *Execute as:* **Me** → *Who has access:* **Anyone** → **Deploy** → copy the **Web app URL** (ends with `/exec`).
   Check it: open that URL in a browser tab – you should see `{"ok":true,"message":"Points Tracker API v2 is running"}`.
5. After any later change to Code.gs: **Deploy → Manage deployments → Edit → Version: New version → Deploy**.

"Failed to fetch / did not return data" almost always means: access is not *Anyone*, the URL ends in `/dev`, or a new version was not deployed.

## 3. Publish the pages on GitHub Pages
1. Open `config.js`, paste the Web app URL into `API_URL`. Set `COUNTRY_CODE` if your members are not Saudi (966).
2. Create a GitHub repo and upload **all files and the `fonts` folder** (not the `apps-script` folder – it is only for pasting into Google).
3. Repo **Settings → Pages → Deploy from a branch → main / (root)**.
4. Open `https://<you>.github.io/<repo>/` and log in with your mobile number and password (see below for how users get one).

## 4. Using the site
- **Login:** mobile number + password. After 5 wrong passwords for one number, that number is paused for 10 minutes (other users are not affected).
- **Member:** Home (balances, paid/unpaid months, recent transactions, WhatsApp to self), Points, BM and Transactions – their own data only.
- **Admin:** everything, plus
  - **Points / BM → Add:** pick member, tick months (or leave empty to fill the earliest pending months), amount fills automatically and can be edited; one TRANS row per month is written. *Last year* appears while Pending LY is unpaid.
  - **Transactions → Add:** Mandalam (debit, by month), Others In, Others Out (description required). Filter by member, month, type, direction. **Edit** and **Void** need a reason and are logged.
  - **Users / Admin:** see each user's password status, send a reset link, audit trail.
- Duplicate protection: the same request cannot be saved twice (double-click/retry safe), and an identical entry (same date, member, type, month, amount) asks for confirmation.

## 5. WhatsApp
Next to every member there is a **WhatsApp** button. It builds a message (name, Points and BM balance, paid months, pending months, latest transaction, date/time), URL-encodes it and opens
`https://wa.me/<international-number>?text=<encoded message>`.
WhatsApp opens with the text filled in and **you must press Send** – the site cannot send silently. Numbers are taken from PINS → MOBILE (or an optional WHATSAPP column); 05xxxxxxxx / 5xxxxxxxx become `966…`.

## 6. Backups
Google Sheets keeps **File → Version history**. For automatic nightly copies add the optional `apps-script/Backup.gs` as a second file and run `installBackupTrigger()` once (asks for Drive permission; keeps 14 copies).

## 7. Security notes and limitations
- Passwords, mobile numbers and balances are never in the pages' source; they come from the API only after login. Sessions are held server-side (6 hours) and the browser keeps the token only for that tab (sessionStorage); Logout ends it.
- Members can only read their own rows; every admin action is checked on the server (not just hidden in the menu).
- Passwords are hashed (HMAC-SHA256, 1000 rounds, per-user salt, plus a secret key kept in Script properties, not in the sheet). Nobody, including the admin, can read a password. Use 8+ characters for admins.
- The Web app URL is visible in `config.js`; that is normal – it only answers valid logins.
- Don't share the Google Sheet itself with members. Keep the Sheet owner's Google account secure (2-step verification).
- Remarks are saved as plain text (no formula injection). Amounts are validated on the server.
- Apps Script limits: about 30 simultaneous requests and daily quotas – more than enough for a few dozen members. Writes are serialized with a lock so two admins cannot corrupt the ledger.


## Members master screen (admin)
Open **Members** in the top menu (`members.html`). Add a new member with name, mobile number, **Points per month**, **BM per month**, optional separate WhatsApp number and role. A new row is added to the POINTS / BM sheets (formulas copied, Total row extended) and a one-time password-setup link is created, with a button to send it on WhatsApp. **Edit** changes name, monthly amounts, WhatsApp number or role (the mobile number is fixed, because the ledger is linked to it). After updating Code.gs: Deploy > Manage deployments > New version.

## WhatsApp message
Every balance message ends with the remark stored in `config.js` as `WA_REMARK` (exactly: உங்களுடைய சந்தாக்கள் மற்றும் நன்கொடைகளை தாராளமாக தொடர்ந்து வழங்கி நிர்வாகம் சிரமமின்றி நடைபெற உதவி செய்யுங்கள்.). Change it there if you ever need different wording.

## Viewing the site (GitHub Pages)
1. Put these at the **root** of the repository: index.html, points.html, bm.html, transactions.html, members.html, admin.html, app.js, config.js, style.css and the fonts folder.
2. Repo **Settings > Pages > Build and deployment > Deploy from a branch > main / (root) > Save**.
3. After about a minute open `https://<your-github-username>.github.io/<repo-name>/`. Hard refresh (Ctrl+F5) after each upload.
Opening the file from GitHub's "raw" view or the code view shows only text; use the github.io address.


## Passwords: new users and "forgot password"
1. **New member:** add on the **Members** page. A one-time link appears (valid 72 hours). Press **Send on WhatsApp**, then Send in WhatsApp.
2. The member opens the link (`set-password.html`), types a password twice and saves. Then they log in with mobile number + password.
3. **Forgot password:** Users / Admin page, **Send reset link** for that person. The old password keeps working until the new one is saved.
4. The link works once. Only a hash of it is stored, and it is never written to the audit trail.
5. **Upgrading from the PIN version:** paste the new Code.gs, run **setup** (existing PINs become encrypted passwords, so current users log in with mobile + their old PIN; send reset links to anyone who should choose a new one), then Deploy > Manage deployments > New version. Upload all pages again, including `set-password.html`.

## Balance is "as of today"
The balance to give counts only the months that have started: on 1 Jan it is January, on 1 Feb it is Jan + Feb, and so on (e.g. 10 per month → 10, then 20). Months still to come are not included, and nothing is due before 1 Jan of the year in `YEAR`. Payments made in advance reduce future balances (shown as advance). Last year's pending is added on top. The WhatsApp message shows this same balance, the overdue months and the Tamil remark, not the full year. The date used is the Apps Script time zone (Asia/Riyadh). Update `Code.gs` and `app.js`, then Deploy > Manage deployments > New version.
