// Verification for Library System Texas v2. Run: node tools/verify-v2.mjs
// Checks the JSON data files AND replays the v2 rules (same logic as
// LibraryService.java) against in-memory copies of the data:
//   - 7-day loans, $1/day fine past the due date
//   - computer weekly cap: 3 hours total per member per week (Mon-Sun)
//   - no overlapping double-booking of a seat on the same date
//   - issue takes the first AVAILABLE copy AT the branch; return moves the
//     copy to the return branch
// The Java backend itself cannot be compiled on this VM (no Java/Maven),
// so this script verifies the data and the rules as specified; the first
// `mvn spring-boot:run` on Windows is the real backend test.
//
// DATA STATE NOTE (Phase 3): backend/data now holds the generated 31-day
// test transactions (tools/generate-test-transactions.mjs, Nov 9-Dec 9,
// 2026 — 25 sessions/day, 5 users per branch), so the data checks below
// verify the POST-generation state: 250 copies total (redistributed across
// branches by cross-branch returns, 4 LOST), loans and seat bookings
// present. The rule simulation still runs against a reconstructed v2
// BASELINE (one copy of each book per branch), because the rules are about
// the baseline layout. Deep Phase 3 checks (50/50 split, fines, daily
// reports, LOST flow, sessions) live in tools/verify-phase2.mjs.
import { readFileSync, readdirSync } from 'node:fs';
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
// Lending branches only: branches.json may also carry a non-lending
// central branch (Central Library, lending: false, capacity 0 — Phase 4).
// Seats, copies and sessions only exist at lending branches.
const lendingBranches = branches.filter((b) => b.lending !== false);
const members = load('members.json');
const books = load('books.json');
const copies = load('book-copies.json');
const loans = load('loans.json');
const seats = load('seats.json');
const seatBookings = load('seat-bookings.json');

// --- data integrity -----------------------------------------------------
check('5 lending branches', lendingBranches.length === 5, lendingBranches.map((b) => b.branchName).join(', '));
check(
  'lending branch names',
  JSON.stringify(lendingBranches.map((b) => b.branchName)) ===
    JSON.stringify(['Irving', 'Ranchview', 'MacArthur', 'Louise Valley', 'Central Park']),
);
check('lending branch ids 1-5', JSON.stringify(lendingBranches.map((b) => b.branchId)) === '[1,2,3,4,5]');
check(
  'any non-lending branch holds no copies and no seats (central branch)',
  branches.filter((b) => b.lending === false).every((b) =>
    copies.filter((c) => c.branchId === b.branchId).length === 0 &&
    seats.filter((s) => s.branchId === b.branchId).length === 0),
  branches.filter((b) => b.lending === false).map((b) => b.branchName).join(', ') || 'none',
);
check('20 test members (1-20) present; live members may be added on top',
  [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]
    .every((id) => members.some((m) => m.memberId === id)),
  `${members.length} members total`);
check('50 books', books.length === 50);
check('250 copies', copies.length === 250);
const perBranch = lendingBranches.map((b) => copies.filter((c) => c.branchId === b.branchId).length);
check('copies per branch sum to 250 (redistributed by cross-branch returns)',
  perBranch.reduce((a, b) => a + b, 0) === 250, perBranch.join('/'));
check(
  'each book still has exactly 5 copies',
  books.every((b) => copies.filter((c) => c.bookId === b.bookId).length === 5),
);
const liveCopyIds = new Set(loans.filter((l) => l.status === 'ISSUED').map((l) => l.copyId));
check(
  'all non-LOST copies AVAILABLE, except copies out on live ISSUED loans',
  copies.every((c) => c.status === 'AVAILABLE' || c.status === 'LOST' || liveCopyIds.has(c.copyId)),
  `${copies.filter((c) => c.status === 'LOST').length} LOST, ${liveCopyIds.size} live ISSUED`,
);
check(
  'copies reference real books',
  copies.every((c) => books.some((b) => b.bookId === c.bookId)),
);
check(
  'copies reference real branches',
  copies.every((c) => branches.some((b) => b.branchId === c.branchId)),
);
check('350 seats', seats.length === 350);
for (const b of lendingBranches) {
  const reading = seats.filter((s) => s.branchId === b.branchId && s.type === 'READING');
  const computer = seats.filter((s) => s.branchId === b.branchId && s.type === 'COMPUTER');
  check(
    `branch ${b.branchId} (${b.branchName}): 50 reading + 20 computer`,
    reading.length === 50 && computer.length === 20,
    `${reading.length} reading, ${computer.length} computer`,
  );
  check(
    `branch ${b.branchId} reading labels R-1..R-50`,
    JSON.stringify(reading.map((s) => s.label).sort((x, y) => Number(x.slice(2)) - Number(y.slice(2)))) ===
      JSON.stringify(Array.from({ length: 50 }, (_, i) => `R-${i + 1}`)),
  );
  check(
    `branch ${b.branchId} computer labels C-1..C-20`,
    JSON.stringify(computer.map((s) => s.label).sort((x, y) => Number(x.slice(2)) - Number(y.slice(2)))) ===
      JSON.stringify(Array.from({ length: 20 }, (_, i) => `C-${i + 1}`)),
  );
}
check('seat ids unique', new Set(seats.map((s) => s.seatId)).size === seats.length);
check('seats reference real branches', seats.every((s) => branches.some((b) => b.branchId === s.branchId)));
check('seat bookings present (Phase 3 test data)', seatBookings.length > 0, `${seatBookings.length} bookings`);
check('loans present (Phase 3 test data)', loans.length > 0, `${loans.length} loans`);

// --- rule simulation (mirrors LibraryService.java) ----------------------
const LOAN_DAYS = 7;
const DAILY_FINE = 1;
const COMPUTER_WEEKLY_HOURS = 3;
const toMinutes = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);
const mondayOf = (iso) => { const d = new Date(iso + 'T12:00:00'); const day = d.getDay() === 0 ? 7 : d.getDay(); d.setDate(d.getDate() - (day - 1)); return d.toISOString().slice(0, 10); };

// Fine: $1/day past due date.
const fine = (loan, asOf) => {
  const end = loan.status === 'RETURNED' ? loan.returnDate : asOf;
  return Math.max(0, daysBetween(loan.dueDate, end)) * DAILY_FINE;
};
const today = new Date().toISOString().slice(0, 10);
check('loan due date is +7 days', addDays('2026-12-09', LOAN_DAYS) === '2026-12-16');
check('fine $0 on due date', fine({ dueDate: today, status: 'ISSUED' }, today) === 0);
check('fine $1 one day late', fine({ dueDate: addDays(today, -1), status: 'ISSUED' }, today) === 1);
check('fine $7 seven days late', fine({ dueDate: addDays(today, -7), status: 'ISSUED' }, today) === 7);
check(
  'fine on returned loan counts to return date',
  fine({ dueDate: '2026-12-09', returnDate: '2026-12-12', status: 'RETURNED' }, today) === 3,
);
check(
  'fine $0 when returned on time',
  fine({ dueDate: '2026-12-12', returnDate: '2026-12-10', status: 'RETURNED' }, today) === 0,
);

// Issue: first AVAILABLE copy AT the branch; return moves the copy.
// Runs against a reconstructed v2 BASELINE (one copy of each book per
// branch), not the redistributed Phase 3 data.
const baselineCopies = [];
for (const b of books) {
  for (let branchId = 1; branchId <= 5; branchId++) {
    baselineCopies.push({ copyId: (b.bookId - 1) * 5 + branchId, bookId: b.bookId, branchId, status: 'AVAILABLE' });
  }
}
const simCopies = baselineCopies.map((c) => ({ ...c }));
function issue(bookId, branchId) {
  const copy = simCopies.find((c) => c.bookId === bookId && c.branchId === branchId && c.status === 'AVAILABLE');
  if (!copy) return null;
  copy.status = 'ISSUED';
  return { loanId: 1, copyId: copy.copyId, loanDate: today, dueDate: addDays(today, LOAN_DAYS), status: 'ISSUED', borrowBranchId: branchId };
}
const loan1 = issue(1, 2);
check('issue takes a copy at branch 2', loan1 && loan1.borrowBranchId === 2);
check(
  'after issue, book 1 still has an AVAILABLE copy at branch 2? (no — 1 copy per branch)',
  !simCopies.some((c) => c.bookId === 1 && c.branchId === 2 && c.status === 'AVAILABLE'),
);
check('issue again at branch 2 fails (no copy left there)', issue(1, 2) === null);
check('issue at branch 3 still works', issue(1, 3) !== null);
function returnLoan(loan, returnBranchId) {
  const copy = simCopies.find((c) => c.copyId === loan.copyId);
  copy.status = 'AVAILABLE';
  copy.branchId = returnBranchId;
  return { ...loan, status: 'RETURNED', returnDate: today, returnBranchId };
}
returnLoan(loan1, 4);
check(
  'return at branch 4 moves the copy there',
  simCopies.find((c) => c.copyId === loan1.copyId).branchId === 4,
);
check(
  'book 1 now has a copy at branch 4 and none available at branch 2',
  simCopies.some((c) => c.bookId === 1 && c.branchId === 4 && c.status === 'AVAILABLE') &&
    !simCopies.some((c) => c.bookId === 1 && c.branchId === 2 && c.status === 'AVAILABLE'),
);

// Seat booking: overlap + weekly computer cap.
const simBookings = [];
function overlaps(a, b) {
  return a.date === b.date && a.seatId === b.seatId && a.status === 'ACTIVE' && b.status === 'ACTIVE'
    && toMinutes(a.startTime) < toMinutes(b.startTime) + b.durationHours * 60
    && toMinutes(b.startTime) < toMinutes(a.startTime) + a.durationHours * 60;
}
function bookSeat(memberId, seatId, date, startTime) {
  const seat = seats.find((s) => s.seatId === seatId);
  const duration = seat.type === 'COMPUTER' ? 1 : 2;
  const booking = { bookingId: simBookings.length + 1, memberId, seatId, date, startTime, durationHours: duration, status: 'ACTIVE' };
  if (simBookings.some((b) => overlaps(b, booking))) return { error: 'already booked' };
  if (seat.type === 'COMPUTER') {
    const monday = mondayOf(date);
    const sunday = addDays(monday, 6);
    const used = simBookings
      .filter((b) => b.status === 'ACTIVE' && b.memberId === memberId && b.date >= monday && b.date <= sunday)
      .filter((b) => seats.find((s) => s.seatId === b.seatId).type === 'COMPUTER')
      .reduce((n, b) => n + b.durationHours, 0);
    if (used + duration > COMPUTER_WEEKLY_HOURS) return { error: `computer limit: ${used}/3h used` };
  }
  simBookings.push(booking);
  return { booking };
}
const seatR = seats.find((s) => s.branchId === 1 && s.type === 'READING');
const seatC = seats.find((s) => s.branchId === 1 && s.type === 'COMPUTER');
const seatC2 = seats.find((s) => s.branchId === 1 && s.type === 'COMPUTER' && s.seatId !== seatC.seatId);
check('reading booking is 2h', bookSeat(1, seatR.seatId, today, '10:00').booking.durationHours === 2);
check('computer booking is 1h', bookSeat(1, seatC.seatId, today, '10:00').booking.durationHours === 1);
check(
  'same seat overlapping time is blocked',
  bookSeat(2, seatR.seatId, today, '11:00').error === 'already booked',
);
check(
  'same seat right after (12:00, first ends 12:00) is allowed',
  bookSeat(2, seatR.seatId, today, '12:00').booking !== undefined,
);
check(
  'different seat same time is allowed',
  bookSeat(2, seatC2.seatId, today, '10:00').booking !== undefined,
);
check('computer 2nd hour in week ok', bookSeat(1, seatC2.seatId, addDays(today, 1), '10:00').booking !== undefined);
check('computer 3rd hour in week ok', bookSeat(1, seatC2.seatId, addDays(today, 2), '10:00').booking !== undefined);
check(
  'computer 4th hour in same week is blocked',
  bookSeat(1, seatC2.seatId, addDays(today, 3), '10:00').error?.startsWith('computer limit'),
);
check(
  'computer hour next week is allowed',
  bookSeat(1, seatC2.seatId, addDays(mondayOf(today), 7), '10:00').booking !== undefined,
);
check(
  'reading bookings do not count toward computer cap',
  bookSeat(2, seatR.seatId, addDays(today, 1), '14:00').booking !== undefined &&
    bookSeat(2, seatR.seatId, addDays(today, 2), '14:00').booking !== undefined &&
    bookSeat(2, seatR.seatId, addDays(today, 3), '14:00').booking !== undefined &&
    bookSeat(2, seatC.seatId, addDays(today, 3), '14:00').booking !== undefined,
);
// Cancel frees the seat.
const toCancel = simBookings.find((b) => b.seatId === seatR.seatId && b.date === today && b.startTime === '10:00');
toCancel.status = 'CANCELLED';
check(
  'cancelled booking frees the seat for that time',
  bookSeat(3, seatR.seatId, today, '10:00').booking !== undefined,
);

// --- Java source consistency --------------------------------------------
const src = (p) => readFileSync(join(root, p), 'utf8');
const service = src('backend/src/main/java/com/librarytexas/service/LibraryService.java');
check('LibraryService LOAN_DAYS = 7', /LOAN_DAYS = 7/.test(service));
check('LibraryService DAILY_FINE = $1', /DAILY_FINE = BigDecimal\.ONE/.test(service));
check('LibraryService computer cap = 3', /COMPUTER_WEEKLY_HOURS = 3/.test(service));
check('LibraryService reading = 2h, computer = 1h', /READING_BOOKING_HOURS = 2/.test(service) && /COMPUTER_BOOKING_HOURS = 1/.test(service));
check('no $5 fine anywhere in backend', !/DAILY_LATE_FEE|fine.*5|5.*per day/i.test(service));
const loanController = src('backend/src/main/java/com/librarytexas/controller/LoanController.java');
check('LoanController issue takes branchId', /branchId/.test(loanController));
check('LoanController return takes returnBranchId', /returnBranchId/.test(loanController));

// --- built frontend contains the v2 screens ------------------------------
const distFiles = readdirSync(join(root, 'frontend', 'dist', 'assets'));
const js = distFiles.filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(root, 'frontend', 'dist', 'assets', f), 'utf8')).join('\n');
for (const phrase of ['Log in to your library', 'My library', 'Book a seat', 'Admin overview', 'Switch branch', 'My seat bookings']) {
  check(`built JS contains "${phrase}"`, js.includes(phrase));
}

console.log(failures === 0 ? '\nALL CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
