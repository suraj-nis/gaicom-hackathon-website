# Live Google Sheet backup

A Google Sheet that copies every judge's scores from the site every 5 minutes, so there's a second copy if the site or database has a problem. It only **reads** from the site; nothing in the Sheet can change scores.

| Tab | What's in it |
| --- | --- |
| **Rankings** | Each team's rank, how many judges scored it, average total (out of 25) and average for each rubric part, by division. |
| **Scores** | One row per judge per team: all 5 part scores, total, the judge's comments, and when it was last submitted or edited. Rewritten every sync. |
| **History** | A permanent log. A line is added whenever a score is **new**, **edited** (with the previous total) or **deleted on the site**. Never overwritten, so it keeps old versions. |

## Setup (about 3 minutes, once)

Use the Google account that owns the Firebase project (suraj.nistala2@gmail.com). The script reads the database as that account.

1. Go to [sheets.new](https://sheets.new) and name the sheet **GAICOM Hackathon 2026 – Score backup**.
2. **Extensions → Apps Script**.
3. In the Apps Script editor, click **⚙️ Project Settings** (left bar) and tick **Show "appsscript.json" manifest file in editor**.
4. Back in **Editor** (`< >` in the left bar):
   - Open `appsscript.json`, replace everything with the contents of [`appsscript.json`](appsscript.json).
   - Open `Code.gs`, replace everything with the contents of [`Code.gs`](Code.gs).
   - Click 💾 **Save**.
5. In the function dropdown at the top pick **setup**, then click **▶ Run**.
6. Google asks for permission: **Review permissions** → pick your account → **Advanced** → **Go to (project name) (unsafe)** → **Allow**. ("Unsafe" just means Google hasn't reviewed a script you wrote yourself.)
7. Go back to the Sheet. You'll see the three tabs filled in, and a **GAICOM backup** menu (reload the Sheet if it's not there yet).

That's it. It syncs every 5 minutes on its own, even with the Sheet closed, and **turns itself off at the end of Monday, Dec 7** (`STOP_AT` at the top of `Code.gs`; change it and run **setup** again to extend). **Sync now** still works after that.

## Using it

- **GAICOM backup → Sync now** pulls the latest scores right away (do this right before announcing winners).
- **Stop automatic sync** / **Turn on automatic sync** pause and resume it. It also stops by itself after `STOP_AT`.
- It's free: Google Sheets and Apps Script cost nothing on a regular Google account.
- Share the Sheet with gaicomnj@gmail.com (Share button) so GAICOM has it too. Give **Viewer** access unless they need to edit.
- Don't type into the **Scores** or **Rankings** tabs; each sync rewrites them. **History** is only ever added to.

## Limits

Free Google accounts get 90 minutes a day of automatic script run time. One sync takes a few seconds, so every 5 minutes uses roughly 15–20 minutes a day. If you want it faster, change `SYNC_EVERY_MINUTES` to `1` in `Code.gs`, save, and run **setup** again, but only during judging, since that uses most of the daily allowance.

## If it doesn't work

- **"Couldn't read teams (403) … has not been used in project …"**: the script's hidden Google Cloud project can't call the database. In Apps Script, **⚙️ Project Settings → Google Cloud Platform (GCP) Project → Change project**, enter the Firebase project's **number** (Firebase console → ⚙️ Project settings → *Project number*), then run **setup** again. If it asks you to set up an OAuth consent screen first, follow its link, choose **External**, fill in just the app name and your email, and save.
- **"Couldn't read … (403) PERMISSION_DENIED"**: you're signed in to Apps Script with an account that isn't on the Firebase project. Use suraj.nistala2@gmail.com, or add your account in Firebase console → Project settings → **Users and permissions**.
- **A new rubric part doesn't show up**: update `RUBRIC` at the top of `Code.gs` to match `RUBRIC` in `public/index.html`.
