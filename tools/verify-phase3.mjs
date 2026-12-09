// Verification for Library System Texas Phase 4 (file keeps its old name verify-phase3.mjs). Run: node tools/verify-phase3.mjs
// Checks the branch wallets (wallets.json), the Finance + Super Admin
// summaries, the Central Library hub, the LOST vs STOLEN split, the warm
// library look, and the Phase 4 Java + frontend code.
// The Java backend itself cannot be compiled on this VM (no Java/Maven),
// so the backend checks below are source-level; the first `mvn spring-boot:run`
// on Windows is the real backend test. Run `npm run build` in frontend/
// first — the built-JS checks below need frontend/dist/.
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
const loans = load('loans.json');
const copies = load('book-copies.json');
const books = load('books.json');
const dailyReports = load('daily-reports.json');
const wallet = existsSync(join(dataDir, 'wallets.json')) ? load('wallets.json') : null;
const copyById = new Map(copies.map((c) => [c.copyId, c]));
const branchName = (id) => branches.find((b) => b.branchId === id)?.branchName || `Branch #${id}`;
const lendingBranches = branches.filter((b) => b.lending !== false);

// --- central branch ------------------------------------------------------
check('branches.json has 6 branches (5 lending + Central Library)', branches.length === 6, `${branches.length}`);
const central = branches.find((b) => b.branchId === 6);
check('Central Library is branch 6, central: true, lending: false, capacity 0',
  !!central && central.branchName === 'Central Library' && central.central === true
    && central.lending === false && central.capacity === 0,
  central ? JSON.stringify(central) : 'missing');
check('exactly 5 lending branches: Irving, Ranchview, MacArthur, Louise Valley, Central Park',
  lendingBranches.length === 5
    && ['Irving', 'Ranchview', 'MacArthur', 'Louise Valley', 'Central Park']
      .every((n, i) => lendingBranches[i]?.branchName === n),
  lendingBranches.map((b) => b.branchName).join(', '));
check('no copies or seats at Central Library',
  copies.every((c) => c.branchId !== 6)
    && load('seats.json').every((s) => s.branchId !== 6));

// --- wallet data ---------------------------------------------------------
check('wallets.json exists', wallet !== null);
if (wallet) {
  const finedReturns = loans.filter((l) => l.status === 'RETURNED' && l.fine > 0);
  const walletLoanIds = new Set(wallet.map((e) => e.loanId));
  check('one wallet entry per RETURNED loan with a fine (no more, no fewer)',
    wallet.length === finedReturns.length
      && finedReturns.every((l) => walletLoanIds.has(l.loanId)),
    `${wallet.length} entries vs ${finedReturns.length} fined returns`);
  check('every wallet entry matches its loan (branch = return branch, date = return date, amount = fine)',
    wallet.every((e) => {
      const loan = loans.find((l) => l.loanId === e.loanId);
      return loan && e.branchId === loan.returnBranchId && e.date === loan.returnDate
        && e.fineAmount === loan.fine && e.memberId === loan.memberId && e.copyId === loan.copyId;
    }));
  check('every wallet entry bookId matches its copy',
    wallet.every((e) => copyById.get(e.copyId)?.bookId === e.bookId));
  check('no wallet entry for an on-time return',
    wallet.every((e) => e.fineAmount > 0));
  check('no wallet entry at Central Library (it collects no fines)',
    wallet.every((e) => e.branchId !== 6));

  const total = wallet.reduce((n, e) => n + e.fineAmount, 0);
  const loanFines = loans.reduce((n, l) => n + l.fine, 0);
  const lostFines = loans.filter((l) => l.status === 'LOST').reduce((n, l) => n + l.fine, 0);
  check('wallet total = loan fines minus LOST-loan fines (lost fines are accrued, not collected)',
    total === loanFines - lostFines, `wallet $${total}, loans $${loanFines}, lost $${lostFines}`);

  const perBranch = new Map();
  for (const e of wallet) perBranch.set(e.branchId, (perBranch.get(e.branchId) || 0) + e.fineAmount);
  const branchTotalsOk = lendingBranches.every((b) => {
    const fromLoans = loans.filter((l) => l.status === 'RETURNED' && l.fine > 0 && l.returnBranchId === b.branchId)
      .reduce((n, l) => n + l.fine, 0);
    return (perBranch.get(b.branchId) || 0) === fromLoans;
  });
  check('per-branch wallet balances match the loans returned at each branch', branchTotalsOk,
    lendingBranches.map((b) => `${b.branchName} $${perBranch.get(b.branchId) || 0}`).join(', '));
  const grandFromBranches = [...perBranch.values()].reduce((n, v) => n + v, 0);
  check('branch totals add up to the grand total', grandFromBranches === total, `$${grandFromBranches} vs $${total}`);

  const perDay = new Map();
  for (const e of wallet) perDay.set(e.date, (perDay.get(e.date) || 0) + e.fineAmount);
  const dayTotal = [...perDay.values()].reduce((n, v) => n + v, 0);
  check('daily collections add up to the grand total', dayTotal === total,
    `${perDay.size} days, $${dayTotal} vs $${total}`);
  const perBook = new Map();
  for (const e of wallet) perBook.set(e.bookId, (perBook.get(e.bookId) || 0) + e.fineAmount);
  const bookTotal = [...perBook.values()].reduce((n, v) => n + v, 0);
  check('per-book fine totals add up to the grand total', bookTotal === total,
    `${perBook.size} books, $${bookTotal} vs $${total}`);

  // Cross-check against the daily reports: fines accrued per day.
  const reportFines = new Map(dailyReports.map((r) => [r.date, r.totals.finesAccrued]));
  const walletByDayMatches = [...perDay.entries()].every(([d, sum]) => {
    // A day's wallet total is the fines of returns ON that day; the report
    // also counts fines of loans lost that day (0 in the current data, so
    // the two must agree exactly here).
    const lostThatDay = loans.filter((l) => l.status === 'LOST' && l.returnDate === d)
      .reduce((n, l) => n + l.fine, 0);
    return reportFines.get(d) === sum + lostThatDay;
  });
  check('wallet daily totals agree with daily-reports finesAccrued', walletByDayMatches);
}

// --- lost vs stolen ------------------------------------------------------
const lostCopies = copies.filter((c) => c.status === 'LOST');
const stolenCopies = copies.filter((c) => c.status === 'STOLEN');
check('LOST copies have a lostDate', lostCopies.every((c) => !!c.lostDate),
  `${lostCopies.length} lost`);
check('STOLEN copies have a stolenDate', stolenCopies.every((c) => !!c.stolenDate),
  `${stolenCopies.length} stolen`);
check('no copy is both LOST and STOLEN',
  copies.every((c) => !(c.status === 'LOST' && c.status === 'STOLEN')));
check('no ISSUED loan references a LOST or STOLEN copy',
  loans.filter((l) => l.status === 'ISSUED').every((l) => {
    const c = copyById.get(l.copyId);
    return c && c.status !== 'LOST' && c.status !== 'STOLEN';
  }));
const lostByBranch = new Map();
for (const c of lostCopies) lostByBranch.set(c.branchId, (lostByBranch.get(c.branchId) || 0) + 1);
check('lost copies are spread across branches (1 each at 4 branches, 0 stolen)',
  lostCopies.length === 4 && stolenCopies.length === 0
    && [1, 2, 3, 4].every((id) => lostByBranch.get(id) === 1),
  [...lostByBranch.entries()].map(([id, n]) => `${branchName(id)} ${n}`).join(', ')
    + `; stolen ${stolenCopies.length}`);

// --- daily reports stay lending-only --------------------------------------
const dec9 = dailyReports.find((r) => r.date === '2026-12-09');
check('Dec 9 daily report branchCollections has 5 rows (lending branches only)',
  !!dec9 && dec9.branchCollections.length === 5
    && dec9.branchCollections.every((b) => b.branchId !== 6),
  dec9 ? `${dec9.branchCollections.length} rows` : 'no Dec 9 report');

// --- generator hook -------------------------------------------------------
const gen = readSrc('tools/generate-test-transactions.mjs');
check('generator rebuilds wallets.json after writing loans (both modes)',
  gen.includes('buildWalletEntries') && (gen.match(/write\('wallets\.json'/g) || []).length >= 2);
check('generator sessions/returns/reports use lending branches only',
  gen.includes('lendingBranches') && gen.includes('b.lending !== false'));
const walletTool = readSrc('tools/build-wallet.mjs');
check('build-wallet.mjs derives wallets.json from loans.json (RETURNED, fine > 0)',
  walletTool.includes("loan.status !== 'RETURNED'") && walletTool.includes('loan.fine > 0'));

// --- backend source (Phase 4) ---------------------------------------------
const branchJava = readSrc('backend/src/main/java/com/librarytexas/model/Branch.java');
check('Branch has central/lending fields + isCentralBranch/isLendingBranch',
  branchJava.includes('private Boolean central') && branchJava.includes('private Boolean lending')
    && branchJava.includes('isCentralBranch') && branchJava.includes('isLendingBranch'));
const copyJava = readSrc('backend/src/main/java/com/librarytexas/model/BookCopy.java');
check('BookCopy has stolenDate (LOST and STOLEN are distinct)',
  copyJava.includes('stolenDate') && copyJava.includes('STOLEN'));
check('WalletEntry model exists with loan/copy/book/member/branch/amount/date',
  existsSync(join(root, 'backend/src/main/java/com/librarytexas/model/WalletEntry.java'))
    && readSrc('backend/src/main/java/com/librarytexas/model/WalletEntry.java')
      .includes('fineAmount'));
const repo = readSrc('backend/src/main/java/com/librarytexas/repository/LibraryRepository.java');
check('LibraryRepository has wallet methods',
  repo.includes('findAllWalletEntries') && repo.includes('saveWalletEntry'));
const jsonRepo = readSrc('backend/src/main/java/com/librarytexas/repository/JsonLibraryRepository.java');
check('JsonLibraryRepository stores the wallet in wallets.json',
  jsonRepo.includes('wallets.json') && jsonRepo.includes('findAllWalletEntries'));
const service = readSrc('backend/src/main/java/com/librarytexas/service/LibraryService.java');
check('LibraryService.returnBook records a wallet entry when the fine is above $0',
  service.includes('saveWalletEntry') && service.includes('getFine().compareTo(BigDecimal.ZERO) > 0'));
check('computeFine stops the clock for STOLEN loans',
  service.includes('"STOLEN".equalsIgnoreCase(loan.getStatus())'));
check('LibraryService.markCopyStolen exists (closes an open loan as STOLEN)',
  service.includes('markCopyStolen') && service.includes('loan.setStatus("STOLEN")'));
check('LibraryService has financeSummary + superAdminSummary',
  service.includes('financeSummary') && service.includes('superAdminSummary'));
check('LibraryService has listLendingBranches',
  service.includes('listLendingBranches'));
const dailySvc = readSrc('backend/src/main/java/com/librarytexas/service/DailyReportService.java');
check('DailyReportService branchCollections uses lending branches only',
  dailySvc.includes('filter(Branch::isLendingBranch)'));
const copyCtl = readSrc('backend/src/main/java/com/librarytexas/controller/CopyController.java');
check('CopyController: POST /api/copies/{copyId}/stolen',
  copyCtl.includes('/{copyId}/stolen') && copyCtl.includes('markCopyStolen'));
const adminCtl = readSrc('backend/src/main/java/com/librarytexas/controller/AdminController.java');
check('AdminController: GET /api/admin/finance',
  adminCtl.includes('/finance') && adminCtl.includes('financeSummary'));
check('AdminController: GET /api/admin/super-admin',
  adminCtl.includes('/super-admin') && adminCtl.includes('superAdminSummary'));
check('no backend 4 AM job (daily run is still the generator --date mode)',
  !/0 0 4 \* \* \*/.test(readSrc('backend/src/main/java/com/librarytexas/service/EndOfDayBatch.java'))
    && !/0 0 4 \* \* \*/.test(service));

// --- frontend source ------------------------------------------------------
const apiJs = readSrc('frontend/src/api.js');
check('api.js: markCopyStolen, getFinance, getSuperAdmin',
  apiJs.includes('markCopyStolen') && apiJs.includes('getFinance') && apiJs.includes('getSuperAdmin'));
const appJsx = readSrc('frontend/src/App.jsx');
check('App.jsx filters lending branches for member pages (Central Library excluded)',
  appJsx.includes('lendingBranches') && appJsx.includes('b.lending !== false'));
check('App.jsx has the CSS bookshelf strip in the header',
  appJsx.includes('className="bookshelf"'));
const adminPage = readSrc('frontend/src/pages/AdminOverviewPage.jsx');
check('AdminOverviewPage has Finance + Super Admin sub-tabs',
  adminPage.includes('Finance') && adminPage.includes('Super Admin')
    && adminPage.includes("subTab === 'finance'") && adminPage.includes("subTab === 'superadmin'"));
check('AdminOverviewPage Finance tab shows daily collections, branch totals, per-book totals, grand total',
  adminPage.includes('Daily collections') && adminPage.includes('Collections per branch')
    && adminPage.includes('Fines per book') && adminPage.includes('grandTotal'));
check('AdminOverviewPage Super Admin tab shows wallet balance, lost and stolen per branch',
  adminPage.includes('walletBalance') && adminPage.includes('lostCopies') && adminPage.includes('stolenCopies'));
const booksPage = readSrc('frontend/src/pages/BooksPage.jsx');
check('BooksPage has "Mark stolen" next to "Mark lost"',
  booksPage.includes('Mark stolen') && booksPage.includes('onMarkStolen'));
const css = readSrc('frontend/src/styles.css');
check('styles.css has the warm library look (wood/paper tones + bookshelf)',
  css.includes('.bookshelf') && css.includes('#f3e7d3') && css.includes('#7b4b2a'));
check('styles.css has no external image dependency',
  !/url\(['"]?https?:\/\//.test(css));
const eodHtmlPath = join(process.env.HOME || '', 'workspace', 'library-end-of-day-report-2026-12-09.html');
check('end-of-day report HTML exists, warm look, CSS bookshelf, no external image',
  existsSync(eodHtmlPath)
    && (() => {
      const html = readFileSync(eodHtmlPath, 'utf8');
      return html.includes('class="bookshelf"') && !/https?:\/\/[^"'\s)]+/.test(html)
        && html.includes('>59<') && html.includes('>$51<');
    })());

// --- built frontend -------------------------------------------------------
const distDir = join(root, 'frontend', 'dist', 'assets');
if (!existsSync(distDir)) {
  check('frontend/dist exists (run npm run build first)', false);
} else {
  const jsFiles = readdirSync(distDir).filter((f) => f.endsWith('.js'));
  const js = jsFiles.map((f) => readFileSync(join(distDir, f), 'utf8')).join('\n');
  for (const phrase of ['Finance', 'Super Admin', 'Mark stolen', 'Central Library', 'Mark lost']) {
    check(`built JS contains "${phrase}"`, js.includes(phrase));
  }
}

console.log(failures === 0 ? '\nALL CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
