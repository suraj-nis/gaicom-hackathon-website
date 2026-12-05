/**
 * GAICOM Hackathon 2026: live Google Sheet backup of every judge's scores.
 *
 * Every few minutes this copies all scores from the judging site's database
 * (Firestore project "gaicom-judging") into this spreadsheet:
 *   - Rankings: each team's average total and per-part averages, by division
 *   - Scores:   one row per judge per team, with every part's score and comment
 *   - History:  a log line whenever a score is added, edited or deleted
 * It only reads from the site. Nothing here can change or delete scores.
 *
 * Setup: see sheets-backup/README.md. Run setup() once from the editor.
 */

const PROJECT = 'gaicom-judging';
const TZ = 'America/New_York';
const SYNC_EVERY_MINUTES = 5; // Apps Script allows 1, 5, 10, 15 or 30
// Automatic sync turns itself off after this time (end of Monday Dec 7, New York time).
// Change it and run setup again to extend. "Sync now" in the menu still works after it stops.
const STOP_AT = new Date('2026-12-08T00:00:00-05:00');
// Must match RUBRIC in public/index.html
const RUBRIC = [
  { id: 'impact', name: 'Problem & Impact' },
  { id: 'creativity', name: 'Creativity & Originality' },
  { id: 'ux', name: 'User Experience' },
  { id: 'teamwork', name: 'Teamwork & Learning' },
  { id: 'presentation', name: 'Presentation & Demo' },
];
const DIV = { MS: 'Middle School', HS: 'High School' };
// the judge's comment on a team (plus any older per-part comments) as one text
const commentText_ = s => [s.comments.overall || '', ...RUBRIC.filter(c => s.comments[c.id]).map(c => `${c.name}: ${s.comments[c.id]}`)]
  .filter(Boolean).join('\n');

/** Run once: makes the tabs, does a first sync, and starts the timer. */
function setup() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  if (new Date() >= STOP_AT) { sync(); SpreadsheetApp.getActive().toast('Synced once. Automatic sync is past its stop date (STOP_AT in Code.gs).', 'GAICOM backup', 10); return; }
  ScriptApp.newTrigger('sync').timeBased().everyMinutes(SYNC_EVERY_MINUTES).create();
  sync();
  SpreadsheetApp.getActive().toast(`Backup is on. It syncs every ${SYNC_EVERY_MINUTES} minutes until ${Utilities.formatDate(STOP_AT, TZ, 'EEE MMM d, h:mm a')}.`, 'GAICOM backup', 8);
}

/** Stops the automatic sync (the sheet keeps its data). */
function stopSync() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  SpreadsheetApp.getActive().toast('Automatic sync stopped.', 'GAICOM backup', 8);
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('GAICOM backup')
    .addItem('Sync now', 'sync')
    .addItem('Turn on automatic sync', 'setup')
    .addItem('Stop automatic sync', 'stopSync')
    .addToUi();
}

function sync(e) {
  // a timed run after the stop date: do one last sync, then switch the timer off
  const autoRun = !!(e && e.triggerUid);
  if (autoRun && new Date() >= STOP_AT) ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try {
    const teams = byId_(listDocs_('teams'));
    const judges = byId_(listDocs_('judges'));
    const scores = listDocs_('scores').map(d => toScore_(d, teams, judges));
    const now = new Date();
    const ss = SpreadsheetApp.getActive();
    writeScores_(ss, scores, now);
    writeRankings_(ss, scores, teams, now);
    logHistory_(ss, scores, now);
  } finally {
    lock.releaseLock();
  }
}

// ---------- reading the database ----------

function listDocs_(collection) {
  const out = [];
  let pageToken = '';
  do {
    const url = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${collection}` +
      `?pageSize=300${pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''}`;
    const res = UrlFetchApp.fetch(url, {
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'X-Goog-User-Project': PROJECT },
      muteHttpExceptions: true,
    });
    if (res.getResponseCode() !== 200) {
      throw new Error(`Couldn't read ${collection} (${res.getResponseCode()}): ${res.getContentText().slice(0, 300)}`);
    }
    const body = JSON.parse(res.getContentText() || '{}');
    (body.documents || []).forEach(d => out.push({ id: d.name.split('/').pop(), data: plain_({ mapValue: { fields: d.fields || {} } }) }));
    pageToken = body.nextPageToken || '';
  } while (pageToken);
  return out;
}

// Firestore REST values -> plain JS values
function plain_(v) {
  if (v == null) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(plain_);
  if ('mapValue' in v) {
    const o = {};
    Object.entries(v.mapValue.fields || {}).forEach(([k, x]) => { o[k] = plain_(x); });
    return o;
  }
  return null;
}

function byId_(docs) { const m = {}; docs.forEach(d => { m[d.id] = d.data; }); return m; }

function toScore_(d, teams, judges) {
  const s = d.data, t = teams[s.teamId] || {}, j = judges[s.judgeId] || {};
  return {
    id: d.id,
    division: s.division || t.division || '',
    team: t.name || `(removed team ${s.teamId})`,
    teamId: s.teamId,
    judge: j.name || s.judgeName || '(removed judge)',
    email: j.email || '',
    scores: s.scores || {},
    comments: s.comments || {},
    total: typeof s.total === 'number' ? s.total : null,
    at: s.at || '',
  };
}

// ---------- writing the sheet ----------

function sheet_(ss, name) { return ss.getSheetByName(name) || ss.insertSheet(name); }
const round_ = n => (n == null ? '' : Math.round(n * 100) / 100);
const when_ = iso => (iso ? Utilities.formatDate(new Date(iso), TZ, 'MMM d, h:mm:ss a') : '');

function writeScores_(ss, scores, now) {
  const sh = sheet_(ss, 'Scores');
  const head = ['Division', 'Team', 'Judge', 'Judge email', ...RUBRIC.map(c => c.name), 'Total',
    'Feedback', 'Last submitted / edited'];
  const rows = scores
    .slice()
    .sort((a, b) => a.division.localeCompare(b.division) || a.team.localeCompare(b.team) || a.judge.localeCompare(b.judge))
    .map(s => [DIV[s.division] || s.division, s.team, s.judge, s.email,
      ...RUBRIC.map(c => (s.scores[c.id] != null ? s.scores[c.id] : '')), round_(s.total),
      commentText_(s), when_(s.at)]);
  sh.clearContents();
  sh.getRange(1, 1).setValue(`Every judge's score for every team. Last synced ${when_(now.toISOString())}. Don't edit: the next sync overwrites this tab.`);
  sh.getRange(2, 1, 1, head.length).setValues([head]).setFontWeight('bold');
  if (rows.length) sh.getRange(3, 1, rows.length, head.length).setValues(rows);
  sh.setFrozenRows(2);
}

function writeRankings_(ss, scores, teams, now) {
  const sh = sheet_(ss, 'Rankings');
  const head = ['Division', 'Rank', 'Team', 'Judges scored', 'Average total (out of 25)', ...RUBRIC.map(c => `Avg ${c.name}`)];
  const rows = [];
  ['HS', 'MS'].forEach(div => {
    const list = Object.entries(teams)
      .filter(([, t]) => t.division === div)
      .map(([id, t]) => {
        const mine = scores.filter(s => s.teamId === id && s.total != null);
        const avg = f => (mine.length ? mine.reduce((a, s) => a + f(s), 0) / mine.length : null);
        const crit = RUBRIC.map(c => {
          const v = mine.map(s => s.scores[c.id]).filter(x => x != null);
          return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
        });
        return { name: t.name, n: mine.length, avg: avg(s => s.total), crit };
      })
      .sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1) || a.name.localeCompare(b.name));
    list.forEach((t, i) => rows.push([DIV[div], t.avg == null ? '' : i + 1, t.name, t.n, round_(t.avg), ...t.crit.map(round_)]));
  });
  sh.clearContents();
  sh.getRange(1, 1).setValue(`Team rankings (average of judges' totals). Last synced ${when_(now.toISOString())}.`);
  sh.getRange(2, 1, 1, head.length).setValues([head]).setFontWeight('bold');
  if (rows.length) sh.getRange(3, 1, rows.length, head.length).setValues(rows);
  sh.setFrozenRows(2);
  if (ss.getSheets()[0].getName() !== 'Rankings') { ss.setActiveSheet(sh); ss.moveActiveSheet(1); }
}

// History: one line per new / edited / deleted score, never overwritten
function logHistory_(ss, scores, now) {
  const props = PropertiesService.getScriptProperties();
  const seen = JSON.parse(props.getProperty('seen') || 'null');
  const sh = sheet_(ss, 'History');
  if (sh.getLastRow() === 0) {
    sh.appendRow(['Logged at', 'What happened', 'Division', 'Team', 'Judge', ...RUBRIC.map(c => c.name), 'Total', 'Previous total', 'Feedback']);
    sh.getRange(1, 1, 1, 9 + RUBRIC.length).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  const next = {}, lines = [];
  const stamp = when_(now.toISOString());
  const line = (what, s, prev) => [stamp, what, DIV[s.division] || s.division, s.team, s.judge,
    ...RUBRIC.map(c => (s.scores[c.id] != null ? s.scores[c.id] : '')), round_(s.total), prev == null ? '' : prev,
    commentText_(s)];
  scores.forEach(s => {
    next[s.id] = { at: s.at, total: s.total, division: s.division, team: s.team, judge: s.judge };
    if (!seen) lines.push(line('Backed up (first sync)', s));
    else if (!seen[s.id]) lines.push(line('New score', s));
    else if (seen[s.id].at !== s.at) lines.push(line('Edited', s, round_(seen[s.id].total)));
  });
  if (seen) Object.keys(seen).forEach(id => {
    if (!next[id]) { const o = seen[id]; lines.push(line('Deleted on the site', { ...o, scores: {}, comments: {}, total: null }, round_(o.total))); }
  });
  if (lines.length) sh.getRange(sh.getLastRow() + 1, 1, lines.length, lines[0].length).setValues(lines);
  props.setProperty('seen', JSON.stringify(next));
}
