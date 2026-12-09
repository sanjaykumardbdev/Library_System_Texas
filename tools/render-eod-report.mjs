// End-of-day report renderer for Library System Texas (Phase 4).
// Run:  node tools/render-eod-report.mjs [--date=YYYY-MM-DD] [--out=path]
//
// Reads the saved report for the date from backend/data/daily-reports.json
// and renders it as a standalone HTML page — the same warm library look
// as the app (Georgia serif, browns/greens/golds, CSS bookshelf hero).
// No external image: the hero bookshelf is pure CSS gradients, so the
// page works offline and never depends on a third-party image host.
//
// Default date is 2026-12-09 and the default output is
// ~/workspace/library-end-of-day-report-2026-12-09.html (the report page
// San already has). Numbers come from the JSON, never typed by hand —
// the old hand-made page had stale numbers (64 borrowed / $24 fines
// vs the real 59 / $51), which is why this renderer exists.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const date = arg('date', '2026-12-09');
const out = arg('out', join(process.env.HOME || '', 'workspace', `library-end-of-day-report-${date}.html`));

const reports = JSON.parse(readFileSync(join(root, 'backend', 'data', 'daily-reports.json'), 'utf8'));
const report = reports.find((r) => r.date === date);
if (!report) {
  console.error(`No daily report for ${date} in backend/data/daily-reports.json.`);
  process.exit(1);
}

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const money = (n) => `$${n}`;
const badgeClasses = ['b-green', 'b-amber', 'b-blue', 'b-purple', 'b-teal'];
const badge = (name, i) => `<span class='badge ${badgeClasses[i % badgeClasses.length]}'>${esc(name)}</span>`;
const weekday = new Date(date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
const t = report.totals;

const returnsRows = report.returns.map((r) => {
  const cross = r.returnBranchId !== r.borrowBranchId ? ' &#8596; cross-branch' : '';
  return `<tr><td>${esc(r.memberName)}</td><td>${esc(r.bookTitle)}</td><td>${esc(r.borrowBranchName)}</td><td>${esc(r.returnBranchName)}${cross}</td><td>${esc(r.dueDate)}</td><td class='fine'>${money(r.fine)}</td></tr>`;
}).join('');

const usageRows = report.memberUsage.map((m) => `<tr><td>${esc(m.memberName)}</td><td>${esc(m.memberType)}</td><td>${m.booksBorrowed}</td><td>${m.booksReturned}</td><td>${m.readingSeatHours}</td><td>${m.computerHours}</td><td class='fine'>${money(m.finesAccrued)}</td></tr>`).join('');

const collectionsRows = report.branchCollections.map((b, i) =>
  `<tr><td>${badge(b.branchName, i)}</td><td>${b.totalCopies}</td><td>${b.availableCopies}</td><td>${b.lostCopies}</td></tr>`).join('');

const lostSection = report.lost.length === 0
  ? ''
  : `<h2 class="wine">Copies lost today (${report.lost.length})</h2>
  <table><tr><th>Copy</th><th>Book</th><th>Branch</th><th>Member</th><th>Lost date</th><th>Fine</th></tr>
  ${report.lost.map((l) => `<tr><td>#${l.copyId}</td><td>${esc(l.bookTitle)}</td><td>${esc(l.branchName)}</td><td>${esc(l.memberName ?? '—')}</td><td>${esc(l.lostDate)}</td><td class='fine'>${money(l.fine)}</td></tr>`).join('')}
  </table>`;

const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>End of Day Report — ${esc(date)}</title>
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: Georgia, 'Times New Roman', serif; color: #2b2118; }
.hero {
  background: #4a3226;
  color: #fdf6e3; padding: 34px 26px 28px; text-align: center;
}
.hero h1 { font-size: 30px; letter-spacing: 1px; color: #f4d58d; }
.hero p { margin-top: 6px; font-size: 15px; color: #fdf6e3; }
.hero .sub { font-size: 13px; opacity: 0.9; }
.bookshelf {
  height: 36px;
  background:
    linear-gradient(180deg, transparent 0 28px, #2e1f14 28px 36px),
    repeating-linear-gradient(90deg,
      #9b2226 0 14px, #c98a2d 14px 28px, #2d6a4f 28px 46px, #335c81 46px 54px,
      #6d597a 54px 70px, #b08954 70px 80px, #7f1d2d 80px 94px, #177e70 94px 106px,
      #8a5a2b 106px 118px);
}
.wrap { background: #f7ead7; padding: 18px 16px 26px; }
.cards { display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; margin-bottom: 18px; }
.card { background: #fffdf6; border-top: 5px solid #2d6a4f; border-radius: 10px; padding: 12px 16px; min-width: 130px; text-align: center; box-shadow: 0 2px 8px rgba(60,40,10,0.18); }
.card.gold { border-top-color: #c98a2d; }
.card.red { border-top-color: #9b2226; }
.card.blue { border-top-color: #335c81; }
.card .num { font-size: 26px; font-weight: bold; color: #1b4332; }
.card .lbl { font-size: 12px; color: #6b5844; margin-top: 2px; }
h2 { color: #fffdf6; background: #2d6a4f; border-radius: 8px; padding: 9px 14px; font-size: 17px; margin: 18px 0 10px; }
h2.amber { background: #9c6b1e; }
h2.wine { background: #7f1d2d; }
table { width: 100%; border-collapse: collapse; background: #fffdf6; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(60,40,10,0.15); font-size: 13px; }
th { background: #5a3e2b; color: #ffe8b3; text-align: left; padding: 8px 10px; }
td { padding: 7px 10px; border-bottom: 1px solid #ead9bd; }
tr:nth-child(even) td { background: #fdf3dd; }
.fine { font-weight: bold; color: #9b2226; }
.badge { display: inline-block; padding: 2px 8px; border-radius: 12px; font-size: 11px; font-weight: bold; color: #fff; }
.b-green { background: #2d6a4f; } .b-amber { background: #c98a2d; } .b-blue { background: #335c81; }
.b-purple { background: #6d597a; } .b-teal { background: #177e70; }
.foot { text-align: center; color: #6b5844; font-size: 12px; margin-top: 20px; }
.print-btn { display: block; margin: 0 auto 16px; background: #2d6a4f; color: #fff; border: none; border-radius: 6px; padding: 10px 22px; font-size: 15px; cursor: pointer; font-family: Georgia, 'Times New Roman', serif; }
@media print {
  .print-btn { display: none; }
  body { background: #fff; }
  .wrap { background: #fff; padding: 0; }
  table { box-shadow: none; }
}
</style></head><body>
<div class="hero">
  <h1>&#128218; Library System Texas</h1>
  <p>End of Day Report &mdash; ${esc(weekday)}</p>
  <p class="sub">Generated 8:00 PM &middot; All five branches</p>
</div>
<div class="bookshelf" aria-hidden="true"></div>
<div class="wrap">
  <button class="print-btn" onclick="window.print()">&#128438; Print report</button>
  <div class="cards">
    <div class="card"><div class="num">${t.booksBorrowed}</div><div class="lbl">Books borrowed</div></div>
    <div class="card gold"><div class="num">${t.booksReturned}</div><div class="lbl">Books returned</div></div>
    <div class="card red"><div class="num">${money(t.finesAccrued)}</div><div class="lbl">Fines collected</div></div>
    <div class="card blue"><div class="num">${t.readingSeatHours}</div><div class="lbl">Reading seat hours</div></div>
    <div class="card"><div class="num">${t.computerHours}</div><div class="lbl">Computer hours</div></div>
  </div>

  <h2>Collections at each branch</h2>
  <table><tr><th>Branch</th><th>Total copies</th><th>Available</th><th>Lost</th></tr>
  ${collectionsRows}</table>

  <h2 class="amber">Returns today (${report.returns.length} books)</h2>
  <table><tr><th>Member</th><th>Book</th><th>Borrowed from</th><th>Returned to</th><th>Due date</th><th>Fine</th></tr>
  ${returnsRows}</table>

  ${lostSection}
  <h2 class="wine">Member usage today</h2>
  <table><tr><th>Member</th><th>Type</th><th>Borrowed</th><th>Returned</th><th>Reading hrs</th><th>Computer hrs</th><th>Fines</th></tr>
  ${usageRows}</table>

  <p class="foot">Library System Texas &middot; Source: daily-reports.json, ${esc(date)} &middot; Fines at $1 per day after the 7-day loan period</p>
</div></body></html>
`;

writeFileSync(out, html);
console.log(`End-of-day report rendered: ${out}`);
console.log(`  ${date}: borrowed ${t.booksBorrowed}, returned ${t.booksReturned}, fines $${t.finesAccrued}, reading ${t.readingSeatHours}h, computer ${t.computerHours}h, lost ${t.copiesLost}`);
console.log(`  returns rows: ${report.returns.length}, member rows: ${report.memberUsage.length}`);
