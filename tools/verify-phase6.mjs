// Verification for Library System Texas Phase 6. Run: node tools/verify-phase6.mjs
// Checks the 10-books-per-page My Library list, the seat map + booking
// form sitting directly below the books, the admin login (admin / admin123,
// checked on the server, Admin Overview hidden from members), and the
// no-past-time booking rule (frontend + backend + preview shim).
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
  for (const phrase of ['Log in as admin', 'Admin Overview', 'already passed today', 'Showing ', 'Seat map', 'My seat bookings']) {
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
