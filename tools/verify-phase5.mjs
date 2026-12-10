// Verification for Library System Texas Phase 5. Run: node tools/verify-phase5.mjs
// Checks search by category/author, free-copy counts, edit book, the seat
// map, the one-time loan-renewal rule (once only + waiting rule), the
// borrowed-vs-returned chart, print, the member wallet, monthly finance,
// branch comparison, and the Phase 5 Java + frontend code + preview shim.
// The Java backend itself cannot be compiled on this VM (no Java/Maven),
// so the backend checks below are source-level; the first `mvn spring-boot:run`
// on Windows is the real backend test. Run `npm run build` in frontend/
// first — the built-JS checks below need frontend/dist/ — and rebuild the
// standalone preview (`node tools/build-standalone-preview.mjs`) first.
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
const readSrc = (f) => readFileSync(join(root, f), 'utf8');

const branches = load('branches.json');
const books = load('books.json');
const copies = load('book-copies.json');
const loans = load('loans.json');
const members = load('members.json');
const seats = load('seats.json');
const seatBookings = load('seat-bookings.json');
const wallet = load('wallets.json');
const dailyReports = load('daily-reports.json');
const copyById = new Map(copies.map((c) => [c.copyId, c]));
const lendingBranches = branches.filter((b) => b.lending !== false);
// Frozen test set vs live activity: the 31-day test data used members 1-20
// only. Real members (memberId 21+, added through the app) sit on top of
// it, so exact test-data counts below use the test subset, and live loans /
// bookings get their own validity checks instead of breaking the counts.
const testLoans = loans.filter((l) => l.memberId <= 20);
const testBookings = seatBookings.filter((b) => b.memberId <= 20);
// The backfill covers Nov 9–Dec 9; the daily 4:00 AM automation adds one
// generated day at a time from Dec 10, so counts below are window-aware.
const simState = load('simulation-state.json');
const simLoanIds = new Set(simState.map((e) => e.loanId));
const lastDate = dailyReports[dailyReports.length - 1].date;
const laterDates = dailyReports.map((r) => r.date).filter((d) => d > '2026-12-09');

// --- data state: renewal now has live loans to act on --------------------
check('no loan has renewed=true yet (all loans predate Phase 5)',
  loans.every((l) => l.renewed === undefined || l.renewed === false));
const issuedNow = loans.filter((l) => l.status === 'ISSUED');
check('ISSUED loans are live activity or test loans not yet due (planned return in simulation-state)',
  issuedNow.every((l) => !l.renewed && l.dueDate === addDays(l.loanDate, 7) && l.returnDate === null &&
    (l.memberId > 20 || simLoanIds.has(l.loanId))),
  `${issuedNow.length} issued`);

// --- renewal rule: source -------------------------------------------------
const loanJava = readSrc('backend/src/main/java/com/librarytexas/model/Loan.java');
check('Loan has a renewed flag (isRenewed/setRenewed)',
  loanJava.includes('private boolean renewed') && loanJava.includes('isRenewed')
    && loanJava.includes('setRenewed'));
const service = readSrc('backend/src/main/java/com/librarytexas/service/LibraryService.java');
check('LibraryService: RENEWAL_DAYS = 7 (same as the loan period)',
  service.includes('RENEWAL_DAYS = 7'));
check('LibraryService.renewLoan exists and requires the loan to be ISSUED',
  service.includes('renewLoan') && service.includes('"ISSUED".equalsIgnoreCase(loan.getStatus())'));
check('LibraryService.renewLoan refuses a second renewal (already renewed)',
  service.includes('loan.isRenewed()') && service.includes('already renewed once'));
check('LibraryService.renewLoan: new due date is 7 days after the later of due date and today',
  service.includes('loan.getDueDate().isAfter(LocalDate.now()) ? loan.getDueDate() : LocalDate.now()')
    && service.includes('base.plusDays(RENEWAL_DAYS)'));
check('LibraryService.renewLoan: waiting = zero AVAILABLE copies AND another member has this book out',
  service.includes('available == 0') && service.includes('someoneWaiting')
    && service.includes('l.getMemberId() != loan.getMemberId()'));
const loanCtl = readSrc('backend/src/main/java/com/librarytexas/controller/LoanController.java');
check('LoanController: POST /api/loans/{loanId}/renew',
  loanCtl.includes('/{loanId}/renew') && loanCtl.includes('renewLoan'));

// --- renewal rule: replay the documented rule on the data ----------------
// Mirrors LibraryService.renewLoan exactly: ISSUED only, once only, blocked
// when no AVAILABLE copy of the book exists AND another member has it out.
function renewalDecision(loan, allLoans, allCopies) {
  if (loan.status !== 'ISSUED') return 'not-issued';
  if (loan.renewed) return 'already-renewed';
  const bookId = allCopies.find((c) => c.copyId === loan.copyId)?.bookId;
  const available = allCopies.filter((c) => c.bookId === bookId && c.status === 'AVAILABLE').length;
  const waiting = available === 0 && allLoans.some((l) =>
    l.status === 'ISSUED' && l.loanId !== loan.loanId && l.memberId !== loan.memberId
      && allCopies.find((c) => c.copyId === l.copyId)?.bookId === bookId);
  return waiting ? 'waiting' : 'allowed';
}
const sampleLoan = { ...loans[0], status: 'ISSUED', renewed: false };
check('rule case A: an ISSUED loan with copies free can be renewed',
  renewalDecision(sampleLoan, loans, copies) === 'allowed');
const bookOfSample = copyById.get(sampleLoan.copyId).bookId;
const copiesAllOut = copies.map((c) => (c.bookId === bookOfSample ? { ...c, status: 'ISSUED' } : c));
const otherLoan = { ...loans[1], loanId: 999001, memberId: loans[0].memberId === 1 ? 2 : 1, status: 'ISSUED', copyId: copiesAllOut.find((c) => c.bookId === bookOfSample).copyId };
check('rule case B: blocked when no copy is free AND another member has this book out',
  renewalDecision(sampleLoan, [...loans, otherLoan], copiesAllOut) === 'waiting');
check('rule case C: no second renewal once renewed=true',
  renewalDecision({ ...sampleLoan, renewed: true }, loans, copies) === 'already-renewed');
check('rule case D: a RETURNED loan cannot be renewed',
  renewalDecision(loans[0], loans, copies) === 'not-issued');
// Due-date math: base = later of due date and today, +7 days.
function addDays(iso, n) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const renewBase = (due, today) => (due > today ? due : today);
check('rule case E: renewing an overdue loan gives 7 days from today (due 2026-12-01, today 2026-12-09 -> 2026-12-16)',
  addDays(renewBase('2026-12-01', '2026-12-09'), 7) === '2026-12-16');
check('rule case F: renewing early extends from the due date (due 2026-12-20 -> 2026-12-27)',
  addDays(renewBase('2026-12-20', '2026-12-09'), 7) === '2026-12-27');

// --- seat map: counts match seats.json / seat-bookings.json --------------
check('350 seats: 70 per lending branch (50 reading + 20 computer)',
  seats.length === 350 && lendingBranches.every((b) => {
    const at = seats.filter((s) => s.branchId === b.branchId);
    return at.length === 70
      && at.filter((s) => s.type === 'READING').length === 50
      && at.filter((s) => s.type === 'COMPUTER').length === 20;
  }), `${seats.length} seats`);
check('every seat booking references an existing seat, branch and member',
  seatBookings.every((bk) => seats.some((s) => s.seatId === bk.seatId)
    && branches.some((b) => b.branchId === bk.branchId)
    && members.some((m) => m.memberId === bk.memberId)));
const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
let overlap = false;
const activeBookings = seatBookings.filter((b) => b.status === 'ACTIVE');
for (let i = 0; i < activeBookings.length && !overlap; i++) {
  for (let j = i + 1; j < activeBookings.length; j++) {
    const a = activeBookings[i]; const b = activeBookings[j];
    if (a.seatId !== b.seatId || a.date !== b.date) continue;
    const aEnd = toMin(a.startTime) + a.durationHours * 60;
    const bEnd = toMin(b.startTime) + b.durationHours * 60;
    if (toMin(a.startTime) < bEnd && toMin(b.startTime) < aEnd) { overlap = true; break; }
  }
}
check('no overlapping ACTIVE bookings on the same seat + date (reading 2h, computer 1h)',
  !overlap, `${activeBookings.length} active bookings`);
check('test seat bookings are all 2-hour reading bookings (25/day in the backfill, 20–25/day after)',
  testBookings.every((b) => b.durationHours === 2)
    && testBookings.filter((b) => b.date <= '2026-12-09').length === 775
    && laterDates.every((d) => {
      const n = testBookings.filter((b) => b.date === d).length;
      return n >= 20 && n <= 25;
    }),
  `${testBookings.length} test bookings + ${seatBookings.length - testBookings.length} live`);

// --- member wallet + monthly finance totals match wallets.json -----------
const walletTotal = wallet.reduce((n, e) => n + e.fineAmount, 0);
check('wallet grand total is $938', walletTotal === 938, `$${walletTotal}`);
const perMemberPaid = new Map();
for (const e of wallet) perMemberPaid.set(e.memberId, (perMemberPaid.get(e.memberId) || 0) + e.fineAmount);
const perMemberSum = [...perMemberPaid.values()].reduce((n, v) => n + v, 0);
check('per-member paid sums add to the wallet grand total',
  perMemberSum === walletTotal, `${perMemberPaid.size} members, $${perMemberSum}`);
const memberPaidMatchesLoans = [...perMemberPaid.entries()].every(([memberId, paid]) => {
  const fromLoans = loans.filter((l) => l.memberId === memberId && l.status === 'RETURNED' && l.fine > 0)
    .reduce((n, l) => n + l.fine, 0);
  return paid === fromLoans;
});
check("each member's paid total equals the fines on their own returned loans", memberPaidMatchesLoans);
const months = {};
for (const e of wallet) {
  const m = e.date.slice(0, 7);
  months[m] = months[m] || { total: 0, entries: 0, byBranch: {} };
  months[m].total += e.fineAmount; months[m].entries += 1;
  months[m].byBranch[e.branchId] = (months[m].byBranch[e.branchId] || 0) + e.fineAmount;
}
check('monthly summary: Nov 2026 $591 + Dec 2026 $347 = $938',
  Object.keys(months).length === 2 && months['2026-11']?.total === 591
    && months['2026-12']?.total === 347
    && months['2026-11'].total + months['2026-12'].total === walletTotal,
  Object.entries(months).map(([m, v]) => `${m} $${v.total}`).join(', '));
check('each month\'s per-branch sums add to that month\'s total',
  Object.values(months).every((v) =>
    Object.values(v.byBranch).reduce((n, x) => n + x, 0) === v.total));

// --- branch comparison: per-branch loan totals ---------------------------
const perBranchLoans = new Map();
for (const l of testLoans) perBranchLoans.set(l.borrowBranchId, (perBranchLoans.get(l.borrowBranchId) || 0) + 1);
const branchLoanSum = [...perBranchLoans.values()].reduce((n, v) => n + v, 0);
check('per-branch test loan totals add to all test loans',
  branchLoanSum === testLoans.length && lendingBranches.every((b) => (perBranchLoans.get(b.branchId) || 0) > 0),
  lendingBranches.map((b) => `${b.branchName} ${perBranchLoans.get(b.branchId) || 0}`).join(', '));
const topBookOk = lendingBranches.every((b) => {
  const counts = {};
  for (const l of loans.filter((x) => x.borrowBranchId === b.branchId)) {
    const bid = copyById.get(l.copyId)?.bookId;
    if (bid) counts[bid] = (counts[bid] || 0) + 1;
  }
  const top = Object.entries(counts).sort((a, c) => c[1] - a[1])[0];
  return top && top[1] > 0;
});
check('every branch has a most-borrowed book (loans > 0)', topBookOk);
const topMemberOk = lendingBranches.every((b) => {
  const counts = {};
  for (const l of loans.filter((x) => x.borrowBranchId === b.branchId)) {
    counts[l.memberId] = (counts[l.memberId] || 0) + 1;
  }
  const top = Object.entries(counts).sort((a, c) => c[1] - a[1])[0];
  return top && top[1] > 0;
});
check('every branch has a most-active member (loans > 0)', topMemberOk);

// --- end-of-day totals: chart source -------------------------------------
const reportDates = dailyReports.map((r) => r.date);
const expectedDates = [];
for (let d = new Date('2026-11-09T12:00:00'); d <= new Date(lastDate + 'T12:00:00'); d.setDate(d.getDate() + 1)) expectedDates.push(d.toISOString().slice(0, 10));
check('one daily report per day Nov 9 through latest',
  JSON.stringify(reportDates) === JSON.stringify(expectedDates),
  `${dailyReports.length} reports through ${lastDate}`);
const sumBorrowed = dailyReports.reduce((n, r) => n + r.totals.booksBorrowed, 0);
const sumReturned = dailyReports.reduce((n, r) => n + r.totals.booksReturned, 0);
const sumFines = dailyReports.reduce((n, r) => n + r.totals.finesAccrued, 0);
const sumLost = dailyReports.reduce((n, r) => n + r.totals.copiesLost, 0);
const returnedTest = testLoans.filter((l) => l.status === 'RETURNED').length;
const lostTest = testLoans.filter((l) => l.status === 'LOST');
const finesTest = testLoans.filter((l) => l.status !== 'ISSUED').reduce((n, l) => n + l.fine, 0);
check('daily-report totals match the test loans',
  sumBorrowed === testLoans.length && sumReturned === returnedTest && sumFines === finesTest && sumLost === lostTest.length,
  `borrowed ${sumBorrowed}, returned ${sumReturned}, fines $${sumFines}, lost ${sumLost}`);

// --- README + data model --------------------------------------------------
const readme = readSrc('README.md');
check('README has a Phase 5 section', readme.includes('## What it does (Phase 5'));
check('README states the renewal rule (once, 7 extra days, blocked when another member is waiting)',
  readme.replace(/\s+/g, ' ').includes('renew a loan **once**, for **7 extra days**')
    && readme.replace(/\s+/g, ' ').includes('blocked when another member is waiting'));
check('README has Phase 1–4 headings and no leftover Stage 5 / v3 / v2 labels',
  readme.includes('## What it does (Phase 2)') && readme.includes('## What it does (Phase 4')
    && readme.includes('## Phase 3 — test transactions')
    && !readme.includes('Stage 5') && !readme.includes('(v3') && !readme.includes('What it does (v2)')
    && !readme.includes('What it does (v3'));
check('README API table lists the new endpoints (availability, PUT book, renew, wallet, monthly, comparison, totals)',
  readme.includes('/api/books/availability') && readme.includes('PUT | `/api/books/{id}`')
    && readme.includes('/api/loans/{id}/renew') && readme.includes('/api/members/{id}/wallet')
    && readme.includes('/api/admin/finance/monthly') && readme.includes('/api/admin/super-admin/comparison')
    && readme.includes('/api/admin/daily-reports/totals'));
const dataModel = readSrc('docs/data-model.md');
check('data-model.md has Phase 5 notes (renewed flag, edit book, derived summaries)',
  dataModel.includes('## Phase 5 notes') && dataModel.includes('renewed')
    && dataModel.includes('deleteBookCopy'));
check('data-model.md phase refs renamed (no old Phase 2/3 labels for test data / wallet)',
  !dataModel.includes('## Phase 3 notes') && !dataModel.includes('Daily reports (Phase 2)')
    && !dataModel.includes('Test-data generator rules (Phase 2)')
    && dataModel.includes('## Daily reports (Phase 3)')
    && dataModel.includes('## Test-data generator rules (Phase 3)'));

// --- backend source: new models + endpoints -------------------------------
for (const model of ['BookAvailability', 'MemberWallet', 'MonthlyFinance', 'BranchComparison', 'DailyTotal']) {
  check(`model ${model}.java exists`,
    existsSync(join(root, `backend/src/main/java/com/librarytexas/model/${model}.java`)));
}
check('LibraryService.listBooks filters by search + category + authorId',
  service.includes('listBooks(String search, String category, Integer authorId)'));
check('LibraryService.bookAvailability exists (Free counts, optional branch)',
  service.includes('bookAvailability(Integer branchId)'));
check('LibraryService.updateBook exists (raises copies at Irving, removes AVAILABLE only)',
  service.includes('updateBook(int bookId, Book changes)')
    && service.includes('only " + removable.size() + " AVAILABLE copy/copies can be removed'));
check('LibraryService.memberWallet + monthlyFinance + branchComparison exist',
  service.includes('memberWallet(int memberId)') && service.includes('monthlyFinance()')
    && service.includes('branchComparison()'));
const repo = readSrc('backend/src/main/java/com/librarytexas/repository/LibraryRepository.java');
const jsonRepo = readSrc('backend/src/main/java/com/librarytexas/repository/JsonLibraryRepository.java');
check('LibraryRepository + JsonLibraryRepository have deleteBookCopy',
  repo.includes('deleteBookCopy') && jsonRepo.includes('deleteBookCopy'));
const dailySvc = readSrc('backend/src/main/java/com/librarytexas/service/DailyReportService.java');
check('DailyReportService.listTotals exists (one day\'s totals per report)',
  dailySvc.includes('listTotals()') && dailySvc.includes('new DailyTotal('));
const bookCtl = readSrc('backend/src/main/java/com/librarytexas/controller/BookController.java');
check('BookController: list filters + GET /api/books/availability + PUT /api/books/{id}',
  bookCtl.includes('/availability') && bookCtl.includes('@PutMapping')
    && bookCtl.includes('updateBook'));
const memberCtl = readSrc('backend/src/main/java/com/librarytexas/controller/MemberController.java');
check('MemberController: GET /api/members/{id}/wallet',
  memberCtl.includes('/{memberId}/wallet') && memberCtl.includes('memberWallet'));
const adminCtl = readSrc('backend/src/main/java/com/librarytexas/controller/AdminController.java');
check('AdminController: GET daily-reports/totals + finance/monthly + super-admin/comparison',
  adminCtl.includes('/daily-reports/totals') && adminCtl.includes('/finance/monthly')
    && adminCtl.includes('/super-admin/comparison'));

// --- frontend source ------------------------------------------------------
const apiJs = readSrc('frontend/src/api.js');
check('api.js: listBooks filters, updateBook, bookAvailability, getMemberWallet, renewLoan, getDailyTotals, getMonthlyFinance, getBranchComparison',
  apiJs.includes('listBooks') && apiJs.includes('category') && apiJs.includes('authorId')
    && apiJs.includes('updateBook') && apiJs.includes('bookAvailability')
    && apiJs.includes('getMemberWallet') && apiJs.includes('renewLoan')
    && apiJs.includes('getDailyTotals') && apiJs.includes('getMonthlyFinance')
    && apiJs.includes('getBranchComparison'));
const booksPage = readSrc('frontend/src/pages/BooksPage.jsx');
check('BooksPage: category + author filters, Free column, Edit book panel',
  booksPage.includes('category') && booksPage.includes('authorId')
    && booksPage.includes('Free') && booksPage.includes('Edit book'));
const memberPage = readSrc('frontend/src/pages/MemberPage.jsx');
check('MemberPage: seat map, My wallet section, Renew button on issued loans',
  memberPage.includes('SeatMap') && memberPage.includes('My wallet')
    && memberPage.includes('Renew') && memberPage.includes('Renewed'));
check('SeatMap.jsx exists (green free / red busy, reading 2h, computer 1h)',
  existsSync(join(root, 'frontend/src/pages/SeatMap.jsx'))
    && readSrc('frontend/src/pages/SeatMap.jsx').includes('busySet'));
const eodPage = readSrc('frontend/src/pages/EndOfDayPage.jsx');
check('EndOfDayPage: Print report button + borrowed-vs-returned SVG chart (MonthChart)',
  eodPage.includes('Print report') && eodPage.includes('window.print()')
    && eodPage.includes('MonthChart'));
const adminPage = readSrc('frontend/src/pages/AdminOverviewPage.jsx');
check('AdminOverviewPage: Monthly collections table + Branch comparison panels + seat map',
  adminPage.includes('Monthly collections') && adminPage.includes('Branch comparison')
    && adminPage.includes('SeatMap'));
const css = readSrc('frontend/src/styles.css');
check('styles.css: seat-map + chart styles + print rules hiding chrome',
  css.includes('.seat-map') && css.includes('.chart-wrap') && css.includes('@media print'));

// --- preview shim ---------------------------------------------------------
const shim = readSrc('tools/build-standalone-preview.mjs');
check('preview shim: renew handler + daily-reports/totals + finance/monthly + super-admin/comparison + availability + wallet + PUT book',
  shim.includes("parts[3] === 'renew'") && shim.includes("parts[3] === 'totals'")
    && shim.includes("parts[3] === 'monthly'") && shim.includes("parts[3] === 'comparison'")
    && shim.includes("parts[2] === 'availability'") && shim.includes("parts[3] === 'wallet'")
    && shim.includes("method === 'PUT'"));
// The banner is a living "current phase" label: Phase 6 moved it on, so
// this now expects the current banner (the Phase 6 verifier owns it).
check('preview shim banner says Compact preview (Phase 6)',
  shim.includes('Compact preview (Phase 6)'));

// --- built frontend -------------------------------------------------------
const distDir = join(root, 'frontend', 'dist', 'assets');
if (!existsSync(distDir)) {
  check('frontend/dist exists (run npm run build first)', false);
} else {
  const jsFiles = readdirSync(distDir).filter((f) => f.endsWith('.js'));
  const js = jsFiles.map((f) => readFileSync(join(distDir, f), 'utf8')).join('\n');
  for (const phrase of ['Seat map', 'Renew', 'My wallet', 'Monthly', 'Print report', 'Branch comparison', 'Edit book']) {
    check(`built JS contains "${phrase}"`, js.includes(phrase));
  }
}

// --- generated preview + report -------------------------------------------
const previewPath = join(process.env.HOME || '', 'workspace', 'library-system-texas-standalone.html');
check('standalone preview HTML exists and carries the Phase 6 banner',
  existsSync(previewPath) && readFileSync(previewPath, 'utf8').includes('Compact preview (Phase 6)'),
  existsSync(previewPath) ? '' : 'rebuild with: node tools/build-standalone-preview.mjs');
const eodHtmlPath = join(process.env.HOME || '', 'workspace', 'library-end-of-day-report-2026-12-09.html');
check('end-of-day report HTML exists and has the Print report button',
  existsSync(eodHtmlPath) && readFileSync(eodHtmlPath, 'utf8').includes('Print report'),
  existsSync(eodHtmlPath) ? '' : 'regenerate with: node tools/render-eod-report.mjs');

console.log(failures === 0 ? '\nALL CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
