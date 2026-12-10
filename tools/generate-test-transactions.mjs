// Test-transaction generator for Library System Texas (Phase 2).
// Run (full backfill):  node tools/generate-test-transactions.mjs [--reset]
// Run (one day only):  node tools/generate-test-transactions.mjs --date=YYYY-MM-DD
//
// FULL BACKFILL — generates ONE MONTH of realistic activity, Mon 2026-11-09
// .. Wed 2026-12-09 (31 days, ending today — backdated in one run):
//   - every day FIVE users log in at EVERY branch (5 branches x 5 users =
//     25 sessions/day). The 25 sessions are drawn from the 20 members
//     (10 PROFESSIONAL + 10 STUDENT); a member may log in at different
//     branches on different days, and 5 members log in twice a day (at two
//     branches) so all 20 get used every day. Rotation is seeded, so the
//     same 5 "doubled" members do not repeat every day.
//   - each session collects 2-3 books at the branch the user logged in to,
//     and books a 2-hour READING seat at that branch
//   - every borrowed book is returned; exactly 50% of returns are on time
//     (within the 7-day due date, $0 fine) and 50% are late (after the due
//     date, $1 per day late) — the split is exact over all RETURNED loans
//   - returns are ~50% at the borrow branch, ~50% at a different branch
//     (a returned copy moves to the return branch and is AVAILABLE there)
//   - 4 copies are marked LOST across 4 branches (2 while out on loan —
//     the loan closes as LOST, fine clock stops at the lost date — and 2
//     while AVAILABLE), so the data shows the LOST flow
//   - the 31 end-of-day reports are generated into daily-reports.json in
//     exactly the shape the 8:00 PM batch produces (see DailyReportService)
//
// SINGLE-DAY MODE (--date=YYYY-MM-DD) — generates ONE day's activity on
// top of the data already on disk. This is the interface the daily 4:00 AM
// run uses (a scheduled task on Muse's side calls this script with
// tomorrow's date; the backend runs NO 4 AM job — having both would
// double-generate each day). The mode:
//   - refuses if that date already has loans, seat bookings or a daily
//     report (a day is never generated twice)
//   - first returns the loans the simulation planned to return today
//     (kept in backend/data/simulation-state.json), then simulates the
//     day's 25 sessions (5 users per branch, 2-3 books each, one 2-hour
//     reading seat per session) and writes that day's end-of-day report
//   - loans still out at the end of the day stay ISSUED in loans.json and
//     their planned return dates live in simulation-state.json, so the
//     next day's run (or the Java backend's normal return flow) can close
//     them. The full backfill writes an empty simulation-state.json.
//
// Writes (JSON, so the data can later be uploaded to Oracle — never plain
// text files): loans.json, seat-bookings.json, book-copies.json (final copy
// state), daily-reports.json, simulation-state.json, wallets.json (the
// Phase 4 fines ledger, rebuilt from loans.json after every write — see
// tools/build-wallet.mjs). Does NOT touch
// members, branches, seats, books, authors or publishers.
//
// --reset restores the v2 baseline first (all 250 copies AVAILABLE, one
// copy of each book per branch; empty loans / seat-bookings / daily
// reports / simulation state) so a rerun never duplicates. Without --reset
// the full run refuses when generated data is already present.
//
// Seeded random (mulberry32) so reruns produce identical data. The
// single-day mode seeds from the date itself (YYYYMMDD), so a given day's
// sessions are the same no matter when the mode is run.
//
// VOLUME NOTE (why the data holds fewer borrows than 25 sessions x 2-3 books):
// a 50/50 on-time/late split with 7-day loans means every late loan stays
// out 8-10 days, and every late loan borrowed Nov 9-Dec 1 is still out on
// Dec 2. With only 250 copies, the late loans alone fill the pool: about
// 36 late loans a day would already need ~300 copies out at once. So the
// generator attempts 2-3 books per session (25 sessions/day) and the pool
// throttles placements — a borrow is skipped when no copy of any book is
// free at that branch at that moment (the library physically cannot lend a
// book it does not have) and logged. The sessions still happen, the seat
// bookings still happen (25/day), and the 50/50 split stays exact over the
// loans that were actually placed.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildWalletEntries } from './build-wallet.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = join(root, 'backend', 'data');
const args = process.argv.slice(2);
const RESET = args.includes('--reset');
const dateArg = args.find((a) => a.startsWith('--date='));
const SINGLE_DATE = dateArg ? dateArg.slice('--date='.length) : null;

const START = '2026-11-09';
const END = '2026-12-09';
const DAYS = 31;
const LOAN_DAYS = 7;
const DAILY_FINE = 1;
// A loan can only be late if its due date falls inside the window: loans
// borrowed Nov 9-Dec 1 (dayIndex < 23) have due dates Nov 16-Dec 8.
const LATE_CAPABLE_DAYS = 23;
// Provisional late probability by day. Early in the window (Nov 9-16) it
// is 0.65: late loans borrowed then do not return until Nov 17+, so a
// late-heavy early week would clog the 250-copy pool and leave days with
// almost no borrows — but it cannot be as low as 0.5 either, because the
// early week contributes the most borrows (the pool is empty) and the
// overall split needs the late count to run ABOVE the 50% target. From
// Nov 17 the late returns flow in, so the probability rises to 0.95 to
// build the late count — the last 8 days (Dec 2-9) can only be on time,
// because their due dates fall past the window. The fix-up pass makes the
// split exactly 50/50 over all RETURNED loans; because the provisional
// late count runs above the 50% target, the fix-up only ever converts
// late -> on-time (always safe). Calibrated from the Nov 9-Dec 9 run:
// the early week holds ~470 borrows and Nov 17-Dec 1 ~520, so 0.65/0.95
// puts the provisional late count ~80 above the target.
const lateProbabilityForDay = (dayIndex) => (dayIndex < 8 ? 0.65 : 0.95);
// The single-day mode (and the daily 4 AM run) has no window edge, so it
// designates half the new loans late, half on time, and the split stays
// ~50/50 over time without a fix-up.
const LATE_PROBABILITY_DAILY = 0.5;
const SESSIONS_PER_BRANCH = 5;
const START_TIMES = ['09:00', '10:00', '11:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00'];
// 4 copies marked LOST, one per branch, spread across the window.
// whileOnLoan: the copy is deliberately lent out 3 days before and the loan
// is closed as LOST on the lost date. Otherwise an AVAILABLE copy is lost.
const LOST_EVENTS = [
  { branchId: 1, date: '2026-11-13', whileOnLoan: true },
  { branchId: 2, date: '2026-11-20', whileOnLoan: true },
  { branchId: 3, date: '2026-11-27', whileOnLoan: false },
  { branchId: 4, date: '2026-12-04', whileOnLoan: false },
];
const STATE_FILE = 'simulation-state.json';

// --- seeded random ------------------------------------------------------
function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (n) => Math.floor(next() * n), // 0..n-1
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    shuffle: (arr) => {
      const x = [...arr];
      for (let i = x.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [x[i], x[j]] = [x[j], x[i]];
      }
      return x;
    },
  };
}

// --- date helpers (same rules as LibraryService.java) --------------------
const addDays = (iso, n) => {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};
const daysBetween = (a, b) =>
  Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);
const fineFor = (dueDate, endDate) => Math.max(0, daysBetween(dueDate, endDate)) * DAILY_FINE;
const toMinutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const dates = Array.from({ length: DAYS }, (_, i) => addDays(START, i));

// --- load ---------------------------------------------------------------
const load = (f) => JSON.parse(readFileSync(join(dataDir, f), 'utf8'));
const loadOr = (f, fallback) => (existsSync(join(dataDir, f)) ? load(f) : fallback);
const write = (f, rows) => writeFileSync(join(dataDir, f), JSON.stringify(rows, null, 2) + '\n');
const books = load('books.json');
const members = load('members.json');
const branches = load('branches.json');
// Lending branches only: branches.json may also carry a non-lending
// central branch (Central Library, lending: false, capacity 0 — added for
// Phase 4's wallet). Sessions, returns and reports only involve lending
// branches; the central branch holds no copies and no seats.
const lendingBranches = branches.filter((b) => b.lending !== false);
const seats = load('seats.json');
const readingSeats = seats.filter((s) => s.type === 'READING');

const branchName = (id) => branches.find((b) => b.branchId === id)?.branchName || `Branch #${id}`;
const memberById = (id) => members.find((m) => m.memberId === id);
const bookById = (id) => books.find((b) => b.bookId === id);

// --- baseline (v2) ------------------------------------------------------
function baselineCopies() {
  const copies = [];
  for (const book of books) {
    for (let branchId = 1; branchId <= 5; branchId++) {
      copies.push({
        copyId: (book.bookId - 1) * 5 + branchId,
        bookId: book.bookId,
        branchId,
        status: 'AVAILABLE',
        lostDate: null,
      });
    }
  }
  return copies;
}

// --- shared simulation helpers (full run + single-day mode) -------------
// 25 sessions a day: 5 users per branch, 5 DISTINCT users per branch. All
// 20 members are used every day and 5 of them log in twice (at two
// different branches); the doubled members rotate because the shuffle is
// seeded per run / per date. Construction: deal the shuffled members
// round-robin (4 rounds, one per branch per round), then give each branch
// a 5th user — the round-1 member of the next branch, who is not already
// at this branch.
function pickSessions(rng) {
  // Test sessions use members 1–20 only. Member 21+ are live accounts
  // created through the app (e.g. Sanjay Kumar, member 21) and must never
  // be dealt a test session — members.json now holds 21 members, so the
  // shuffle pool has to be filtered, not taken whole.
  const testMembers = members.filter((m) => m.memberId <= 20);
  const m = rng.shuffle(testMembers);
  const sessions = [];
  for (let b = 0; b < lendingBranches.length; b++) {
    for (let r = 0; r < 4; r++) {
      sessions.push({ memberId: m[r * lendingBranches.length + b].memberId, branchId: lendingBranches[b].branchId });
    }
    sessions.push({ memberId: m[(b + 1) % lendingBranches.length].memberId, branchId: lendingBranches[b].branchId });
  }
  return sessions;
}

// Find an AVAILABLE copy of a random book at the session's branch.
// booksBorrowedToday is the member's set for that day (no duplicate book
// for the same member on the same day, across both of their sessions).
function tryBorrowCopy(copies, branchId, rng, booksBorrowedToday) {
  for (let attempt = 0; attempt < 80; attempt++) {
    const bookId = 1 + rng.int(books.length);
    if (booksBorrowedToday.has(bookId)) continue;
    const copy = copies.find((c) => c.bookId === bookId && c.branchId === branchId && c.status === 'AVAILABLE');
    if (copy) return copy;
  }
  return null;
}

// Provisional return schedule, assigned at borrow time. Late loans return
// 1-2 days after the due date; on-time loans return 0-2 days after borrow.
// maxReturnDate clamps the return inside the backfill window (a late loan
// borrowed Dec 1 returns Dec 9 at the latest — still late, 1 day).
function planReturn(loanDate, rng, { lateProbability, canBeLate, maxReturnDate = null }) {
  const dueDate = addDays(loanDate, LOAN_DAYS);
  const late = canBeLate && rng.next() < lateProbability;
  let returnDate;
  if (late) {
    returnDate = addDays(dueDate, 1 + rng.int(2));
  } else {
    returnDate = addDays(loanDate, rng.int(3)); // 0-2 days
    if (returnDate > dueDate) returnDate = dueDate;
  }
  if (maxReturnDate && returnDate > maxReturnDate) returnDate = maxReturnDate;
  return { returnDate, late, dueDate };
}

// ~50% of returns at the borrow branch, ~50% at a different LENDING branch.
function pickReturnBranch(borrowBranchId, rng) {
  if (rng.next() < 0.5) return borrowBranchId;
  return rng.pick(lendingBranches.map((b) => b.branchId).filter((id) => id !== borrowBranchId));
}

// One 2-hour READING seat at the session's branch, no overlapping booking
// for the same seat on the same date.
function trySeatPlacement(bookings, branchId, date, rng) {
  const atBranch = readingSeats.filter((s) => s.branchId === branchId);
  for (let attempt = 0; attempt < 25; attempt++) {
    const seat = rng.pick(atBranch);
    const startTime = rng.pick(START_TIMES);
    const start = toMinutes(startTime);
    const clash = bookings.some((b) => {
      if (b.status !== 'ACTIVE' || b.seatId !== seat.seatId || b.date !== date) return false;
      const os = toMinutes(b.startTime);
      return start < os + b.durationHours * 60 && os < start + 2 * 60;
    });
    if (!clash) return { seat, startTime };
  }
  return null;
}

// Replay finalized events to an end-of-day copy snapshot.
function snapshotAtEndOf(events, day) {
  const snap = baselineCopies();
  const byId = new Map(snap.map((c) => [c.copyId, c]));
  for (const ev of events) {
    if (ev.date > day) break;
    if (ev.kind === 'issue') byId.get(ev.loan.copyId).status = 'ISSUED';
    else if (ev.kind === 'return') {
      const copy = byId.get(ev.loan.copyId);
      copy.status = 'AVAILABLE';
      copy.branchId = ev.loan.returnBranchId;
    } else {
      const copy = byId.get(ev.rec.copyId);
      copy.status = 'LOST';
      copy.lostDate = ev.rec.lostDate;
    }
  }
  return snap;
}

// Daily report in exactly the shape DailyReportService.java produces.
// lostToday: lost records for that date (empty in single-day mode).
function buildDailyReport(date, { loans, bookings, copiesSnapshot, lostToday }) {
  const copyById = new Map(copiesSnapshot.map((c) => [c.copyId, c]));
  const returns = loans
    .filter((l) => l.status === 'RETURNED' && l.returnDate === date)
    .sort((a, b) => a.loanId - b.loanId)
    .map((l) => {
      const copy = copyById.get(l.copyId);
      return {
        loanId: l.loanId,
        memberId: l.memberId,
        memberName: memberById(l.memberId).fullName,
        bookTitle: bookById(copy.bookId).title,
        copyId: l.copyId,
        borrowBranchId: l.borrowBranchId,
        borrowBranchName: branchName(l.borrowBranchId),
        returnBranchId: l.returnBranchId,
        returnBranchName: branchName(l.returnBranchId),
        loanDate: l.loanDate,
        dueDate: l.dueDate,
        returnDate: l.returnDate,
        fine: l.fine,
      };
    });
  const branchCollections = lendingBranches.map((b) => {
    const at = copiesSnapshot.filter((c) => c.branchId === b.branchId);
    return {
      branchId: b.branchId,
      branchName: b.branchName,
      totalCopies: at.length,
      availableCopies: at.filter((c) => c.status === 'AVAILABLE').length,
      issuedCopies: at.filter((c) => c.status === 'ISSUED').length,
      lostCopies: at.filter((c) => c.status === 'LOST').length,
    };
  });
  const memberUsage = members.map((m) => {
    const returnedToday = loans.filter(
      (l) => l.memberId === m.memberId && l.status === 'RETURNED' && l.returnDate === date,
    );
    const lostTodayFines = loans.filter(
      (l) => l.memberId === m.memberId && l.status === 'LOST' && l.returnDate === date,
    );
    const readingHours = bookings
      .filter((b) => b.memberId === m.memberId && b.date === date && b.status === 'ACTIVE')
      .filter((b) => readingSeats.some((s) => s.seatId === b.seatId))
      .reduce((n, b) => n + b.durationHours, 0);
    const computerHours = bookings
      .filter((b) => b.memberId === m.memberId && b.date === date && b.status === 'ACTIVE')
      .filter((b) => !readingSeats.some((s) => s.seatId === b.seatId))
      .reduce((n, b) => n + b.durationHours, 0);
    return {
      memberId: m.memberId,
      memberName: m.fullName,
      memberType: m.memberType,
      booksBorrowed: loans.filter((l) => l.memberId === m.memberId && l.loanDate === date).length,
      booksReturned: returnedToday.length,
      readingSeatHours: readingHours,
      computerHours,
      finesAccrued:
        returnedToday.reduce((n, l) => n + l.fine, 0) + lostTodayFines.reduce((n, l) => n + l.fine, 0),
    };
  });
  return {
    date,
    generatedAt: `${date}T20:00:00`,
    returns,
    lost: lostToday.map((r) => ({ ...r })),
    branchCollections,
    memberUsage,
    totals: {
      booksBorrowed: memberUsage.reduce((n, u) => n + u.booksBorrowed, 0),
      booksReturned: memberUsage.reduce((n, u) => n + u.booksReturned, 0),
      finesAccrued: memberUsage.reduce((n, u) => n + u.finesAccrued, 0),
      readingSeatHours: memberUsage.reduce((n, u) => n + u.readingSeatHours, 0),
      computerHours: memberUsage.reduce((n, u) => n + u.computerHours, 0),
      copiesLost: lostToday.length,
    },
  };
}

// --- full backfill ------------------------------------------------------
function runFull() {
  const existingLoans = load('loans.json');
  const existingBookings = load('seat-bookings.json');
  const existingReports = loadOr('daily-reports.json', []);
  if (!RESET && (existingLoans.length > 0 || existingBookings.length > 0 || existingReports.length > 0)) {
    console.error(
      'Generated data is already present (loans: ' + existingLoans.length +
      ', seat bookings: ' + existingBookings.length +
      ', daily reports: ' + existingReports.length + ').\n' +
      'Refusing to run again — rerun with --reset to restore the v2 baseline first:\n' +
      '  node tools/generate-test-transactions.mjs --reset',
    );
    process.exit(1);
  }
  const rng = makeRng(20261109);

  // Working state used for placement. The final copy state is recomputed
  // afterwards by replaying the finalized loans, so a fix-up that moves a
  // return date cannot leave the files inconsistent.
  const copies = baselineCopies();
  const copyById = new Map(copies.map((c) => [c.copyId, c]));
  const loans = [];
  const bookings = [];
  const lostRecords = []; // { copyId, bookTitle, branchId, branchName, memberId, memberName, loanId, lostDate, fine }
  let nextLoanId = 1;
  let nextBookingId = 1;
  let skippedBorrows = 0;
  let scheduledBorrows = 0;

  function issueCopy(memberId, copy, loanDate) {
    copy.status = 'ISSUED';
    const loan = {
      loanId: nextLoanId++,
      memberId,
      copyId: copy.copyId,
      loanDate,
      dueDate: addDays(loanDate, LOAN_DAYS),
      returnDate: null, // assigned below (provisional; fix-up pass finalizes)
      status: 'ISSUED', // becomes RETURNED once a return date is set, LOST if lost
      borrowBranchId: copy.branchId,
      returnBranchId: 0,
      fine: 0,
    };
    loans.push(loan);
    return loan;
  }

  function assignReturn(loan) {
    const dayIndex = dates.indexOf(loan.loanDate);
    const plan = planReturn(loan.loanDate, rng, {
      lateProbability: lateProbabilityForDay(dayIndex),
      canBeLate: dayIndex < LATE_CAPABLE_DAYS,
      maxReturnDate: END,
    });
    loan.returnDate = plan.returnDate;
    loan.returnBranchId = pickReturnBranch(loan.borrowBranchId, rng);
    loan.status = 'RETURNED';
    loan.fine = fineFor(loan.dueDate, loan.returnDate);
    return plan.late;
  }

  function closeLoanAsLost(loan, lostDate) {
    loan.status = 'LOST';
    loan.returnDate = lostDate;
    loan.returnBranchId = loan.borrowBranchId; // lost where it was borrowed from
    loan.fine = fineFor(loan.dueDate, lostDate);
    const copy = copyById.get(loan.copyId);
    copy.status = 'LOST';
    copy.lostDate = lostDate;
    lostRecords.push({
      copyId: copy.copyId,
      bookTitle: bookById(copy.bookId).title,
      branchId: copy.branchId,
      branchName: branchName(copy.branchId),
      memberId: loan.memberId,
      memberName: memberById(loan.memberId).fullName,
      loanId: loan.loanId,
      lostDate,
      fine: loan.fine,
    });
  }

  function markAvailableCopyLost(branchId, lostDate) {
    const available = copies.filter((c) => c.branchId === branchId && c.status === 'AVAILABLE');
    if (available.length > 0) {
      // Prefer a copy that was never borrowed in this run (cleaner story).
      const neverBorrowed = available.filter((c) => !loans.some((l) => l.copyId === c.copyId));
      const copy = rng.pick(neverBorrowed.length > 0 ? neverBorrowed : available);
      copy.status = 'LOST';
      copy.lostDate = lostDate;
      lostRecords.push({
        copyId: copy.copyId,
        bookTitle: bookById(copy.bookId).title,
        branchId: copy.branchId,
        branchName: branchName(copy.branchId),
        memberId: null,
        memberName: null,
        loanId: null,
        lostDate,
        fine: 0,
      });
      return true;
    }
    // No free copy at this branch (peak borrowing) — lose a copy that is out
    // on loan instead: close its loan as LOST, fine clock stops today.
    // NOTE: during simulation a loan's status is already its FINAL status
    // (RETURNED with a future returnDate), so "out on loan" is read from the
    // copy's working status, not the loan's status — and the loan to close
    // is the one CURRENTLY out on that copy (its latest loan), not any
    // earlier loan for the same copy.
    const outNow = [];
    for (const c of copies) {
      if (c.status !== 'ISSUED' || c.branchId !== branchId) continue;
      const current = loans
        .filter((l) => l.copyId === c.copyId)
        .sort((a, b) => (a.loanDate < b.loanDate ? -1 : a.loanDate > b.loanDate ? 1 : a.loanId - b.loanId))
        .pop();
      if (current) outNow.push(current);
    }
    if (outNow.length === 0) return false;
    closeLoanAsLost(rng.pick(outNow), lostDate);
    return true;
  }

  // For whileOnLoan events the copy is lent out 3 days before the lost date
  // (a forced loan, extra to that member's scheduled borrows that day) and
  // closed as LOST on the lost date. The first event (Nov 13) forces its loan
  // on Nov 10, the second day of the window.
  const lostPlan = LOST_EVENTS.map((e) => {
    let forceDate = addDays(e.date, -3);
    if (forceDate < START) forceDate = START;
    return { ...e, forceDate, loanId: null, copyId: null };
  });

  // --- day-by-day simulation --------------------------------------------
  for (let dayIndex = 0; dayIndex < DAYS; dayIndex++) {
    const date = dates[dayIndex];

    // 1) Lost events due today: close the forced loan, or lose an available copy.
    for (const event of lostPlan) {
      if (event.date !== date) continue;
      if (event.loanId) {
        const loan = loans.find((l) => l.loanId === event.loanId);
        if (loan && loan.status === 'ISSUED') {
          closeLoanAsLost(loan, date);
          continue;
        }
      }
      if (!markAvailableCopyLost(event.branchId, date)) {
        console.log(`  !! no AVAILABLE copy at branch ${event.branchId} to lose on ${date} — event skipped`);
      }
    }

    // 2) Returns due today free their copies (at the return branch).
    // A copy already LOST is never resurrected by a return. This must be
    // === (not <=): a return is processed exactly once, on its date.
    // A same-day return is freed immediately when the loan is issued (step
    // 4 below), because step 2 runs before the borrows. Using <= here
    // re-processes old returns every day and frees copies that are out
    // on a later loan.
    for (const loan of loans) {
      if (loan.status === 'RETURNED' && loan.returnDate === date) {
        const copy = copyById.get(loan.copyId);
        if (copy.status === 'LOST') continue;
        copy.status = 'AVAILABLE';
        copy.branchId = loan.returnBranchId;
      }
    }

    // 3) Forced loans for whileOnLoan events (lent on forceDate, lost 3 days later).
    for (const event of lostPlan) {
      if (!event.whileOnLoan || event.loanId) continue;
      if (date !== event.forceDate) continue;
      const available = copies.filter((c) => c.branchId === event.branchId && c.status === 'AVAILABLE');
      if (available.length === 0) {
        event.whileOnLoan = false; // degrade: lose an available copy on the date instead
        continue;
      }
      const copy = rng.pick(available);
      const member = rng.pick(members);
      const loan = issueCopy(member.memberId, copy, date);
      // No return date: this loan is closed as LOST on the lost date.
      loan.returnDate = null;
      loan.returnBranchId = 0;
      event.loanId = loan.loanId;
      event.copyId = copy.copyId;
    }

    // 4) Regular borrows: 25 sessions (5 users per branch), 2-3 books each.
    const sessions = pickSessions(rng);
    const borrowedByMember = new Map(); // memberId -> Set of bookIds borrowed today
    for (const session of sessions) {
      if (!borrowedByMember.has(session.memberId)) borrowedByMember.set(session.memberId, new Set());
      const booksBorrowedToday = borrowedByMember.get(session.memberId);
      const count = 2 + rng.int(2); // 2-3 books per session
      for (let n = 0; n < count; n++) {
        scheduledBorrows++;
        const copy = tryBorrowCopy(copies, session.branchId, rng, booksBorrowedToday);
        if (!copy) {
          skippedBorrows++;
          continue;
        }
        booksBorrowedToday.add(copy.bookId);
        const loan = issueCopy(session.memberId, copy, date);
        assignReturn(loan);
        if (loan.returnDate === date) {
          // Borrowed and returned the same day: free the copy right away so
          // the next session can use it. (Step 2 runs before the borrows,
          // so a same-day return would otherwise never be freed.)
          copy.status = 'AVAILABLE';
          copy.branchId = loan.returnBranchId;
        }
      }
    }

    // 5) Seat bookings: one 2-hour READING seat per session (25/day).
    for (const session of sessions) {
      const placed = trySeatPlacement(bookings, session.branchId, date, rng);
      if (!placed) {
        console.log(`  !! could not place a reading seat for member ${session.memberId} on ${date}`);
        continue;
      }
      bookings.push({
        bookingId: nextBookingId++,
        memberId: session.memberId,
        seatId: placed.seat.seatId,
        branchId: session.branchId,
        date,
        startTime: placed.startTime,
        durationHours: 2,
        status: 'ACTIVE',
      });
    }
  }

  // Any loan still ISSUED at this point has no return date assigned (should
  // only be the forced lost loans, already closed). Guard: close leftovers as
  // returned on their due date.
  for (const loan of loans) {
    if (loan.status === 'ISSUED') {
      loan.returnDate = loan.dueDate <= END ? loan.dueDate : END;
      loan.returnBranchId = loan.borrowBranchId;
      loan.status = 'RETURNED';
      loan.fine = fineFor(loan.dueDate, loan.returnDate);
    }
  }

  // --- fix-up pass: exactly 50/50 on-time/late over RETURNED loans -------
  // Late -> on-time is always safe (the copy frees sooner). On-time -> late
  // is only allowed when the copy's next loan starts after the new return
  // date, so no copy is ever double-issued.
  const returnedLoans = loans.filter((l) => l.status === 'RETURNED');
  const targetLate = Math.floor(returnedLoans.length / 2);
  const isLate = (l) => l.returnDate > l.dueDate;
  let lateCount = returnedLoans.filter(isLate).length;

  function nextLoanOfCopy(loan) {
    return loans
      .filter((l) => l.copyId === loan.copyId && l.loanId !== loan.loanId && l.loanDate > loan.loanDate)
      .sort((a, b) => (a.loanDate < b.loanDate ? -1 : 1))[0];
  }
  if (lateCount > targetLate) {
    let toConvert = lateCount - targetLate;
    for (const loan of rng.shuffle(returnedLoans.filter(isLate))) {
      if (toConvert === 0) break;
      loan.returnDate = addDays(loan.loanDate, rng.int(3));
      if (loan.returnDate > loan.dueDate) loan.returnDate = loan.dueDate;
      if (loan.returnDate > END) loan.returnDate = END;
      loan.fine = fineFor(loan.dueDate, loan.returnDate);
      toConvert--;
    }
    lateCount = returnedLoans.filter(isLate).length;
  }
  if (lateCount < targetLate) {
    let toConvert = targetLate - lateCount;
    // Never delay a return past the date its copy was lost: a lost copy
    // cannot be returned afterwards, and the replay would resurrect it.
    const lostByCopy = new Map(lostRecords.map((r) => [r.copyId, r.lostDate]));
    const candidates = rng.shuffle(
      returnedLoans.filter((l) => !isLate(l) && l.dueDate <= addDays(END, -1)),
    );
    for (const loan of candidates) {
      if (toConvert === 0) break;
      const newReturn = addDays(loan.dueDate, 1 + rng.int(2));
      if (newReturn > END) continue;
      const lostDate = lostByCopy.get(loan.copyId);
      if (lostDate && lostDate <= newReturn) continue; // copy was lost by then
      const next = nextLoanOfCopy(loan);
      if (next && next.loanDate <= newReturn) continue; // copy is out again — cannot delay
      loan.returnDate = newReturn;
      loan.fine = fineFor(loan.dueDate, loan.returnDate);
      toConvert--;
    }
    lateCount = returnedLoans.filter(isLate).length;
  }
  const onTimeCount = returnedLoans.length - lateCount;

  // --- final copy state: replay finalized events chronologically ----------
  const finalCopies = baselineCopies();
  const finalById = new Map(finalCopies.map((c) => [c.copyId, c]));
  const events = [];
  for (const loan of loans) {
    events.push({ date: loan.loanDate, seq: loan.loanId * 2, kind: 'issue', loan });
    if (loan.status === 'RETURNED') {
      events.push({ date: loan.returnDate, seq: loan.loanId * 2 + 1, kind: 'return', loan });
    }
  }
  for (const rec of lostRecords) {
    events.push({ date: rec.lostDate, seq: 100000 + rec.copyId, kind: 'lost', rec });
  }
  events.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.seq - b.seq));
  for (const ev of events) {
    if (ev.kind === 'issue') {
      const copy = finalById.get(ev.loan.copyId);
      copy.status = 'ISSUED';
    } else if (ev.kind === 'return') {
      const copy = finalById.get(ev.loan.copyId);
      copy.status = 'AVAILABLE';
      copy.branchId = ev.loan.returnBranchId;
    } else {
      const copy = finalById.get(ev.rec.copyId);
      copy.status = 'LOST';
      copy.lostDate = ev.rec.lostDate;
    }
  }

  // --- daily reports (same shape as DailyReportService.java) --------------
  const dailyReports = dates.map((date) =>
    buildDailyReport(date, {
      loans,
      bookings,
      copiesSnapshot: snapshotAtEndOf(events, date),
      lostToday: lostRecords.filter((r) => r.lostDate === date),
    }),
  );

  // --- write --------------------------------------------------------------
  loans.sort((a, b) => a.loanId - b.loanId);
  bookings.sort((a, b) => a.bookingId - b.bookingId);
  write('loans.json', loans);
  write('seat-bookings.json', bookings);
  write('book-copies.json', finalCopies);
  write('daily-reports.json', dailyReports);
  write(STATE_FILE, []); // nothing outstanding at the end of the backfill
  // Phase 4: rebuild the fines wallet from the loans just written.
  write('wallets.json', buildWalletEntries(loans, new Map(finalCopies.map((c) => [c.copyId, c]))));

  const crossBranch = returnedLoans.filter((l) => l.returnBranchId !== l.borrowBranchId).length;
  const totalFines = returnedLoans.reduce((n, l) => n + l.fine, 0);
  console.log(`Test transactions generated: ${START} .. ${END} (${DAYS} days)`);
  console.log(`  sessions: 25/day (5 users per branch), seat bookings: ${bookings.length} (all reading, 2h each)`);
  console.log(`  loans: ${loans.length} (RETURNED ${returnedLoans.length}, LOST ${loans.length - returnedLoans.length})`);
  console.log(`  returns on time: ${onTimeCount}, late: ${lateCount} (${(100 * lateCount / returnedLoans.length).toFixed(1)}% late)`);
  console.log(`  cross-branch returns: ${crossBranch} / ${returnedLoans.length}`);
  console.log(`  total fines: $${totalFines}`);
  console.log(`  copies lost: ${lostRecords.length} (${lostRecords.map((r) => `#${r.copyId}@${r.branchName}`).join(', ')})`);
  console.log(`  daily reports: ${dailyReports.length}`);
  console.log(`  borrows scheduled: ${scheduledBorrows}, skipped (no copy free): ${skippedBorrows}`);
  console.log(
    `  final copies per branch: ` +
      branches.map((b) => `${b.branchName} ${finalCopies.filter((c) => c.branchId === b.branchId).length}`).join(', '),
  );
  console.log(
    `  final copy status: AVAILABLE ${finalCopies.filter((c) => c.status === 'AVAILABLE').length}, ` +
      `ISSUED ${finalCopies.filter((c) => c.status === 'ISSUED').length}, ` +
      `LOST ${finalCopies.filter((c) => c.status === 'LOST').length}`,
  );
}

// --- single-day mode ------------------------------------------------------
// Generates one day's activity on top of the data already on disk — the
// interface the daily 4:00 AM run calls (see the header). No --reset here:
// the day must not already exist in the data.
function runSingleDay(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date + 'T12:00:00'))) {
    console.error(`--date must be a valid YYYY-MM-DD date (got "${date}").`);
    process.exit(1);
  }
  const loans = load('loans.json');
  const bookings = load('seat-bookings.json');
  const copies = load('book-copies.json');
  const reports = loadOr('daily-reports.json', []);
  const state = loadOr(STATE_FILE, []);
  if (
    loans.some((l) => l.loanDate === date) ||
    bookings.some((b) => b.date === date) ||
    reports.some((r) => r.date === date)
  ) {
    console.error(
      `Date ${date} already has generated data (loans, seat bookings or a daily report). ` +
        'Refusing to generate it twice.\n' +
        'To redo everything from scratch: node tools/generate-test-transactions.mjs --reset',
    );
    process.exit(1);
  }
  // Seed from the date itself, so a given day's sessions are the same no
  // matter when the mode is run.
  const rng = makeRng(Number(date.replaceAll('-', '')));
  const copyById = new Map(copies.map((c) => [c.copyId, c]));
  let nextLoanId = loans.reduce((m, l) => Math.max(m, l.loanId), 0) + 1;
  let nextBookingId = bookings.reduce((m, b) => Math.max(m, b.bookingId), 0) + 1;
  let skippedBorrows = 0;
  let scheduledBorrows = 0;
  let borrowedToday = 0;

  // 1) Return the loans the simulation planned to return today.
  let returnedToday = 0;
  const newState = [];
  for (const entry of state) {
    if (entry.plannedReturnDate !== date) {
      newState.push(entry);
      continue;
    }
    const loan = loans.find((l) => l.loanId === entry.loanId);
    if (!loan || loan.status !== 'ISSUED') {
      console.log(`  !! planned return for loan #${entry.loanId} on ${date} skipped (loan not out)`);
      continue;
    }
    loan.status = 'RETURNED';
    loan.returnDate = date;
    loan.returnBranchId = entry.plannedReturnBranchId;
    loan.fine = fineFor(loan.dueDate, date);
    const copy = copyById.get(loan.copyId);
    copy.status = 'AVAILABLE';
    copy.branchId = entry.plannedReturnBranchId;
    returnedToday++;
  }

  // 2) Today's 25 sessions: 5 users per branch, 2-3 books each.
  const sessions = pickSessions(rng);
  const borrowedByMember = new Map();
  for (const session of sessions) {
    if (!borrowedByMember.has(session.memberId)) borrowedByMember.set(session.memberId, new Set());
    const booksBorrowedToday = borrowedByMember.get(session.memberId);
    const count = 2 + rng.int(2);
    for (let n = 0; n < count; n++) {
      scheduledBorrows++;
      const copy = tryBorrowCopy(copies, session.branchId, rng, booksBorrowedToday);
      if (!copy) {
        skippedBorrows++;
        continue;
      }
      booksBorrowedToday.add(copy.bookId);
      copy.status = 'ISSUED';
      const plan = planReturn(date, rng, {
        lateProbability: LATE_PROBABILITY_DAILY,
        canBeLate: true,
      });
      const loan = {
        loanId: nextLoanId++,
        memberId: session.memberId,
        copyId: copy.copyId,
        loanDate: date,
        dueDate: plan.dueDate,
        returnDate: null,
        status: 'ISSUED',
        borrowBranchId: copy.branchId,
        returnBranchId: 0,
        fine: 0,
      };
      loans.push(loan);
      borrowedToday++;
      if (plan.returnDate === date) {
        // On-time loan returning the same day: close it right away.
        loan.status = 'RETURNED';
        loan.returnDate = date;
        loan.returnBranchId = pickReturnBranch(loan.borrowBranchId, rng);
        loan.fine = fineFor(loan.dueDate, date);
        copy.status = 'AVAILABLE';
        copy.branchId = loan.returnBranchId;
      } else {
        newState.push({
          loanId: loan.loanId,
          plannedReturnDate: plan.returnDate,
          plannedReturnBranchId: pickReturnBranch(loan.borrowBranchId, rng),
          late: plan.late,
        });
      }
    }
  }

  // 3) Seat bookings: one 2-hour READING seat per session (25/day).
  let seatsToday = 0;
  for (const session of sessions) {
    const placed = trySeatPlacement(bookings, session.branchId, date, rng);
    if (!placed) {
      console.log(`  !! could not place a reading seat for member ${session.memberId} on ${date}`);
      continue;
    }
    bookings.push({
      bookingId: nextBookingId++,
      memberId: session.memberId,
      seatId: placed.seat.seatId,
      branchId: session.branchId,
      date,
      startTime: placed.startTime,
      durationHours: 2,
      status: 'ACTIVE',
    });
    seatsToday++;
  }

  // 4) Today's end-of-day report (the current copy state IS the end-of-day
  // snapshot; no copies are lost in single-day mode).
  const report = buildDailyReport(date, {
    loans,
    bookings,
    copiesSnapshot: copies,
    lostToday: [],
  });
  const existing = reports.findIndex((r) => r.date === date);
  if (existing >= 0) reports[existing] = report;
  else reports.push(report);
  reports.sort((a, b) => (a.date < b.date ? -1 : 1));

  loans.sort((a, b) => a.loanId - b.loanId);
  bookings.sort((a, b) => a.bookingId - b.bookingId);
  write('loans.json', loans);
  write('seat-bookings.json', bookings);
  write('book-copies.json', copies);
  write('daily-reports.json', reports);
  write(STATE_FILE, newState);
  // Phase 4: rebuild the fines wallet from the loans just written.
  write('wallets.json', buildWalletEntries(loans, copyById));

  console.log(`Single day generated: ${date}`);
  console.log(`  sessions: 25 (5 per branch), books borrowed: ${borrowedToday}, skipped (no copy free): ${skippedBorrows}`);
  console.log(`  loans returned today (planned): ${returnedToday}`);
  console.log(`  seat bookings: ${seatsToday} (all reading, 2h each)`);
  console.log(
    `  daily report: ${date} (booksBorrowed ${report.totals.booksBorrowed}, ` +
      `booksReturned ${report.totals.booksReturned}, fines $${report.totals.finesAccrued})`,
  );
  console.log(`  planned returns still outstanding: ${newState.length}`);
}

if (SINGLE_DATE) runSingleDay(SINGLE_DATE);
else runFull();
