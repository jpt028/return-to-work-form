# Return to Work Form - GitHub Pages + Google Sheets

A mobile-friendly Return to Work Form based on the supplied PDF template.
Staff receive a personal link, complete the form, draw their signature, attach a
medical certificate if needed, and submit it to the supervisor. The admin page
handles the roster, personal links, review, supervisor signature, PDF export,
saving the filled form, and printing.

## One admin login for both forms

Both applications now share a small portal:

- Portal: `https://jpt028.github.io/`
- Explanation Letter admin: `https://jpt028.github.io/explanation-letter/admin.html`
- Return to Work admin: `https://jpt028.github.io/return-to-work-form/admin.html`

Enter the admin password once on the portal, then open either admin page without
typing it again. The portal stores the password in this browser tab's
`sessionStorage`, so the session ends when the tab is closed or when **Log out**
is clicked.

For this to work, set the **same** `ADMIN_PASSWORD` in both Apps Script projects
(the Explanation Letter backend and this Return to Work backend). The portal is a
convenience layer only; each admin page still authenticates with its own Google
Apps Script backend.

Set the password as a **Script Property**, not in the code: in the Apps Script
editor open **Project Settings > Script properties > Add script property**, name
it `ADMIN_PASSWORD`, and give it your password. The script reads that property
first and only falls back to the `ADMIN_PASSWORD` line in the code, so pasting a
new copy of `Code.gs` never resets your password. If neither is set (the code
still says `CHANGE_THIS_PASSWORD`), the script refuses every admin request
instead of accepting the placeholder.

## Files

- `index.html` - the fillable form staff open with their personal link.
- `admin.html` - password-protected page for roster, links, submissions, review,
  supervisor signing, saving the filled form, PDF export, and printing.
- `config.js` - contains the Google Apps Script Web App URL.
- `apps-script/Code.gs` - backend that stores the roster and submissions in a
  Google Sheet, and stores medical certificates in Google Drive.
- `apps-script/appsscript.json` - optional Apps Script manifest.
- `xlsx.full.min.js` - Excel reader used by the admin page.
- `html2canvas.min.js`, `jspdf.umd.min.js` - PDF export libraries.
- `styles.css` - shared form and admin styling.
- `form-common.js` - shared signature pad, date formatting, HTML/PDF helpers.
- `assets/logo.png` - company logo taken from the supplied PDF.
- `sample-roster.csv` - example roster file.

## Setup (one time)

### 1. Google Sheet + Apps Script

1. Create a blank Google Sheet.
2. In the Sheet, open **Extensions > Apps Script**.
3. Replace the default code with `apps-script/Code.gs`.
4. Set the admin password: open **Project Settings > Script properties** and add
   `ADMIN_PASSWORD` with your password as the value. Do this instead of editing
   the code, because pasting a new `Code.gs` overwrites the constant. Both the
   Return to Work and Explanation Letter projects must use the same password.
5. Click **Deploy > New deployment**.
   - Type: **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
6. Authorize the script when prompted. The script needs access to the Sheet and
   Google Drive so it can save medical certificates. If Drive is not authorized,
   select `getUploadFolder` in the Apps Script toolbar once and click **Run**,
   then allow access. After changing the code, open **Deploy > Manage
   deployments**, edit the existing deployment, choose **New version**, and
   deploy again so the web app picks up the new code and scopes.
7. Copy the Web App URL (it ends in `/exec`).

After updating `Code.gs`, always create a **New version** in **Manage
deployments**. The `ADMIN_PASSWORD` script property survives code changes; if the
admin page reports that the password is not configured, set it again in
**Project Settings > Script properties**. The date-range columns (`Date of
Absence End` and `Number of Days`) are added automatically to existing `Submissions`
sheets the next time
the script runs. Until the new backend version is deployed, the frontend packs
the start date, end date, and day count into the existing **Date of Absence**
cell, and the admin page still displays the full range correctly.

The first submission or roster upload creates these sheets automatically:

- `Submissions` - every submitted form.
- `Roster` - Staff No., Name, Shift, Link ID, Uploaded At.
- `Settings` - reserved for future settings.

Medical certificates are saved in a Drive folder named
`Return to Work Medical Certificates`. The folder is created automatically.
Each uploaded file is shared as "anyone with the link can view" so the admin can
open it from the submissions table and the saved PDF.

### 2. Configure the site

1. Open `config.js`.
2. Replace `PASTE_APPS_SCRIPT_EXEC_URL_HERE` with your `/exec` URL.
3. Commit and push.

### 3. GitHub Pages

1. Create a repository such as `jpt028/return-to-work-form`.
2. Push this folder to the `main` branch.
3. Go to **Settings > Pages**.
4. Source: **Deploy from a branch**, branch `main`, folder `/root`.
5. Save and wait for the site to build.

Live links after deployment:

- Staff form: `https://jpt028.github.io/return-to-work-form/`
- Admin page: `https://jpt028.github.io/return-to-work-form/admin.html`
- Latest staff form: `https://jpt028.github.io/return-to-work-form/?v=20261203d`
- Latest admin page: `https://jpt028.github.io/return-to-work-form/admin.html?v=20261203d`

Use the cache-busted links after an update. The admin page also shows its
version number near the top.

## Workflow

### 1. Upload the staff roster

1. Open the admin page.
2. Enter the admin password and click **Load submissions**. (The roster loads at
   the same time.)
3. Choose an Excel file (`.xlsx`, `.xls`) or CSV with columns:
   - `Staff No.`
   - `Staff Name` (or `Name`)
   - `Shift`

   For example, the supplied `Staff List.xlsx` can be uploaded directly. The
   first row may be a header. Extra columns are ignored. If no header is
   found, the first three columns are treated as Staff No., Name, Shift.
4. Click **Upload roster**. Re-uploading keeps the existing personal Link IDs
   for matching Staff No. values, so links already sent to staff keep working.

### 2. Create personal links

1. Type the staff numbers that should receive a form, one per line, in
   **Staff numbers**.
2. Click **Create personal links**. A form is created for each staff number.
   Staff numbers that are not in the roster are still created so they can fill
   in their own name and shift.
3. For each staff member, use:
   - **Copy** - copies the personal link.
   - **WhatsApp** - opens WhatsApp with a ready-to-send message, the link, and
     the Data Privacy Notice.
   - **Open** - opens the personal link.
   - **Delete** - removes the staff member from the roster and disables their
     personal link.
4. Use **Find staff** to filter the roster by staff number, name, or shift.

Example personal link:

`https://jpt028.github.io/return-to-work-form/index.html?sid=...&v=20261203d`

### 3. Staff complete the form

- **Date** uses a date picker.
- **Date of Absence** has **Date 1 (start)** and **Date 2 (end)** date pickers.
  The **Equivalent number of days** is calculated automatically and includes
  both the start and end dates. Dates are displayed as `dd mmm yy`
  (for example, `01 Dec 26`) on the saved form, printed form, PDF, and admin
  review.
- **Staff No.**, **Name**, and **Shift** are filled from the roster. If a roster
  entry is missing a name or shift, the staff member can type it.
- **Staff notified before the start of shift** is not shown to staff. It is
  visible to the admin during review and appears only in forms printed or saved
  by the admin.
- **Medical certificate provided**: tick YES, MC ATTACHED, or NO.
- YES and MC ATTACHED require a JPEG, PNG, or PDF medical certificate (up to
  7 MB). Once a file is attached, MC ATTACHED is marked automatically.
- NO allows submission without a file, with a prominent reminder that the
  absence may be treated as absenteeism and that the staff member should inform
  their supervisor about the other options.
- **Name of clinic/hospital** is a typed text field.
- **Staff explanation** grows as the staff member types.
- The staff signature box is required and accepts finger or mouse drawing.
- The **Data Privacy Notice** is shown before the submit button. Staff must tick
  **I have read and understood the Data Privacy Notice** before the form can be
  submitted.
- Staff never see the supervisor comments or supervisor signature fields.
- If anything is missing, a large **NOT SUBMITTED** dialog explains exactly
  what is needed. Staff tap **Submit to Supervisor** once; duplicate taps are
  blocked while the form is submitting.

### 4. Review, sign, save, and print

1. On the admin page, click **Refresh submissions** or **Refresh all**. The
   **Submissions** panel is shown above the roster, and the newest submission is
   always shown at the top.
2. Click **Review / Sign** on a submission.
3. Check the submitted details and the medical certificate link.
4. Select **YES** or **NO** for **Staff notified of absence before the start of
   shift**. This answer is required before saving, printing, or creating a PDF.
5. Type **Comments (supervisor)**.
6. Draw the supervisor signature with finger or mouse. The supervisor signature
   is required before saving, printing, or creating a PDF.
7. To remove a previously saved signature, click **Remove saved signature**
   before saving.
8. Use:
   - **Save review** - saves comments and signature to the Sheet and shows a
     **SAVED** confirmation.
   - **Save filled form** - saves the review and downloads a self-contained HTML
     file with the completed form.
   - **Save as PDF** - saves the review and downloads an A4 PDF.
   - **Print** - saves the review and opens the browser print dialog. The form
     is scaled to fit one A4 page.
9. In the submissions table, use **Print MC** below **View MC** to print the
   medical certificate, or **Print RTW form** below **Review / Sign** to print
   the completed form directly.
10. If a staff member submitted more than once, click **Delete** on the duplicate
    row, or use **Delete duplicates**. Duplicates are detected by the same Staff
    No., Date, and absence date range; the newest submission is kept.

## File names

Saved files use this pattern:

`Name_StaffNo._return_to_work_form.pdf`

Example:

`Juan_Carlos_12345_return_to_work_form.pdf`

## Mobile admin use

`admin.html` works on a phone:

- Large touch-friendly buttons.
- Tables scroll sideways.
- The comments field expands while typing.
- The supervisor signature pad accepts finger input.
- The review page scrolls to the editor when **Review / Sign** is tapped.

## A4 output

- The explanation and supervisor comments fields grow while typing.
- Before printing or PDF export, the form switches to fixed A4-sized boxes and
  reduces the text size if needed so the whole form fits on one A4 page.
- Signature pads redraw each stroke once with a fixed 2.4 px line width, round
  caps, and round joins, so line thickness stays even.
- Signatures are captured as images with their aspect ratio preserved.

## Notes

- The admin password lives only in `apps-script/Code.gs`. The browser stores it
  only for the current tab while you use the shared portal. Without that portal
  session, a full browser refresh returns to the login screen.
- Deleting a submission removes its row from the Sheet. A medical certificate
  that was already uploaded stays in the `Return to Work Medical Certificates`
  Drive folder, so delete unneeded files there as well.
- If the admin page says the backend is unreachable, check `config.js` and make
  sure the Apps Script deployment is set to **Anyone**.
- If an uploaded medical certificate does not appear, check that the Apps Script
  was authorized for Google Drive and that the file is under 7 MB.
- Google Apps Script Web Apps do not return a normal response to the browser's
  `no-cors` POST, so the page cannot read the JSON result directly. After the
  POST, the page asks the backend to confirm that the new submission ID exists
  and only then shows **Submitted**. If confirmation fails, staff see an error
  and can retry. If the medical certificate upload failed on the server, the
  form is still saved and staff are told to send the file to the supervisor.
