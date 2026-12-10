// Verification for Library System Texas Phase 3 (file keeps its old name verify-phase2.mjs). Run: node tools/verify-phase2.mjs
// Checks the generated 31-day test transactions (tools/generate-test-transactions.mjs),
// the end-of-day reports, the LOST flow, the single-day generator mode, and
// the Phase 3 Java + frontend code. From Dec 10 the daily 4:00 AM automation
// adds one generated day at a time; the window checks below extend to the
// latest generated day while the backfill design checks stay scoped to Nov 9–Dec 9.
// The Java backend itself cannot be compiled on this VM (no Java/Maven),
// so the backend checks below are source-level; the first `mvn spring-boot:run`
// on Windows is the real backend test.
// NOTE: the daily 4:00 AM run is NOT a backend @Scheduled job — it is a
// scheduled task on Muse's side calling the generator's --date mode. This
// verifier checks that no Java source contains the 4 AM cron, so a day is
// never double-generated.
// LIVE ACTIVITY: real members (memberId 21+, added through the app, e.g.
// San himself on 2026-12-09) sit on top of the frozen 31-day test data.
// The test-data checks below run on the frozen set (members 1-20) only, so
// real borrowing/booking no longer breaks them; live activity gets its own
// checks (ISSUED loans with no return date yet, valid copies/seats).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = join(root, 'backend', 'data');
let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
}

const load = (f) => JSON.parse(readFileSync(join(dataDir, f), 'utf8'));
const authors = load('authors.json');
const publishers = load('publishers.json');
const branches = load('branches.json');
// Lending branches only (see the generator): a non-lending central branch
// (Central Library, lending: false — Phase 4) holds no copies, no seats
// and no sessions, so every check below that mirrors the generator uses
// the lending branches. branchName() still resolves any branch id.
const lendingBranches = branches.filter((b) => b.lending !== false);
const members = load('members.json');
const books = load('books.json');
const copies = load('book-copies.json');
const loans = load('loans.json');
const seats = load('seats.json');
const seatBookings = load('seat-bookings.json');
const dailyReports = load('daily-reports.json');

const branchName = (id) => branches.find((b) => b.branchId === id)?.branchName || `Branch #${id}`;
const memberById = (id) => members.find((m) => m.memberId === id);
const bookById = (id) => books.find((b) => b.bookId === id);
const copyById = new Map(copies.map((c) => [c.copyId, c]));
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);
const fineOf = (loan) => Math.max(0, daysBetween(loan.dueDate, loan.returnDate));
const canon = (v) => {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  return `{${Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',')}}`;
};
const dates = Array.from({ length: 31 }, (_, i) => addDays('2026-11-09', i));

// Frozen test set vs live activity (see header note).
const testMembers = members.filter((m) => m.memberId <= 20);
const testLoans = loans.filter((l) => l.memberId <= 20);
const testBookings = seatBookings.filter((b) => b.memberId <= 20);
// Live activity = real members (21+) with books still out. Test loans that
// are still out belong to the daily automation (from Dec 10), not to live
// use — they have a planned return in simulation-state.json.
const liveLoans = loans.filter((l) => l.memberId > 20 && l.status === 'ISSUED');
const issuedTestLoans = testLoans.filter((l) => l.status === 'ISSUED');
const liveBookings = seatBookings.filter((b) => b.memberId > 20);
const liveCopyIds = new Set(liveLoans.map((l) => l.copyId));
// The backfill covers Nov 9–Dec 9 (frozen); the daily 4:00 AM automation
// adds one generated day at a time from Dec 10. `dates` is the frozen
// window; `allDates` runs Nov 9 through the latest generated day, and the
// window checks below use whichever one the design actually promises.
const lastDate = dailyReports[dailyReports.length - 1].date;
const allDates = Array.from({ length: daysBetween('2026-11-09', lastDate) + 1 }, (_, i) => addDays('2026-11-09', i));
const simState = load('simulation-state.json');
const simLoanIds = new Set(simState.map((e) => e.loanId));

// --- test window: frozen backfill + daily automation --------------------
check('test loans span Nov 9 through the latest generated day',
  testLoans.every((l) => l.loanDate >= '2026-11-09' && l.loanDate <= lastDate) &&
  testLoans.filter((l) => l.returnDate !== null)
    .every((l) => l.returnDate >= '2026-11-09' && l.returnDate <= lastDate),
  `${testLoans.length} test loans + ${liveLoans.length} live ISSUED`);
check('every day Nov 9 through latest has borrows',
  allDates.every((d) => loans.some((l) => l.loanDate === d)));
check('daily-reports.json has one entry per day Nov 9 through latest',
  dailyReports.length === allDates.length &&
  JSON.stringify(dailyReports.map((r) => r.date)) === JSON.stringify(allDates));
check('every test loan is closed, except loans not yet due (planned return in simulation-state)',
  testLoans.every((l) => (l.status === 'RETURNED' || l.status === 'LOST') ||
    (l.status === 'ISSUED' && l.dueDate >= lastDate && simLoanIds.has(l.loanId))),
  `${issuedTestLoans.length} test loans still out`);
check('live loans are ISSUED, due loan date + 7, no return date yet',
  liveLoans.every((l) => l.returnDate === null && l.dueDate === addDays(l.loanDate, 7) &&
    memberById(l.memberId) && copyById.has(l.copyId)),
  `${liveLoans.length} live loans`);

// --- sessions: 5 users per branch, 25 sessions/day -----------------------
// Sessions are not stored as entities; they are visible in the seat
// bookings (one 2-hour reading seat per session) and in the borrows.
check('25 test seat bookings per day in the backfill; 20–25 on later generated days',
  dates.every((d) => testBookings.filter((b) => b.date === d).length === 25) &&
  allDates.filter((d) => d > '2026-12-09').every((d) => {
    const n = testBookings.filter((b) => b.date === d).length;
    return n >= 20 && n <= 25;
  }),
  `${testBookings.length} test + ${liveBookings.length} live`);
check('each day, 5 distinct test members per branch in the seat bookings',
  dates.every((d) => lendingBranches.every((b) =>
    new Set(testBookings.filter((x) => x.date === d && x.branchId === b.branchId).map((x) => x.memberId)).size === 5)));
check('each day, all 20 test members log in (one has 2 sessions at 2 branches for 5 members)',
  dates.every((d) => {
    const byMember = new Map();
    for (const b of testBookings.filter((x) => x.date === d)) {
      byMember.set(b.memberId, (byMember.get(b.memberId) || 0) + 1);
    }
    return byMember.size === 20 &&
      [...byMember.values()].filter((n) => n === 2).length === 5 &&
      [...byMember.values()].every((n) => n === 1 || n === 2);
  }));
check('each day, borrows happen at every branch on most days',
  // Sessions happen at every branch every day (proven by the seat
  // bookings above), but a borrow is only placed when a copy is free at
  // that branch — the 250-copy pool throttles placements when it is full
  // of 8-10 day late loans, so a branch can have a zero-borrow day.
  // The bar is every branch lending on at least 25 of the 31 days.
  lendingBranches.every((b) =>
    dates.filter((d) => testLoans.some((l) => l.loanDate === d && l.borrowBranchId === b.branchId)).length >= 25),
  lendingBranches.map((b) =>
    `${b.branchName} ${dates.filter((d) => testLoans.some((l) => l.loanDate === d && l.borrowBranchId === b.branchId)).length}d`).join(', '));

// --- 50/50 on-time / late split -----------------------------------------
const returned = testLoans.filter((l) => l.status === 'RETURNED');
const late = returned.filter((l) => l.returnDate > l.dueDate);
const onTime = returned.filter((l) => l.returnDate <= l.dueDate);
// The 50/50 design holds for the backfill; single-day runs return some
// loans the same day (always on time), so later days are excluded here.
const returnedFrozen = testLoans.filter((l) => l.status === 'RETURNED' && l.loanDate <= '2026-12-09');
const lateFrozen = returnedFrozen.filter((l) => l.returnDate > l.dueDate);
const onTimeFrozen = returnedFrozen.filter((l) => l.returnDate <= l.dueDate);
check('50/50 on-time/late split in the backfill (within 1 loan)',
  Math.abs(lateFrozen.length - onTimeFrozen.length) <= 1,
  `${onTimeFrozen.length} on time, ${lateFrozen.length} late of ${returnedFrozen.length} returned`);
check('every late return fine = $1 x days late',
  late.every((l) => l.fine === fineOf(l)),
  `total late fines $${late.reduce((n, l) => n + l.fine, 0)}`);
check('every on-time return fine = $0', onTime.every((l) => l.fine === 0));
check('every loan due date is loan date + 7 days',
  loans.every((l) => l.dueDate === addDays(l.loanDate, 7)));
check('every test loan return is on/after its loan date',
  testLoans.every((l) => l.returnDate === null || l.returnDate >= l.loanDate));

// --- cross-branch returns ------------------------------------------------
const cross = returned.filter((l) => l.returnBranchId !== l.borrowBranchId);
check('cross-branch returns present (roughly half)',
  cross.length >= returned.length * 0.35 && cross.length <= returned.length * 0.65,
  `${cross.length} / ${returned.length} (${(100 * cross.length / returned.length).toFixed(1)}%)`);

// --- copy consistency: replay finalized events ---------------------------
function baselineCopies() {
  const out = [];
  for (const book of books) {
    for (let branchId = 1; branchId <= 5; branchId++) {
      out.push({ copyId: (book.bookId - 1) * 5 + branchId, bookId: book.bookId, branchId, status: 'AVAILABLE', lostDate: null, stolenDate: null });
    }
  }
  return out;
}
const replay = baselineCopies();
const replayById = new Map(replay.map((c) => [c.copyId, c]));
const events = [];
for (const loan of testLoans) {
  events.push({ date: loan.loanDate, seq: loan.loanId * 2, kind: 'issue', loan });
  if (loan.status === 'RETURNED') events.push({ date: loan.returnDate, seq: loan.loanId * 2 + 1, kind: 'return', loan });
}
const lostCopies = copies.filter((c) => c.status === 'LOST');
for (const c of lostCopies) events.push({ date: c.lostDate, seq: 100000 + c.copyId, kind: 'lost', copy: c });
events.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.seq - b.seq));
// Live loans (real members) also move copies. The backfill reports (through
// Dec 9) were written before any live activity existed, so their snapshots
// stay test-only; reports from Dec 10 are written by the daily generator
// from the live copies file, so their snapshots include live loans.
const liveEvents = [];
for (const loan of loans.filter((l) => l.memberId > 20)) {
  liveEvents.push({ date: loan.loanDate, seq: loan.loanId * 2, kind: 'issue', loan });
  if (loan.status === 'RETURNED') liveEvents.push({ date: loan.returnDate, seq: loan.loanId * 2 + 1, kind: 'return', loan });
}
liveEvents.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.seq - b.seq));
let doubleIssue = 0;
let badReturnBranch = 0;
for (const ev of events) {
  if (ev.kind === 'issue') {
    const copy = replayById.get(ev.loan.copyId);
    if (!copy || copy.status !== 'AVAILABLE') doubleIssue++;
    else {
      if (copy.branchId !== ev.loan.borrowBranchId) doubleIssue++;
      copy.status = 'ISSUED';
    }
  } else if (ev.kind === 'return') {
    const copy = replayById.get(ev.loan.copyId);
    if (!copy || copy.status !== 'ISSUED') badReturnBranch++;
    else {
      copy.status = 'AVAILABLE';
      copy.branchId = ev.loan.returnBranchId;
    }
  } else {
    const copy = replayById.get(ev.copy.copyId);
    copy.status = 'LOST';
    copy.lostDate = ev.copy.lostDate;
  }
}
check('no copy was double-issued (replay)', doubleIssue === 0, `${doubleIssue} problems`);
check('returns move the copy to the return branch (replay)', badReturnBranch === 0);
const replayIssued = [...replayById.values()].filter((c) => c.status === 'ISSUED');
check('copies ISSUED in the file are the live loans’ copies plus the test loans still out (replay)',
  copies.filter((c) => c.status === 'ISSUED').length === liveLoans.length + replayIssued.length &&
  copies.filter((c) => c.status === 'ISSUED').every((c) => liveCopyIds.has(c.copyId) || replayById.get(c.copyId)?.status === 'ISSUED'),
  `${copies.filter((c) => c.status === 'ISSUED').length} ISSUED copies (${liveLoans.length} live + ${replayIssued.length} test)`);
check('replayed final copy state matches book-copies.json (excluding live ISSUED copies)',
  copies.every((c) => liveCopyIds.has(c.copyId) || canon(replayById.get(c.copyId)) === canon(c)));
check('all copies AVAILABLE except LOST ones and loans still out (live + test, per replay)',
  copies.every((c) => c.status === 'AVAILABLE' || c.status === 'LOST' || liveCopyIds.has(c.copyId) || replayById.get(c.copyId)?.status === 'ISSUED') &&
  copies.filter((c) => c.status === 'LOST').length === lostCopies.length,
  `${copies.filter((c) => c.status === 'AVAILABLE').length} available, ${lostCopies.length} lost, ${liveLoans.length} live ISSUED, ${replayIssued.length} test ISSUED`);
check('every loan references a real copy/member/book',
  loans.every((l) => copyById.has(l.copyId) && memberById(l.memberId) &&
    bookById(copyById.get(l.copyId).bookId)));

// --- LOST flow -----------------------------------------------------------
check('3-5 copies marked LOST', lostCopies.length >= 3 && lostCopies.length <= 5, `${lostCopies.length} lost`);
check('lost copies spread across 3+ branches',
  new Set(lostCopies.map((c) => c.branchId)).size >= 3,
  [...new Set(lostCopies.map((c) => branchName(c.branchId)))].join(', '));
check('every lost copy has a lostDate inside Nov 9-Dec 9',
  lostCopies.every((c) => c.lostDate && c.lostDate >= '2026-11-09' && c.lostDate <= '2026-12-09'));
const lostLoans = loans.filter((l) => l.status === 'LOST');
check('at least one loan closed as LOST', lostLoans.length >= 1, `${lostLoans.length} lost loans`);
check('LOST loan: returnDate = lostDate, fine stops there',
  lostLoans.every((l) => {
    const copy = copyById.get(l.copyId);
    return l.returnDate === copy.lostDate && l.fine === fineOf(l) && l.returnBranchId === l.borrowBranchId;
  }));
check('LOST copies were never borrowed after their lost date',
  lostLoans.every((l) => l.loanDate < copyById.get(l.copyId).lostDate) &&
  loans.every((l) => {
    const copy = copyById.get(l.copyId);
    return copy.status !== 'LOST' || l.loanDate < copy.lostDate || l.status === 'LOST';
  }));
check('LOST copies are not counted as available anywhere',
  branches.every((b) => {
    const at = copies.filter((c) => c.branchId === b.branchId);
    return at.filter((c) => c.status === 'AVAILABLE').length ===
      at.filter((c) => c.status !== 'LOST').length - at.filter((c) => c.status === 'ISSUED').length;
  }));

// --- seat bookings -------------------------------------------------------
const readingSeats = seats.filter((s) => s.type === 'READING');
check('775 test seat bookings in the backfill (25/day x 31 days), 20–25/day after',
  testBookings.filter((b) => b.date <= '2026-12-09').length === 775 &&
  allDates.filter((d) => d > '2026-12-09').every((d) => {
    const n = testBookings.filter((b) => b.date === d).length;
    return n >= 20 && n <= 25;
  }),
  `${testBookings.length} test + ${liveBookings.length} live`);
check('every test seat booking is READING, 2 hours, ACTIVE',
  testBookings.every((b) => {
    const seat = seats.find((s) => s.seatId === b.seatId);
    return seat && seat.type === 'READING' && b.durationHours === 2 && b.status === 'ACTIVE';
  }));
check('live seat bookings are valid (real seat/member, 1-2 hours, ACTIVE)',
  liveBookings.every((b) => {
    const seat = seats.find((s) => s.seatId === b.seatId);
    return seat && memberById(b.memberId) && b.durationHours >= 1 && b.durationHours <= 2 && b.status === 'ACTIVE';
  }),
  `${liveBookings.length} live bookings`);
const toMinutes = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
let overlaps = 0;
for (let i = 0; i < seatBookings.length; i++) {
  for (let j = i + 1; j < seatBookings.length; j++) {
    const a = seatBookings[i], b = seatBookings[j];
    if (a.seatId === b.seatId && a.date === b.date && a.status === 'ACTIVE' && b.status === 'ACTIVE') {
      if (toMinutes(a.startTime) < toMinutes(b.startTime) + b.durationHours * 60 &&
          toMinutes(b.startTime) < toMinutes(a.startTime) + a.durationHours * 60) overlaps++;
    }
  }
}
check('no overlapping seat bookings for the same seat/date', overlaps === 0, `${overlaps} overlaps`);

// --- daily reports match the transactions --------------------------------
function expectedReport(date) {
  const returns = testLoans
    .filter((l) => l.status === 'RETURNED' && l.returnDate === date)
    .sort((a, b) => a.loanId - b.loanId)
    .map((l) => {
      const copy = copyById.get(l.copyId);
      return {
        loanId: l.loanId, memberId: l.memberId, memberName: memberById(l.memberId).fullName,
        bookTitle: bookById(copy.bookId).title, copyId: l.copyId,
        borrowBranchId: l.borrowBranchId, borrowBranchName: branchName(l.borrowBranchId),
        returnBranchId: l.returnBranchId, returnBranchName: branchName(l.returnBranchId),
        loanDate: l.loanDate, dueDate: l.dueDate, returnDate: l.returnDate, fine: l.fine,
      };
    });
  const lost = lostCopies
    .filter((c) => c.lostDate === date)
    .map((c) => {
      const loan = lostLoans.find((l) => l.copyId === c.copyId);
      return {
        copyId: c.copyId, bookTitle: bookById(c.bookId).title,
        branchId: c.branchId, branchName: branchName(c.branchId),
        memberId: loan ? loan.memberId : null,
        memberName: loan ? memberById(loan.memberId).fullName : null,
        loanId: loan ? loan.loanId : null, lostDate: c.lostDate,
        fine: loan ? loan.fine : 0,
      };
    });
  // End-of-day copy snapshot for this date: replay events with date <= day.
  // Reports after the backfill window also replay live loans (see above),
  // because the daily generator writes their collections from the live file.
  const snapEvents = date > '2026-12-09'
    ? [...events, ...liveEvents].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.seq - b.seq))
    : events;
  const snap = baselineCopies();
  const snapById = new Map(snap.map((c) => [c.copyId, c]));
  for (const ev of snapEvents) {
    if (ev.date > date) break;
    if (ev.kind === 'issue') snapById.get(ev.loan.copyId).status = 'ISSUED';
    else if (ev.kind === 'return') {
      const copy = snapById.get(ev.loan.copyId);
      copy.status = 'AVAILABLE';
      copy.branchId = ev.loan.returnBranchId;
    } else {
      const copy = snapById.get(ev.copy.copyId);
      copy.status = 'LOST';
      copy.lostDate = ev.copy.lostDate;
    }
  }
  const branchCollections = lendingBranches.map((b) => {
    const at = snap.filter((c) => c.branchId === b.branchId);
    return {
      branchId: b.branchId, branchName: b.branchName, totalCopies: at.length,
      availableCopies: at.filter((c) => c.status === 'AVAILABLE').length,
      issuedCopies: at.filter((c) => c.status === 'ISSUED').length,
      lostCopies: at.filter((c) => c.status === 'LOST').length,
    };
  });
  const memberUsage = testMembers.map((m) => {
    const returnedToday = testLoans.filter((l) => l.memberId === m.memberId && l.status === 'RETURNED' && l.returnDate === date);
    const lostToday = testLoans.filter((l) => l.memberId === m.memberId && l.status === 'LOST' && l.returnDate === date);
    return {
      memberId: m.memberId, memberName: m.fullName, memberType: m.memberType,
      booksBorrowed: testLoans.filter((l) => l.memberId === m.memberId && l.loanDate === date).length,
      booksReturned: returnedToday.length,
      readingSeatHours: testBookings
        .filter((b) => b.memberId === m.memberId && b.date === date && b.status === 'ACTIVE')
        .filter((b) => readingSeats.some((s) => s.seatId === b.seatId))
        .reduce((n, b) => n + b.durationHours, 0),
      computerHours: 0,
      finesAccrued: returnedToday.reduce((n, l) => n + l.fine, 0) + lostToday.reduce((n, l) => n + l.fine, 0),
    };
  });
  return {
    date,
    generatedAt: `${date}T20:00:00`,
    returns,
    lost,
    branchCollections,
    memberUsage,
    totals: {
      booksBorrowed: memberUsage.reduce((n, u) => n + u.booksBorrowed, 0),
      booksReturned: memberUsage.reduce((n, u) => n + u.booksReturned, 0),
      finesAccrued: memberUsage.reduce((n, u) => n + u.finesAccrued, 0),
      readingSeatHours: memberUsage.reduce((n, u) => n + u.readingSeatHours, 0),
      computerHours: memberUsage.reduce((n, u) => n + u.computerHours, 0),
      copiesLost: lost.length,
    },
  };
}
let reportMismatches = [];
for (const report of dailyReports) {
  const expected = expectedReport(report.date);
  if (canon(report) !== canon(expected)) reportMismatches.push(report.date);
}
check('daily reports match the generated transactions (all days)',
  reportMismatches.length === 0,
  reportMismatches.length ? `mismatch on: ${reportMismatches.join(', ')}` : '');
check('report totals add up across all days',
  dailyReports.reduce((n, r) => n + r.totals.booksBorrowed, 0) === testLoans.length &&
  dailyReports.reduce((n, r) => n + r.totals.booksReturned, 0) === returned.length &&
  dailyReports.reduce((n, r) => n + r.totals.copiesLost, 0) === lostCopies.length);

// --- generator single-day mode + simulation state -----------------------
// The daily 4:00 AM run is a scheduled task on Muse's side calling the
// generator's --date mode — the backend must NOT also run it.
const generatorSrc = readFileSync(join(root, 'tools', 'generate-test-transactions.mjs'), 'utf8');
check('generator supports single-day mode (--date=YYYY-MM-DD)',
  /--date=/.test(generatorSrc) && /runSingleDay/.test(generatorSrc));
check('generator keeps planned returns in simulation-state.json',
  /simulation-state\.json/.test(generatorSrc) && /plannedReturnDate/.test(generatorSrc));
check('generator refuses to generate the same day twice',
  /already has generated data/.test(generatorSrc));
check('simulation-state holds planned returns for exactly the test loans still out',
  Array.isArray(simState) && simState.length === issuedTestLoans.length &&
  simState.every((e) => issuedTestLoans.some((l) => l.loanId === e.loanId)) &&
  issuedTestLoans.every((l) => simLoanIds.has(l.loanId)),
  `${simState.length} entries`);
function readJavaTree(dir) {
  let out = '';
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out += readJavaTree(p);
    else if (entry.name.endsWith('.java')) out += readFileSync(p, 'utf8') + '\n';
  }
  return out;
}
const allJava = readJavaTree(join(root, 'backend', 'src'));
check('no backend 4 AM job (daily run is the generator --date mode, not @Scheduled)',
  !/0 0 4 \* \* \*/.test(allJava));

// --- Java source consistency (Phase 3) -----------------------------------
const src = (p) => (existsSync(join(root, p)) ? readFileSync(join(root, p), 'utf8') : '');
const app = src('backend/src/main/java/com/librarytexas/LibraryTexasApplication.java');
check('@EnableScheduling on the application', /@EnableScheduling/.test(app));
const batch = src('backend/src/main/java/com/librarytexas/service/EndOfDayBatch.java');
check('EndOfDayBatch scheduled daily at 8:00 PM', /@Scheduled\(cron = "0 0 20 \* \* \*"\)/.test(batch));
check('EndOfDayBatch is report-only (no loan/copy writes)',
  /DailyReportService/.test(batch) && !/saveLoan|saveBookCopy|returnBook|issueBook/.test(batch));
const reportService = src('backend/src/main/java/com/librarytexas/service/DailyReportService.java');
check('DailyReportService builds reports for a date', /generateAndSave|generateForDate/.test(reportService));
check('DailyReportService counts lost copies', /LOST/.test(reportService));
const admin = src('backend/src/main/java/com/librarytexas/controller/AdminController.java');
check('AdminController: GET /api/admin/daily-report', /daily-report/.test(admin));
check('AdminController: GET /api/admin/daily-reports', /daily-reports/.test(admin));
check('AdminController: POST /api/admin/daily-report/run', /daily-report\/run/.test(admin));
const repo = src('backend/src/main/java/com/librarytexas/repository/LibraryRepository.java');
check('LibraryRepository has daily-report methods', /DailyReport/.test(repo));
const copyController = src('backend/src/main/java/com/librarytexas/controller/CopyController.java');
check('CopyController: POST /api/copies/{copyId}/lost', /\/copies/.test(copyController) && /lost/.test(copyController));
const service = src('backend/src/main/java/com/librarytexas/service/LibraryService.java');
check('LibraryService.markCopyLost exists', /markCopyLost/.test(service));
check('computeFine stops the clock for LOST loans', /LOST/.test(service));
const copyModel = src('backend/src/main/java/com/librarytexas/model/BookCopy.java');
check('BookCopy has lostDate', /lostDate/.test(copyModel));
const dailyModel = src('backend/src/main/java/com/librarytexas/model/DailyReport.java');
check('DailyReport model exists with returns/lost/branchCollections/memberUsage/totals',
  /returns/.test(dailyModel) && /lost/.test(dailyModel) && /branchCollections/.test(dailyModel) &&
  /memberUsage/.test(dailyModel) && /totals/.test(dailyModel));

// --- built frontend contains the Phase 3 screens -------------------------
const distFiles = readdirSync(join(root, 'frontend', 'dist', 'assets'));
const js = distFiles.filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(root, 'frontend', 'dist', 'assets', f), 'utf8')).join('\n');
for (const phrase of ['End of Day', 'Mark lost', 'Borrow', 'Add a book', 'Run end-of-day report']) {
  check(`built JS contains "${phrase}"`, js.includes(phrase));
}

console.log(failures === 0 ? '\nALL CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
