# Android closed-test signups

Share the [Android signup form](https://docs.google.com/forms/d/e/1FAIpQLSdT20TuugOF8F2Axs1h2ID_9IR5RMJs584phhH9FrKOma3EMA/viewform). It collects the verified Google email and one required acknowledgment that the tester uses that account on Android and agrees to stay installed and opted in for at least 14 days. The published Alpha track uses `forkit-testers@googlegroups.com`.

## Tester privacy notice (Google Form)

Because this signup form is off-app and collects verified Google email addresses in a linked Google Sheet and Google Group, keep a short notice in the form description covering:
- **Purpose:** Used to arrange access to the closed test, send installation instructions, and send one reminder if the signup is still pending after 24 hours.
- **Retention:** Addresses are kept only for the duration of the closed test and removed from the sheet and group once ForkIt launches publicly on Google Play (or sooner on request).
- **Withdrawal / deletion:** Testers can leave `forkit-testers@googlegroups.com` at any time or email `support.forkit@seanzmc.com` to have their signup row and group membership deleted.

## Add a tester

1. Submitting the form creates a **Pending** row. The confirmation directs the applicant to [join the testers group](https://groups.google.com/g/forkit-testers/about), then [open Google Play and tap **Become a tester**](https://play.google.com/apps/testing/com.seandm.forkit). Use the same Google account for both steps.
2. Once Google confirms opt-in, wait about five minutes and [install ForkIt from Google Play](https://play.google.com/store/apps/details?id=com.seandm.forkit). Keep the app installed and stay opted in for at least 14 days. Refer friends to the form and use Play Console for the aggregate opt-in count.
3. The Sheet checks membership every 15 minutes. The first positive check records **Membership confirmed** and sends the install links as a fallback. The email includes help for **Item not found** after opt-in. **Check membership and send emails** runs the same check on demand.
4. If someone needs help joining, the owner can use **ForkIt testers → Show emails to add to the group**, open the [Members page](https://groups.google.com/g/forkit-testers/members), and turn on **Directly add members**. If Google requires an invitation, the applicant must accept it.

For a manual signup, collect the Play account and the same 14-day commitment. Search **Testers** column A before entering the address. Choose **Pending** in column C if the person needs the link, or **Already testing** for a known install. A blank status pauses the row. Repeated addresses in A turn red, including differences in capitalization and surrounding spaces. Keep the original row and clear the status on any extra active copy to prevent a second email. The **Instructions** tab also explains each **ForkIt testers** menu command.

## If someone is waiting

- **Pending** means membership has yet to be confirmed. Check the address under **Members**, including whether Google sent an invitation.
- On the first check at least 24 hours after signup that confirms the person is outside the group, the script sends one reminder with the group and Play links. **Testers!G** records the send time. **Check reminder delivery** means the outcome is uncertain and automatic reminders stop for that address. The row can still receive the normal install email after joining. A hand-entered row with no requested date starts its clock on the first check that finds it outside the group.
- The owner gets a summary of overdue signups and uncertain deliveries at most once per 24 hours, only when there are items to review. Group-access failures still alert the owner once per outage.
- **Ready email sent** records when MailApp accepted the message.
- **Testers!H1** shows the group check result. A failed lookup also writes a note on affected rows and emails the owner once per outage. If automated reads fail, verify the person is on the Members page, select their row, and choose **Confirm selected members by hand**. The email goes out at once. If the group can be read and says the person is not a member, nothing is sent.
- A mail quota shortage retries automatically. **Check email delivery** means the send was interrupted or Google could not confirm it. Check with the tester. If they received the email, set the status to **Ready email sent**. If delivery failed, set it to **Pending** to reconfirm membership and send a fresh email.

## Install or update the bound Apps Script

Open the form’s response spreadsheet as the group owner. Keep the form’s **Collect email addresses** setting on **Verified** and its 14-day acknowledgement required.

1. Under **Extensions → Apps Script**, sync [Code.gs](Code.gs) and [ReadyEmail.html](ReadyEmail.html) to the bound project. The HTML file is named **ReadyEmail** in the editor. A GitHub merge does not sync the script.
2. Run **setup** in the editor and authorize Google’s Sheets, Groups, mail and trigger permissions. Setup verifies the response header and email template, creates the queue, imports any existing signups, checks group access and installs one spreadsheet submit trigger and one 15-minute clock trigger. Use the same owner account if you rerun it.
3. Reload the spreadsheet. Check **Testers!H1**, both entries in the Apps Script **Triggers** view, and **ForkIt testers → Preview the install email**.
4. For a first-install check, have a consenting new Android tester submit the form, join the group and opt in from the confirmation links, then verify **Install** appears on the phone. Check the Sheet for their signup and membership timestamps, and verify the fallback email and Play Console aggregate separately.

On an already installed workbook, run **refreshTesterTools** after syncing to update the reminder column, duplicate rule, status dropdown and instructions. This can be rerun without importing responses, sending mail or reinstalling triggers. The original **Send after** column migrates to **24h join reminder**. The generated block is **Instructions!A1:B13**. Keep personal notes below it.

Run the local regression checks with `node --test scripts/android-testers/tests/workflow.cjs`.
