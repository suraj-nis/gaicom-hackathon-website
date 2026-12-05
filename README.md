# GAICOM Hackathon 2026 · Judging

Live scoring for the GAICOM hackathon. Judges score teams on their phones, organizers watch a live leaderboard, and the rules guarantee every judge ranks every team differently, so there's always a clear 1st, 2nd, 3rd.

**Live site:** https://gaicom-judging.web.app

**One link for everyone:** https://gaicom-judging.web.app. The first screen asks *judge or organizer*, and judges then pick **Middle School** or **High School**.

Direct links if you want to skip the first screens: [organizers](https://gaicom-judging.web.app/#admin) · [middle school judges](https://gaicom-judging.web.app/#judge-ms) · [high school judges](https://gaicom-judging.web.app/#judge-hs)

---

## How it works

### Judges
1. Open the link → **I'm a judge** → **Middle School** or **High School**.
2. Tap their name. Their email is shown next to it. (Name missing? The page links to the other panel.)
3. Sign in with that email: **Sign in with Google**, or **Email me a sign-in link** for non-Google emails.
4. Score each criterion from **1.0 to 5.0 with one decimal** (slider, whole-number buttons, or − / + for tenths). **Show rubric** under any part (hidden by default) shows what the current score means, updating live, plus all 5 levels; tapping a level sets that score. Then submit.
   - **Judging rubric** (team list) / **Full rubric** (score sheet) opens the whole rubric on any screen. Organizers have a **Rubric** button on the Leaderboard.
   - Below the 5 parts there's one optional **Feedback for this team** box (up to 1,000 characters). It's saved with the score and only organizers see it. While the judge is typing, the floating total bar hides so the phone keyboard can't push it around.
   - Unsent scores and feedback are saved **on the judge's phone** as they work. If the page reloads or the browser closes before they press Submit, reopening the site brings them back to that team with their work restored (a banner offers **Discard**). Teams with unsent work show **Not submitted** in the team list. Submitting, or leaving with **Leave**, clears it.
5. They can **edit** a score later, as long as scoring is still open. Feedback can be edited the same way.

**No ties:** a judge can't give two teams the same total. If they try, the site blocks it and says which team already has that total. This is enforced by the database rules, not just the page, so it can't be bypassed.

Signed in with the wrong account? **Not you? Sign out** is at the top of the page.

### Organizers
Open the link → **I'm an organizer**, then sign in with an approved Google account (see [Admins](#admins)).

| Tab | What it does |
|---|---|
| **Check-in** | Front-desk check-in, team by team with each participant. Tap a name to check them in (tap again to undo), **All** checks in a whole team. Teams with nobody here turn red and are listed at the top once check-in starts. Search, filters (Nobody here / Partial / Full), **Edit roster** to add/rename/remove participants, and **Download attendance** (CSV file; opens in Google Sheets or Excel, e.g. for awards). |
| **Leaderboard** | Three sub-tabs per division. **Ranking**: live ranking (average of judges' totals), each judge's total, and a **Still scoring** list; when scoring is closed, a **Final results** card shows the top 3 with the members who checked in. **Scores**: every judge's score for every criterion, team by team, with averages, plus a **Judges' feedback** section under each team showing each judge's written reasons. On **Ranking** and **Scores**, each team's score has a **Feedback** button that opens every judge's feedback for that team. **Awards**: the top 3 teams in each rubric criterion (for prizes like "Most creative"), with ties flagged. **×** deletes a score so a judge can redo it. |
| **Teams** | Add, rename, remove teams per division. **Load 2026 team names** adds this year's 13 teams. |
| **Judges** | Add judges with **name + email** to the Middle School or High School panel. |
| **Links & settings** | Copy the site link, **add/remove admins**, and **Close scoring** when judging ends (nobody can submit or edit after that). |

> **Heads-up:** each judge's totals are unique, but the **average** across several judges can still tie. The leaderboard flags this in red; break it by discussion, or delete one judge's score so they re-score.

---

## Event-day checklist

- [ ] Rosters correct (Check-in → Edit roster)
- [ ] Rubric is final (it lives in the code: `RUBRIC` near the top of `public/index.html`)
- [ ] All judges added with the right email and panel (Judges tab)
- [ ] The link posted in the judges' group chat
- [ ] Ask judges to sign in **before** presentations start
- [ ] Google Sheet backup is on (open it and check **Last synced** is recent)
- [ ] Remove judges who won't be scoring (they make the leaderboard look unfinished)
- [ ] No-show teams: remove them in Teams before judging starts
- [ ] After the last team: check **Still scoring** is empty, then **Close scoring** (Links & settings)
- [ ] **GAICOM backup → Sync now** in the Sheet, and check it matches the site
- [ ] Read winners and present members from **Final results**; Download attendance for certificates

---

## Backup: live Google Sheet

A Google Apps Script copies every score, piece of feedback and edit into a Google Sheet every 5 minutes (Rankings, Scores, and a History log that keeps old versions), so there's a second copy if the site goes down. It's free, only reads from the site, and turns its timer off by itself at the end of Monday, Dec 7 (`STOP_AT` in `sheets-backup/Code.gs`). One-time setup: [`sheets-backup/README.md`](sheets-backup/README.md). Sync it again with **GAICOM backup → Sync now** before announcing winners.

## Tech

- **Frontend:** one static file, `public/index.html` (vanilla JS, no build step)
- **Database:** Cloud Firestore with real-time listeners
- **Auth:** Firebase Auth (Google for admins and judges, email link for non-Google judges; anonymous only to view the name list)
- **Hosting:** Firebase Hosting
- **Security:** `firestore.rules` enforces who can do what (below)

```
public/index.html   the whole app (admin + judge views, routed by #hash)
firestore.rules     database security rules
firebase.json       Firebase Hosting + Firestore config
.firebaserc         project id (gaicom-judging)
```

### Data model (Firestore)

| Collection | Contents |
|---|---|
| `config/main` | `locked` (scoring closed). The rubric itself is in the code (`RUBRIC` in `public/index.html`), not the database. |
| `teams/{id}` | `name`, `division` (`MS`/`HS`) |
| `judges/{id}` | `name`, `email`, `emailKey`, `division` |
| `scores/{judgeId__teamId}` | per-criterion `scores`, optional `comments.overall` (one comment per judge per team; older per-part comments are kept under the part's id), `total`, `totalKey` |
| `locks/{judgeId__totalKey}` | reserves a total for one team, so no two teams share it |
| `admins/{emailKey}` | extra admins added from the dashboard |
| `participants/{id}` | student name, team, check-in status/time (organizers only; names are never in the code) |

### Security rules, in plain English
- Only admins can change teams, judges, check-ins and settings, or delete scores. (The rubric lives in the code, so changing it means a code change.)
- A judge can only write scores as themselves, only while signed in with the email the admin entered, and only for teams in their own panel.
- Every score needs a matching "lock" for its total, and a lock can only exist once per judge per total. **That's what makes ties impossible.**
- Nobody can write once scoring is closed.
- Judges can only read their own scores; only admins see the leaderboard.

### Admins
- **Owners** (permanent, set in `firestore.rules` → `isOwner()`): `surajnistala2@gmail.com`, `gaicomnj@gmail.com`.
- **Everyone else:** any admin can add or remove admins in **Links & settings → Admins**. The person signs in with Google using that email and gets the dashboard. Gmail dots and capitals are ignored.

---

## Deploying

**Site changes** (`public/`): pushing to `main` deploys automatically via GitHub Actions (set up with `firebase init hosting:github`), usually live within a minute. Pull requests get their own preview link first, so for changes from collaborators: work on a branch → open a PR → check the preview → merge.

`firestore.rules` is **not** deployed automatically; publish it with the command below or in the Firebase console. `sheets-backup/` is not part of the site; it's pasted into the Google Sheet's Apps Script (see its README).

**Manual deploy** (site + rules):
```bash
npx -y firebase-tools@latest deploy --project gaicom-judging
```

**Rules only:**
```bash
npx -y firebase-tools@latest deploy --only firestore:rules --project gaicom-judging
```
(or paste `firestore.rules` into Firebase console → Firestore → Rules → Publish)

---

## About the Firebase API key in `index.html`

GitHub's secret scanner flags the `apiKey` in `public/index.html`. **This is expected and safe.** A Firebase web API key is a public identifier that every Firebase website ships to the browser; it doesn't grant access to data. Access is controlled by `firestore.rules`. The key is also restricted in Google Cloud to only work from `gaicom-judging.web.app` and `gaicom-judging.firebaseapp.com`. You can close the GitHub alert as *"Used in tests / false positive"*.

**Never commit:** service-account JSON files, `.env` files, or anything from `firebase login`. `.gitignore` already blocks the common ones. The GitHub Actions deploy key lives in the repo's **Settings → Secrets**, not in the code.

---

## Costs and limits (free Spark plan)

No credit card and no expiry: the database was created in production mode, so there's no 30-day test-mode cutoff. Daily free limits are far above what one hackathon uses:

- Firestore: 50K reads / 20K writes / 20K deletes per day, 1 GiB stored
- Hosting: 10 GB stored, ~360 MB/day transfer
- **Email sign-in links:** Firebase caps how many it sends per day on the free plan. Have judges use **Sign in with Google** whenever their email is a Google account.

If a limit is ever hit, the site pauses until the next day (midnight Pacific). Nothing is charged.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Judge sees "That email isn't on the judge list" | They signed in with a different account. **Not you? Sign out** → sign in with the email next to their name, or fix the email in the Judges tab (remove and re-add). |
| Judge on the wrong panel | Judges tab → **Move to MS/HS** (only before they've scored). |
| Judge on both panels | Add them in **both** divisions with the same email. They sign in once and switch panels from their team list; each panel keeps its own scores and no-tie rule. |
| Admin sees "isn't on the organizer list" | Add their email in **Links & settings → Admins** (they must sign in with Google using exactly that account). |
| Google sign-in doesn't finish | Try again (it opens Google's page, then comes back). If it keeps failing, use **Email me a sign-in link**. |
| Sign-in link email didn't arrive | Check spam; it comes from `noreply@gaicom-judging.firebaseapp.com`. |
| Need to wipe everything after the event | Remove judges (deletes their scores) and teams in the admin tabs, or delete collections in the Firebase console. |
