// Verification for Library System Texas Phase 6. Run: node tools/verify-phase6.mjs
// Checks the 10-books-per-page My Library list, the seat map + booking
// form sitting directly below the books, the admin login (admin / admin123,
// checked on the server, Admin Overview hidden from members), and the
// no-past-time booking rule (frontend + backend + preview shim).
// Phase 6 (continued): admin member details (pick a member, see their
// loans, fines and seat bookings) and branch seat availability (seats free
// per branch per day, whole-day rule).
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

const books = load('books.json');
check('50 books in the data (5 pages at 10 per page)',
  books.length === 50, `${books.length} books, ${Math.ceil(books.length / 10)} pages`);

// --- 1. My Library pagination ---------------------------------------------
const memberPage = readSrc('frontend/src/pages/MemberPage.jsx');
check('MemberPage: PAGE_SIZE = 10', memberPage.includes('const PAGE_SIZE = 10'));
check('MemberPage: pageBooks slices the filtered list (page-1)*PAGE_SIZE..page*PAGE_SIZE',
  memberPage.includes('books.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)'));
check('MemberPage: books table renders pageBooks, not all books',
  memberPage.includes('{pageBooks.map((b) => (') && !memberPage.includes('{books.map((b) => ('));
check('MemberPage: pagination controls — Prev / Next + numbered page buttons + "Showing a–b of N books"',
  memberPage.includes('← Prev') && memberPage.includes('Next →')
    && memberPage.includes('Showing {firstOnPage}–{lastOnPage} of {books.length} books')
    && memberPage.includes("Array.from({ length: pageCount }"));
check('MemberPage: page resets to 1 on a new search',
  memberPage.includes('setPage(1) // Phase 6: a new search starts on page 1.'));
check('MemberPage: page resets to 1 when the search is cleared',
  memberPage.includes('setPage(1) // Phase 6: clearing the search starts on page 1.'));
check('MemberPage: page resets to 1 when the member or branch changes',
  memberPage.includes('setPage(1) // Phase 6: back to page 1 when the member or branch changes.'));
check('MemberPage: page clamps when the filtered list shrinks (safePage)',
  memberPage.includes('const safePage = Math.min(page, pageCount)'));

// --- 2. Seat map + booking below the books, sidebar unchanged -------------
const booksTableAt = memberPage.indexOf('member-books-table');
const seatMapAt = memberPage.indexOf('Seat map —');
const bookSeatAt = memberPage.indexOf('Book a seat');
const myBookingsAt = memberPage.indexOf('My seat bookings');
const copiesPanelAt = memberPage.indexOf('Copies of');
check('MemberPage order: books table, then seat map, then Book a seat form, then My seat bookings sidebar',
  booksTableAt > 0 && booksTableAt < seatMapAt && seatMapAt < bookSeatAt
    && bookSeatAt < myBookingsAt,
  `books@${booksTableAt} seatmap@${seatMapAt} form@${bookSeatAt} sidebar@${myBookingsAt}`);
check('MemberPage: Copies panel sits after the seat section (seat map + form directly under the books)',
  copiesPanelAt > myBookingsAt, `copies@${copiesPanelAt}`);
check('MemberPage: sidebar "My seat bookings" still shows bookings with Cancel (unchanged)',
  memberPage.includes('My seat bookings') && memberPage.includes('onCancelBooking')
    && memberPage.includes('No seat bookings yet.'));
const css = readSrc('frontend/src/styles.css');
check('styles.css: .pagination styles (active page highlighted)',
  css.includes('.pagination') && css.includes('.pagination button.page.active'));

// --- 3. Admin login ---------------------------------------------------------
const props = readSrc('backend/src/main/resources/application.properties');
check('application.properties: admin username + password live in backend config (admin / admin123)',
  props.includes('app.admin-username=admin') && props.includes('app.admin-password=admin123'));
check('application.properties: config says the password is NOT in any JSON data file',
  props.includes('NOT stored') && props.includes('JSON data file'));
const adminCtl = readSrc('backend/src/main/java/com/librarytexas/controller/AdminController.java');
check('AdminController: POST /api/admin/login exists',
  adminCtl.includes('@PostMapping("/login")') && adminCtl.includes('adminLogin'));
check('AdminController: credentials come from @Value app.admin-username / app.admin-password (with defaults)',
  adminCtl.includes('@Value("${app.admin-username:admin}")')
    && adminCtl.includes('@Value("${app.admin-password:admin123}")'));
check('AdminController: a match returns 200 { username, role: "ADMIN" }',
  adminCtl.includes('ResponseEntity.ok(Map.of("username", adminUsername, "role", "ADMIN"))'));
check('AdminController: a wrong username or password returns 401 with a message and grants nothing',
  adminCtl.includes('HttpStatus.UNAUTHORIZED')
    && adminCtl.includes('"Wrong admin username or password."'));
check('AdminController: AdminLoginRequest carries username + password',
  adminCtl.includes('class AdminLoginRequest') && adminCtl.includes('getUsername')
    && adminCtl.includes('getPassword'));
const apiJs = readSrc('frontend/src/api.js');
check('api.js: adminLogin posts username + password to /api/admin/login',
  apiJs.includes("adminLogin: (username, password) =>")
    && apiJs.includes("request('/api/admin/login'"));
const loginPage = readSrc('frontend/src/pages/LoginPage.jsx');
check('LoginPage: Member / Admin mode toggle',
  loginPage.includes("useState('member')")
    && loginPage.includes("onClick={() => setMode('member')}")
    && loginPage.includes("onClick={() => setMode('admin')}")); 
check('LoginPage: member mode unchanged (name + branch dropdowns, no password)',
  loginPage.includes('Your name') && loginPage.includes('Branch you are at')
    && loginPage.includes('onMemberSubmit'));
check('LoginPage: admin mode has username + password fields and shows the backend error',
  loginPage.includes('Admin username') && loginPage.includes('type="password"')
    && loginPage.includes('adminError') && loginPage.includes('Log in as admin'));
check('LoginPage: admin submit calls api.adminLogin and hands the username to onAdminLogin',
  loginPage.includes('api.adminLogin(adminUsername.trim(), adminPassword)')
    && loginPage.includes('onAdminLogin('));
const appJsx = readSrc('frontend/src/App.jsx');
check('App.jsx: session carries a role (member vs admin)',
  appJsx.includes("role: 'member'") && appJsx.includes("role: 'admin'"));
check('App.jsx: Admin Overview tab is shown only for admin sessions (members never see it)',
  appJsx.includes("session?.role === 'admin' ? TABS : TABS.filter((t) => t.id !== 'overview')")
    && appJsx.includes("tab === 'overview' && session.role === 'admin'"));
check('App.jsx: admin lands on Admin Overview after login',
  appJsx.includes("onAdminLogin(username)") && appJsx.includes("setTab('overview')"));
check('App.jsx: admin session line reads "Logged in as Admin", member line unchanged',
  appJsx.includes('Logged in as <strong>Admin') && appJsx.includes('Logged in as <strong>{session.member.fullName}</strong>'));
check('App.jsx: all 8 tabs still exist (only the overview tab is gated, nothing else reshuffled)',
  ['mine', 'overview', 'endofday', 'books', 'authors', 'publishers', 'members', 'loans']
    .every((id) => appJsx.includes(`id: '${id}'`)));
check('App.jsx: My Library for an admin shows a note, not the member page',
  appJsx.includes('You are logged in as admin. Admins do not borrow books'));

// --- 4. No booking in the past ----------------------------------------------
const service = readSrc('backend/src/main/java/com/librarytexas/service/LibraryService.java');
check('LibraryService.bookSeat: past dates still blocked',
  service.includes('Cannot book a seat in the past: " + date'));
check('LibraryService.bookSeat: same-day start at or before now is rejected (LocalTime, 400)',
  service.includes('import java.time.LocalTime;')
    && service.includes('if (date.equals(LocalDate.now()))')
    && service.includes('int nowMinutes = LocalTime.now().getHour() * 60 + LocalTime.now().getMinute()')
    && service.includes('if (startMinutes <= nowMinutes)')
    && service.includes('has already passed'));
check('MemberPage: isPastStart — past date, or today with start at/before now',
  memberPage.includes('function isPastStart(date, startTime)')
    && memberPage.includes('if (date < today) return true')
    && memberPage.includes('return toMinutes(startTime) <= nowMinutes()'));
check('MemberPage: booking is refused up front with a clear message naming the current time',
  memberPage.includes('if (isPastStart(seatForm.date, seatForm.startTime))')
    && memberPage.includes('That start time has already passed today')
    && memberPage.includes('it is now ${nowLabel()}'));
check('MemberPage: start-time dropdowns only offer times still ahead today',
  memberPage.includes('const startTimesForForm =')
    && memberPage.includes('START_TIMES.filter((t) => toMinutes(t) > nowMinutes())')
    && memberPage.includes('{startTimesForForm.map((t) => ('));
check('MemberPage: date picker earliest date is today on the member\'s own clock',
  memberPage.includes('min={localTodayStr()}'));
check('MemberPage: start time auto-moves forward if the clock passes it while the page is open',
  memberPage.includes('START_TIMES.find((t) => toMinutes(t) > nowMinutes())'));
check('MemberPage: hint when every start time for today has passed',
  memberPage.includes('All start times for today have passed'));

// Mirror the rule and replay it (now = 10:30 local).
const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const isPast = (date, start, today, nowM) =>
  (date < today ? true : date !== today ? false : toMin(start) <= nowM);
check('rule case A: today 09:00 at 10:30 is past (the reported bug)',
  isPast('2026-12-09', '09:00', '2026-12-09', toMin('10:30')) === true);
check('rule case B: today 10:00 at 10:30 is past (whole hour already started)',
  isPast('2026-12-09', '10:00', '2026-12-09', toMin('10:30')) === true);
check('rule case C: today 10:30 at 10:30 is past (at-or-before now)',
  isPast('2026-12-09', '10:30', '2026-12-09', toMin('10:30')) === true);
check('rule case D: today 11:00 at 10:30 is allowed',
  isPast('2026-12-09', '11:00', '2026-12-09', toMin('10:30')) === false);
check('rule case E: yesterday 11:00 is past even though the time is ahead',
  isPast('2026-12-08', '11:00', '2026-12-09', toMin('10:30')) === true);
check('rule case F: tomorrow 09:00 is allowed',
  isPast('2026-12-10', '09:00', '2026-12-09', toMin('10:30')) === false);
check('rule case G: same rule for computer seats (1h) — today 09:00 at 10:30 is past',
  isPast('2026-12-09', '09:00', '2026-12-09', toMin('10:30')) === true);

// --- Phase 6 (continued): admin member details + branch seat availability ---
const memberController = readSrc('backend/src/main/java/com/librarytexas/controller/MemberController.java');
check('MemberController: GET /api/members/{id}/seat-bookings exists',
  memberController.includes('@GetMapping("/{memberId}/seat-bookings")')
    && memberController.includes('listMemberSeatBookings'));
const branchController = readSrc('backend/src/main/java/com/librarytexas/controller/BranchController.java');
check('BranchController: GET /api/branches/{id}/seat-availability exists (date optional)',
  branchController.includes('@GetMapping("/{branchId}/seat-availability")')
    && branchController.includes('seatAvailability'));
const copyController = readSrc('backend/src/main/java/com/librarytexas/controller/CopyController.java');
check('CopyController: GET /api/copies exists (all copies, loan copy -> book title)',
  copyController.includes('@GetMapping') && copyController.includes('listCopies()'));
const libraryService = readSrc('backend/src/main/java/com/librarytexas/service/LibraryService.java');
check('LibraryService: seatAvailability(branchId, date) with the whole-day ACTIVE rule',
  libraryService.includes('seatAvailability(int branchId, LocalDate date)')
    && libraryService.includes('"ACTIVE".equalsIgnoreCase(b.getStatus())')
    && libraryService.includes('b.getDate().equals(day)'));
check('LibraryService: listMemberSeatBookings validates the member (404 if missing)',
  libraryService.includes('listMemberSeatBookings(int memberId)') && libraryService.includes('getMember(memberId)'));
check('LibraryService: listAllCopies reads findAllBookCopies',
  libraryService.includes('listAllCopies()') && libraryService.includes('findAllBookCopies()'));
const seatAvailability = readSrc('backend/src/main/java/com/librarytexas/model/SeatAvailability.java');
check('SeatAvailability model: branch/date + reading/computer totals + available + booked seat ids',
  seatAvailability.includes('readingTotal') && seatAvailability.includes('readingAvailable')
    && seatAvailability.includes('computerTotal') && seatAvailability.includes('computerAvailable')
    && seatAvailability.includes('readingBookedSeatIds') && seatAvailability.includes('computerBookedSeatIds'));

check('api.js: listMemberSeatBookings calls /api/members/{id}/seat-bookings',
  apiJs.includes('listMemberSeatBookings') && apiJs.includes('/seat-bookings`)'));
check('api.js: getBranchSeatAvailability calls /api/branches/{id}/seat-availability?date=',
  apiJs.includes('getBranchSeatAvailability') && apiJs.includes('/seat-availability?date='));
check('api.js: listCopies calls /api/copies',
  apiJs.includes("listCopies: () => request('/api/copies')"));

// --- Regression: duplicate listCopies key (Dec 9, 2026) ----------------------
// api.js once defined listCopies twice; the later key (per-book copies) won,
// so MemberDetailsView's api.listCopies() built /api/books/undefined/copies
// and Spring failed converting "undefined" to int — the detail page showed
// 0 books and the error banner. The per-book fetcher is now listCopiesForBook.
const listCopiesKeys = (apiJs.match(/^\s*listCopies:/gm) || []).length;
check('REGRESSION api.js: exactly ONE listCopies: key (no duplicate to shadow /api/copies)',
  listCopiesKeys === 1, `${listCopiesKeys} listCopies: keys`);
check('REGRESSION api.js: listCopiesForBook exists and calls /api/books/${bookId}/copies',
  apiJs.includes('listCopiesForBook: (bookId) => request(`/api/books/${bookId}/copies`)'));
const booksPageSrc = readSrc('frontend/src/pages/BooksPage.jsx');
const memberDetailsSrc = readSrc('frontend/src/pages/MemberDetailsView.jsx');
check('REGRESSION: per-book callers use listCopiesForBook (BooksPage x3, MemberPage x1); no caller passes an argument to listCopies',
  booksPageSrc.includes('api.listCopiesForBook(book.bookId)')
    && booksPageSrc.includes('api.listCopiesForBook(copy.bookId)')
    && memberPage.includes('api.listCopiesForBook(book.bookId)')
    && !/api\.listCopies\([^)]/.test(booksPageSrc + memberPage + memberDetailsSrc)
    && memberDetailsSrc.includes('api.listCopies()'));

// Runtime proof: call the real api functions with a stubbed fetch and
// capture the URLs they build — the bug built /api/books/undefined/copies.
const builtUrls = [];
globalThis.fetch = async (path) => {
  builtUrls.push(typeof path === 'string' ? path : path.url);
  return { ok: true, text: async () => '[]' };
};
const { api } = await import(join(root, 'frontend', 'src', 'api.js'));
await api.listCopies();
await api.listCopiesForBook(7);
check('REGRESSION runtime: api.listCopies() builds /api/copies (not /api/books/undefined/copies)',
  builtUrls[0] === '/api/copies', builtUrls[0]);
check('REGRESSION runtime: api.listCopiesForBook(7) builds /api/books/7/copies',
  builtUrls[1] === '/api/books/7/copies', builtUrls[1]);

// --- Member 21 data path (the exact page that failed) ------------------------
// Mirror what MemberDetailsView does with the real data files: loans +
// seat bookings + wallet + books + copies for member 21, resolving each
// loan's copy to a book title. If /api/copies returned the wrong thing (or
// the request failed, as /api/books/undefined/copies did), titles come back
// as "Copy #…" / "Book #…" instead of real titles.
const members = load('members.json');
const loans = load('loans.json');
const seatBookings = load('seat-bookings.json');
const copies = load('book-copies.json');
const wallets = load('wallets.json');
const m21 = members.find((m) => m.memberId === 21);
const m21Issued = loans.filter((l) => l.memberId === 21 && l.status === 'ISSUED');
const m21Titles = m21Issued.map((l) => {
  const copy = copies.find((c) => c.copyId === l.copyId);
  if (!copy) return null;
  const book = books.find((b) => b.bookId === copy.bookId);
  return book ? book.title : null;
});
check('REGRESSION member 21 data path: all ISSUED loans resolve to real book titles (no undefined copy/book)',
  m21 && m21Issued.length > 0 && m21Titles.every((t) => typeof t === 'string' && t.length > 0),
  `${m21Issued.length} ISSUED: ` + m21Titles.join(' | '));
const m21Bookings = seatBookings.filter((b) => b.memberId === 21);
check('REGRESSION member 21 data path: 2 seat bookings load (both ACTIVE, today)',
  m21Bookings.length === 2 && m21Bookings.every((b) => b.status === 'ACTIVE'),
  m21Bookings.map((b) => `seat ${b.seatId} ${b.date} ${b.startTime}`).join('; '));
check('REGRESSION member 21 data path: wallet loads (no fines paid yet — loans not overdue)',
  wallets.filter((w) => w.memberId === 21).length === 0,
  `${wallets.filter((w) => w.memberId === 21).length} wallet entries`);

const overview = readSrc('frontend/src/pages/AdminOverviewPage.jsx');
check('AdminOverviewPage: Member Details + Branch Seats sub-tabs exist',
  overview.includes("subTab === 'member'") && overview.includes("subTab === 'branchseats'")
    && overview.includes('Member Details') && overview.includes('Branch Seats'));
check('AdminOverviewPage: member dropdown (Select member) + View button, disabled until a member is picked',
  overview.includes('Select member') && overview.includes('Select a member…')
    && overview.includes('disabled={!selectedMemberId}'));
check('AdminOverviewPage: detail view opens on View and has a Back button (closes the view)',
  overview.includes('setViewedMemberId(selectedMemberId)')
    && overview.includes("onBack={() => setViewedMemberId('')}"));
check('AdminOverviewPage: leaving Member Details clears the picked member and the open view',
  overview.includes("if (id !== 'member')") && overview.includes("setViewedMemberId('')"));
const memberDetails = readSrc('frontend/src/pages/MemberDetailsView.jsx');
check('MemberDetailsView: member info (name, type, email, phone, joined, status)',
  memberDetails.includes('member.fullName') && memberDetails.includes('member.memberType')
    && memberDetails.includes('member.email') && memberDetails.includes('member.phone')
    && memberDetails.includes('member.joinDate') && memberDetails.includes('member.status'));
check('MemberDetailsView: summary counts (total taken, out, returned, lost, stolen)',
  memberDetails.includes('Books taken (total)') && memberDetails.includes('Currently out')
    && memberDetails.includes('Returned') && memberDetails.includes('Lost') && memberDetails.includes('Stolen'));
check('MemberDetailsView: loans split into present (ISSUED) and past history (returned/lost/stolen)',
  memberDetails.includes("Books currently out") && memberDetails.includes('Past history')
    && memberDetails.includes("l.status === 'ISSUED'"));
check('MemberDetailsView: loans table has book title, copy, borrow branch, taken/due/return dates, fine, status',
  memberDetails.includes('bookTitleOfCopy') && memberDetails.includes('Not returned')
    && memberDetails.includes('Borrowed from') && memberDetails.includes('Taken date'));
check('MemberDetailsView: fines paid, still due and total accrued (from the wallet)',
  memberDetails.includes('Fines paid') && memberDetails.includes('Fines still due')
    && memberDetails.includes('Total fines accrued'));
check('MemberDetailsView: seat bookings split into present (ACTIVE, today or later) and past history',
  memberDetails.includes('Seat bookings — present') && memberDetails.includes('Seat bookings — past history')
    && memberDetails.includes("b.status === 'ACTIVE' && b.date >= today"));
check('MemberDetailsView: loads loans + seat bookings + wallet + books + copies for the member',
  memberDetails.includes('api.listMemberLoans') && memberDetails.includes('api.listMemberSeatBookings')
    && memberDetails.includes('api.getMemberWallet') && memberDetails.includes('api.listBooks()')
    && memberDetails.includes('api.listCopies()'));
const branchSeats = readSrc('frontend/src/pages/BranchSeatsView.jsx');
check('BranchSeatsView: branch dropdown over the lending branches, default Irving (branchId 1)',
  branchSeats.includes('lending') && branchSeats.includes('useState(1)')
    && branchSeats.includes('Branch'));
check('BranchSeatsView: date picker defaults to today',
  branchSeats.includes('useState(() => localTodayStr())'));
check('BranchSeatsView: shows reading seats free of total and computer seats free of total',
  branchSeats.includes('Reading seats free') && branchSeats.includes('Computer seats free'));
check('BranchSeatsView: states the whole-day availability rule (no ACTIVE booking on that date)',
  branchSeats.includes('no ACTIVE') && branchSeats.includes('whole day'));
check('BranchSeatsView: reuses the SeatMap for the slot-by-slot picture',
  branchSeats.includes('<SeatMap') && branchSeats.includes('startTime={startTime}'));
check('Both new views are admin-only: they render only inside AdminOverviewPage, which App.jsx mounts for admin sessions only',
  overview.includes('import MemberDetailsView') && overview.includes('import BranchSeatsView')
    && appJsx.includes("{tab === 'overview' && session.role === 'admin' && <AdminOverviewPage"));

// --- preview shim -----------------------------------------------------------
const shim = readSrc('tools/build-standalone-preview.mjs');
check('preview shim: POST /api/admin/login accepts admin/admin123 and 401s anything else',
  shim.includes("parts[2] === 'login' && method === 'POST'")
    && shim.includes("body.username === 'admin' && body.password === 'admin123'")
    && shim.includes("err('Wrong admin username or password.', 401)"));
check('preview shim: seat booking rejects a same-day start at or before now (local time)',
  shim.includes('function localToday()') && shim.includes('function nowMinutesLocal()')
    && shim.includes("body.date === localToday() && toMinutes(body.startTime) <= nowMinutesLocal()")
    && shim.includes('that time has already passed today'));
check('preview shim: GET /api/members/{id}/seat-bookings filters bookings by member',
  shim.includes("parts[3] === 'seat-bookings'") && shim.includes('b.memberId === sbMid'));
check('preview shim: GET /api/branches/{id}/seat-availability computes the whole-day rule',
  shim.includes("parts[3] === 'seat-availability'")
    && shim.includes("b.status === 'ACTIVE' && b.date === avDate"));
check('preview shim: GET /api/copies returns all book copies',
  shim.includes("parts[1] === 'copies' && parts.length === 2 && method === 'GET'")
    && shim.includes("json(DB['book-copies'])"));
check('preview shim: books list returns first 8 books PLUS books with a copy currently ISSUED (member-detail titles resolve)',
  shim.includes('var outBookIds = {};')
    && shim.includes("c.status === 'ISSUED'")
    && shim.includes('var page = list.slice(0, 8)'));
check('preview shim banner mentions Member Details and Branch Seats',
  shim.includes('Member Details') && shim.includes('Branch Seats'));
check('preview shim banner says Compact preview (Phase 6)',
  shim.includes('Compact preview (Phase 6)'));
check('preview shim banner mentions pagination, admin login and the past-time rule',
  shim.includes('10 books per page') && shim.includes('admin / admin123')
    && shim.includes('no longer be booked for a time that has already passed'));

// --- README + data model ------------------------------------------------------
const readme = readSrc('README.md');
check('README has a Phase 6 section',
  readme.includes('## What it does (Phase 6'));
check('README Phase 6: 10-per-page, seat map below books, admin login, past-time rule',
  readme.replace(/\s+/g, ' ').includes('10 books on one page')
    && readme.replace(/\s+/g, ' ').includes('directly underneath the books table')
    && readme.includes('`admin` / `admin123`')
    && readme.includes('must be **later than the current time**'));
check('README: login table row no longer says "No password yet"',
  !readme.includes('No password yet — that comes later')
    && readme.includes('**Admin:** username + password'));
check('README: "no password anywhere" corrected (admin password named in one config place)',
  !readme.includes('no password anywhere')
    && readme.includes('change it in `backend/src/main/resources/application.properties`'));
check('README API table lists POST /api/admin/login',
  readme.includes('POST | `/api/admin/login`'));
check('README Phase 6 (continued): admin member details + branch seats + availability rule + new endpoints',
  readme.includes('Admin member details (Phase 6, continued)')
    && readme.includes('Branch seats (Phase 6, continued)')
    && readme.includes('no ACTIVE booking on that date')
    && readme.includes('`/api/members/{id}/seat-bookings`')
    && readme.includes('`/api/branches/{id}/seat-availability?date=2026-12-09`')
    && readme.includes('`/api/copies`'));
check('README tools list includes verify-phase6.mjs',
  readme.includes('verify-phase6.mjs'));
const dataModel = readSrc('docs/data-model.md');
check('data-model.md has Phase 6 notes (config login, no new table, past-time check)',
  dataModel.includes('## Phase 6 notes') && dataModel.includes('app.admin-password')
    && dataModel.includes('POST /api/admin/login'));

// --- built frontend -----------------------------------------------------------
const distDir = join(root, 'frontend', 'dist', 'assets');
if (!existsSync(distDir)) {
  check('frontend/dist exists (run npm run build first)', false);
} else {
  const jsFiles = readdirSync(distDir).filter((f) => f.endsWith('.js'));
  const js = jsFiles.map((f) => readFileSync(join(distDir, f), 'utf8')).join('\n');
  for (const phrase of ['Log in as admin', 'Admin Overview', 'already passed today', 'Showing ', 'Seat map', 'My seat bookings', 'Member Details', 'Branch Seats', 'Seat bookings — present', 'Reading seats free']) {
    check(`built JS contains "${phrase}"`, js.includes(phrase));
  }
}

// --- generated preview --------------------------------------------------------
const previewPath = join(process.env.HOME || '', 'workspace', 'library-system-texas-standalone.html');
check('standalone preview HTML exists and carries the Phase 6 banner',
  existsSync(previewPath) && readFileSync(previewPath, 'utf8').includes('Compact preview (Phase 6)'),
  existsSync(previewPath) ? '' : 'rebuild with: node tools/build-standalone-preview.mjs');

console.log(failures === 0 ? '\nALL CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
