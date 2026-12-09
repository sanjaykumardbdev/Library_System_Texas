// Rebuilds the compact one-screen standalone preview:
//   ~/workspace/library-system-texas-standalone.html
// Run: node tools/build-standalone-preview.mjs
// It inlines the Vite build JS/CSS, embeds the sample JSON, and injects a
// fetch() shim that answers /api/* from in-memory data (login, branches,
// member loans, fines, seats, seat bookings all work in memory; changes
// do NOT save). The preview is compact: first 8 books / 8 members only,
// plus the newest member and any book with a copy currently out on loan,
// ISBN + Year columns hidden, Add/Issue/Seat-booking forms hidden.
import { execSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const frontend = join(root, 'frontend');
const dataDir = join(root, 'backend', 'data');
const outPath = join(process.env.HOME, 'workspace', 'library-system-texas-standalone.html');

// Build the frontend first so dist/ is current.
execSync('npm run build', { cwd: frontend, stdio: 'inherit' });

const dist = join(frontend, 'dist');
const assets = readdirSync(join(dist, 'assets'));
const jsFile = assets.find((f) => f.endsWith('.js'));
const cssFile = assets.find((f) => f.endsWith('.css'));
const js = readFileSync(join(dist, 'assets', jsFile), 'utf8');
const css = readFileSync(join(dist, 'assets', cssFile), 'utf8');

const data = {};
for (const f of ['authors', 'publishers', 'branches', 'members', 'books', 'book-copies', 'loans', 'seats', 'seat-bookings', 'daily-reports', 'wallets']) {
  data[f] = JSON.parse(readFileSync(join(dataDir, `${f}.json`), 'utf8'));
}
const memberCount = data.members.length;
const newestMember = data.members.slice().sort((a, b) => b.memberId - a.memberId)[0];

const compactCss = `
/* Compact one-screen preview: tight spacing, narrow columns hidden,
   Add/Issue/Seat-booking forms hidden (they are in the full app on Windows).
   The member page's Borrow button stays visible: the member books table's
   "Copies" column (6th) is hidden so the Borrow column (7th/last) fits
   on screen. */
.app{max-width:100%;padding:8px}
.header h1{font-size:18px}
.subtitle{font-size:11px;margin:2px 0 0}
.badge{font-size:11px;padding:4px 8px}
.tabs{margin:10px 0;gap:5px}
.tab{padding:6px 9px;font-size:12px}
h2{font-size:15px;margin:8px 0}
table{margin:8px 0}
th,td{padding:4px 5px;font-size:12px;overflow-wrap:anywhere}
.books-table th:nth-child(6),.books-table td:nth-child(6),.books-table th:nth-child(7),.books-table td:nth-child(7){display:none}
.member-books-table th:nth-child(6),.member-books-table td:nth-child(6),.member-books-table th:nth-child(7),.member-books-table td:nth-child(7){display:none}
.forms{display:none}
.footer{display:none}
.row button{padding:6px 10px;font-size:12px}
.row input{font-size:12px;padding:6px}
.panel{padding:10px;margin-top:10px}
body{overflow-x:hidden}
`;

const shim = `
<script>
/* Preview data layer: answers the app's /api/* calls from the embedded
   sample JSON, in memory only. Nothing here is saved to disk.
   v2 rules mirrored from LibraryService.java: 7-day loans, $1/day fine,
   reading seats 2h / computer seats 1h, computer cap 3h per member per
   week (Mon-Sun), no overlapping double-booking, return at any branch.
   Phase 5 rules mirrored too: one renewal per loan (+7 days from the
   later of the due date and today), blocked when another member is
   waiting (no AVAILABLE copy of that book and another member has it
   out); edit-book copy top-up/removal; member wallet / monthly finance /
   branch comparison derived from wallets.json + loans.json.
   Phase 6 rules mirrored too: admin login (admin / admin123, 401 on a
   wrong password); a seat/computer slot whose start is at or before the
   current time can never be booked (local date + time). */
(function () {
  var DB = window.__LIB_PREVIEW_DATA;
  var origFetch = window.fetch.bind(window);
  function today() { return new Date().toISOString().slice(0, 10); }
  // Phase 6: "today" and "now" on the viewer's own clock, matching the
  // frontend's past-time rule (the backend uses server local time).
  function localToday() {
    var n = new Date();
    var p = function (x) { return String(x).padStart(2, '0'); };
    return n.getFullYear() + '-' + p(n.getMonth() + 1) + '-' + p(n.getDate());
  }
  function nowMinutesLocal() { var n = new Date(); return n.getHours() * 60 + n.getMinutes(); }
  function plusDays(n) { var d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }
  function addDays(iso, n) { var d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }
  function daysBetween(a, b) { return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000); }
  function mondayOf(iso) { var d = new Date(iso + 'T12:00:00'); var day = d.getDay() === 0 ? 7 : d.getDay(); d.setDate(d.getDate() - (day - 1)); return d.toISOString().slice(0, 10); }
  function toMinutes(t) { var p = t.split(':'); return Number(p[0]) * 60 + Number(p[1]); }
  function json(body, status) {
    return new Response(JSON.stringify(body), { status: status || 200, headers: { 'Content-Type': 'application/json' } });
  }
  function err(msg, status) { return json({ message: msg }, status || 400); }
  function nextId(arr, key) { return arr.reduce(function (m, r) { return Math.max(m, r[key] || 0); }, 0) + 1; }
  function fineOf(loan) {
    // For a RETURNED or LOST loan the fine clock stops at the return date
    // (for a lost book, the lost date); for a loan still out, to today.
    var end = (loan.status === 'RETURNED' || loan.status === 'LOST' || loan.status === 'STOLEN') && loan.returnDate ? loan.returnDate : today();
    return Math.max(0, daysBetween(loan.dueDate, end));
  }
  function withFine(loan) { var c = Object.assign({}, loan); c.fine = fineOf(loan); return c; }
  function memberName(id) { var m = DB.members.find(function (x) { return x.memberId === id; }); return m ? m.fullName : ('Member #' + id); }
  function branchName(id) { var b = DB.branches.find(function (x) { return x.branchId === id; }); return b ? b.branchName : ('Branch #' + id); }
  function bookTitleOfCopy(copyId) {
    var cp = DB['book-copies'].find(function (c) { return c.copyId === copyId; });
    if (!cp) return 'Book #' + copyId;
    var bk = DB.books.find(function (b) { return b.bookId === cp.bookId; });
    return bk ? bk.title : ('Book #' + cp.bookId);
  }
  // End-of-day report for a date, mirroring DailyReportService.java.
  function buildDailyReport(date) {
    var returns = DB.loans
      .filter(function (l) { return l.status === 'RETURNED' && l.returnDate === date; })
      .sort(function (a, b) { return a.loanId - b.loanId; })
      .map(function (l) {
        return { loanId: l.loanId, memberId: l.memberId, memberName: memberName(l.memberId), bookTitle: bookTitleOfCopy(l.copyId), copyId: l.copyId, borrowBranchId: l.borrowBranchId, borrowBranchName: branchName(l.borrowBranchId), returnBranchId: l.returnBranchId, returnBranchName: branchName(l.returnBranchId), loanDate: l.loanDate, dueDate: l.dueDate, returnDate: l.returnDate, fine: fineOf(l) };
      });
    var lost = DB['book-copies']
      .filter(function (c) { return c.lostDate === date; })
      .sort(function (a, b) { return a.copyId - b.copyId; })
      .map(function (c) {
        var loan = DB.loans.find(function (l) { return l.copyId === c.copyId && l.status === 'LOST'; });
        var bk = DB.books.find(function (b) { return b.bookId === c.bookId; });
        return { copyId: c.copyId, bookTitle: bk ? bk.title : ('Book #' + c.bookId), branchId: c.branchId, branchName: branchName(c.branchId), memberId: loan ? loan.memberId : null, memberName: loan ? memberName(loan.memberId) : null, loanId: loan ? loan.loanId : null, lostDate: c.lostDate, fine: loan ? fineOf(loan) : 0 };
      });
    var branchCollections = DB.branches.map(function (b) {
      var at = DB['book-copies'].filter(function (c) { return c.branchId === b.branchId; });
      return { branchId: b.branchId, branchName: b.branchName, totalCopies: at.length, availableCopies: at.filter(function (c) { return c.status === 'AVAILABLE'; }).length, issuedCopies: at.filter(function (c) { return c.status === 'ISSUED'; }).length, lostCopies: at.filter(function (c) { return c.status === 'LOST'; }).length };
    });
    var memberUsage = DB.members.map(function (m) {
      var returnedToday = DB.loans.filter(function (l) { return l.memberId === m.memberId && l.status === 'RETURNED' && l.returnDate === date; });
      var lostToday = DB.loans.filter(function (l) { return l.memberId === m.memberId && l.status === 'LOST' && l.returnDate === date; });
      var readingHours = DB['seat-bookings'].filter(function (b) { return b.memberId === m.memberId && b.date === date && b.status === 'ACTIVE'; }).filter(function (b) { var s = DB.seats.find(function (x) { return x.seatId === b.seatId; }); return s && s.type === 'READING'; }).reduce(function (n, b) { return n + b.durationHours; }, 0);
      var computerHours = DB['seat-bookings'].filter(function (b) { return b.memberId === m.memberId && b.date === date && b.status === 'ACTIVE'; }).filter(function (b) { var s = DB.seats.find(function (x) { return x.seatId === b.seatId; }); return !(s && s.type === 'READING'); }).reduce(function (n, b) { return n + b.durationHours; }, 0);
      var fines = returnedToday.reduce(function (n, l) { return n + fineOf(l); }, 0) + lostToday.reduce(function (n, l) { return n + fineOf(l); }, 0);
      return { memberId: m.memberId, memberName: m.fullName, memberType: m.memberType, booksBorrowed: DB.loans.filter(function (l) { return l.memberId === m.memberId && l.loanDate === date; }).length, booksReturned: returnedToday.length, readingSeatHours: readingHours, computerHours: computerHours, finesAccrued: fines };
    });
    var totals = {
      booksBorrowed: memberUsage.reduce(function (n, u) { return n + u.booksBorrowed; }, 0),
      booksReturned: memberUsage.reduce(function (n, u) { return n + u.booksReturned; }, 0),
      finesAccrued: memberUsage.reduce(function (n, u) { return n + u.finesAccrued; }, 0),
      readingSeatHours: memberUsage.reduce(function (n, u) { return n + u.readingSeatHours; }, 0),
      computerHours: memberUsage.reduce(function (n, u) { return n + u.computerHours; }, 0),
      copiesLost: lost.length,
    };
    return { date: date, generatedAt: date + 'T20:00:00', returns: returns, lost: lost, branchCollections: branchCollections, memberUsage: memberUsage, totals: totals };
  }

  window.fetch = function (input, options) {
    var url = typeof input === 'string' ? input : input.url;
    if (url.indexOf('/api/') !== 0) return origFetch(input, options);
    options = options || {};
    var method = (options.method || 'GET').toUpperCase();
    var body = null;
    try { body = options.body ? JSON.parse(options.body) : null; } catch (e) { body = null; }
    var parts = url.split('?')[0].split('/').filter(Boolean); // ['api','books','2','copies']
    var q = {};
    (url.split('?')[1] || '').split('&').forEach(function (kv) {
      if (!kv) return; var p = kv.split('='); q[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || '');
    });
    try {
      if (parts[1] === 'health' && method === 'GET')
        return Promise.resolve(json({ status: 'UP', storage: 'json-files (preview)', data: 'embedded sample data' }));

      if (parts[1] === 'branches' && method === 'GET') {
        // GET /api/branches/{id}/seat-availability?date=YYYY-MM-DD
        // (Phase 6, continued) — whole-day rule: a seat is free for the
        // date if it has no ACTIVE booking on that date.
        if (parts.length === 4 && parts[3] === 'seat-availability') {
          var avBranchId = Number(parts[2]);
          var avBranch = DB.branches.find(function (b) { return b.branchId === avBranchId; });
          if (!avBranch) return Promise.resolve(err('Branch not found', 404));
          var avDate = q.date || today();
          var avAtBranch = DB.seats.filter(function (s) { return s.branchId === avBranchId; });
          var avBooked = {};
          DB['seat-bookings'].forEach(function (b) {
            if (b.status === 'ACTIVE' && b.date === avDate) avBooked[b.seatId] = true;
          });
          var avReading = avAtBranch.filter(function (s) { return s.type !== 'COMPUTER'; });
          var avComputer = avAtBranch.filter(function (s) { return s.type === 'COMPUTER'; });
          var avReadingBooked = avReading.filter(function (s) { return avBooked[s.seatId]; }).map(function (s) { return s.seatId; });
          var avComputerBooked = avComputer.filter(function (s) { return avBooked[s.seatId]; }).map(function (s) { return s.seatId; });
          return Promise.resolve(json({
            branchId: avBranchId, branchName: avBranch.branchName, date: avDate,
            readingTotal: avReading.length, readingAvailable: avReading.length - avReadingBooked.length,
            computerTotal: avComputer.length, computerAvailable: avComputer.length - avComputerBooked.length,
            readingBookedSeatIds: avReadingBooked, computerBookedSeatIds: avComputerBooked,
          }));
        }
        return Promise.resolve(json(DB.branches));
      }

      if (parts[1] === 'books') {
        if (parts.length === 2 && method === 'GET') {
          var list = DB.books.slice();
          if (q.search) {
            var s = q.search.toLowerCase();
            list = list.filter(function (b) {
              return (b.title + ' ' + b.category + ' ' + b.isbn).toLowerCase().indexOf(s) !== -1;
            });
          }
          if (q.category) list = list.filter(function (b) { return b.category === q.category; });
          if (q.authorId) list = list.filter(function (b) { return b.authorId === Number(q.authorId); });
          var page = list.slice(0, 8);
          // Unfiltered list only: also include any book with a copy
          // currently out on loan. The admin member-details view resolves
          // loan titles from this list, and a member's books may sit
          // beyond the first 8 (member 21's are books 6, 8, 9, 14, 18).
          if (!q.search && !q.category && !q.authorId) {
            var outBookIds = {};
            DB['book-copies'].forEach(function (c) { if (c.status === 'ISSUED') outBookIds[c.bookId] = true; });
            DB.books.forEach(function (b) {
              if (outBookIds[b.bookId] && !page.some(function (m) { return m.bookId === b.bookId; })) page.push(b);
            });
          }
          return Promise.resolve(json(page));
        }
        if (parts.length === 3 && parts[2] === 'availability' && method === 'GET') {
          var ab = q.branchId ? Number(q.branchId) : null;
          return Promise.resolve(json(DB.books.map(function (b) {
            var avail = DB['book-copies'].filter(function (c) {
              return c.bookId === b.bookId && c.status === 'AVAILABLE' && (ab === null || c.branchId === ab);
            }).length;
            return { bookId: b.bookId, totalCopies: b.totalCopies, availableCopies: avail };
          })));
        }
        if (parts.length === 2 && method === 'POST') {
          var nb = Object.assign({}, body, { bookId: nextId(DB.books, 'bookId') });
          DB.books.push(nb);
          for (var i = 0; i < (nb.totalCopies || 1); i++)
            DB['book-copies'].push({ copyId: nextId(DB['book-copies'], 'copyId'), bookId: nb.bookId, branchId: 1, status: 'AVAILABLE' });
          return Promise.resolve(json(nb));
        }
        var bookId = Number(parts[2]);
        var book = DB.books.find(function (b) { return b.bookId === bookId; });
        if (!book) return Promise.resolve(err('Book not found', 404));
        if (parts.length === 3 && method === 'GET') return Promise.resolve(json(book));
        if (parts.length === 3 && method === 'PUT') {
          if (!body || !body.title) return Promise.resolve(err('title is required', 400));
          if (!DB.authors.some(function (a) { return a.authorId === Number(body.authorId); }))
            return Promise.resolve(err('Author not found: ' + body.authorId, 404));
          if (!DB.publishers.some(function (p) { return p.publisherId === Number(body.publisherId); }))
            return Promise.resolve(err('Publisher not found: ' + body.publisherId, 404));
          var newTotal = Number(body.totalCopies);
          var bookCopies = DB['book-copies'].filter(function (c) { return c.bookId === bookId; });
          if (newTotal < bookCopies.length) {
            var removable = bookCopies.filter(function (c) { return c.status === 'AVAILABLE'; })
              .sort(function (a, b) { return b.copyId - a.copyId; });
            if (removable.length < bookCopies.length - newTotal)
              return Promise.resolve(err('Cannot reduce copies to ' + newTotal + ': only ' + removable.length + ' AVAILABLE copy/copies can be removed', 400));
            for (var ri = 0; ri < bookCopies.length - newTotal; ri++) {
              var gone = removable[ri];
              DB['book-copies'] = DB['book-copies'].filter(function (c) { return c.copyId !== gone.copyId; });
            }
          }
          book.title = body.title; book.category = body.category;
          book.authorId = Number(body.authorId); book.publisherId = Number(body.publisherId);
          book.isbn = body.isbn || ''; book.publishYear = Number(body.publishYear);
          book.totalCopies = newTotal;
          var after = DB['book-copies'].filter(function (c) { return c.bookId === bookId; }).length;
          for (var ai = after; ai < newTotal; ai++)
            DB['book-copies'].push({ copyId: nextId(DB['book-copies'], 'copyId'), bookId: bookId, branchId: 1, status: 'AVAILABLE' });
          return Promise.resolve(json(book));
        }
        if (parts.length === 4 && parts[3] === 'copies' && method === 'GET')
          return Promise.resolve(json(DB['book-copies'].filter(function (c) { return c.bookId === bookId; })));
      }

      if (parts[1] === 'authors') {
        if (method === 'GET') return Promise.resolve(json(DB.authors));
        if (method === 'POST') {
          var na = Object.assign({}, body, { authorId: nextId(DB.authors, 'authorId') });
          DB.authors.push(na); return Promise.resolve(json(na));
        }
      }
      if (parts[1] === 'publishers') {
        if (method === 'GET') return Promise.resolve(json(DB.publishers));
        if (method === 'POST') {
          var np = Object.assign({}, body, { publisherId: nextId(DB.publishers, 'publisherId') });
          DB.publishers.push(np); return Promise.resolve(json(np));
        }
      }
      if (parts[1] === 'members') {
        if (parts.length === 2 && method === 'GET') {
          // Compact preview: first 8 members, plus the newest member so a
          // just-added member can log in and be checked here.
          var mlist = DB.members.slice(0, 8);
          var newest = DB.members.slice().sort(function (a, b) { return b.memberId - a.memberId; })[0];
          if (newest && !mlist.some(function (m) { return m.memberId === newest.memberId; })) mlist = mlist.concat([newest]);
          return Promise.resolve(json(mlist));
        }
        if (parts.length === 2 && method === 'POST') {
          var nm = Object.assign({}, body, { memberId: nextId(DB.members, 'memberId'), joinDate: today(), status: 'ACTIVE' });
          DB.members.push(nm); return Promise.resolve(json(nm));
        }
        // GET /api/members/{id}/loans — parts: ['api','members','{id}','loans']
        if (parts.length === 4 && parts[3] === 'loans' && method === 'GET') {
          var mid = Number(parts[2]);
          return Promise.resolve(json(DB.loans.filter(function (l) { return l.memberId === mid; }).map(withFine)));
        }
        // GET /api/members/{id}/seat-bookings (Phase 6, continued) — one
        // member's seat bookings, oldest first by date/time.
        if (parts.length === 4 && parts[3] === 'seat-bookings' && method === 'GET') {
          var sbMid = Number(parts[2]);
          var sb = DB['seat-bookings'].filter(function (b) { return b.memberId === sbMid; })
            .sort(function (a, b) {
              if (a.date !== b.date) return a.date < b.date ? -1 : 1;
              return a.startTime < b.startTime ? -1 : 1;
            });
          return Promise.resolve(json(sb));
        }
        // GET /api/members/{id}/wallet (Phase 5) — fines paid + fines due.
        if (parts.length === 4 && parts[3] === 'wallet' && method === 'GET') {
          var wid = Number(parts[2]);
          var wMember = DB.members.find(function (m) { return m.memberId === wid; });
          if (!wMember) return Promise.resolve(err('Member not found', 404));
          var paid = DB.wallets.filter(function (e) { return e.memberId === wid; })
            .slice().sort(function (a, b) { return b.walletEntryId - a.walletEntryId; });
          var paidFines = paid.map(function (e) {
            var bk = DB.books.find(function (x) { return x.bookId === e.bookId; });
            return { walletEntryId: e.walletEntryId, loanId: e.loanId, bookTitle: bk ? bk.title : ('Book #' + e.bookId), branchName: branchName(e.branchId), fineAmount: e.fineAmount, date: e.date };
          });
          var openFines = DB.loans.filter(function (l) { return l.memberId === wid && (l.status === 'ISSUED' || l.status === 'LOST' || l.status === 'STOLEN'); })
            .map(function (l) {
              var f = fineOf(l);
              return { loanId: l.loanId, bookTitle: bookTitleOfCopy(l.copyId), dueDate: l.dueDate, status: l.status, fine: f };
            })
            .filter(function (o) { return o.fine > 0; });
          var finesDue = openFines.reduce(function (n, o) { return n + o.fine; }, 0);
          return Promise.resolve(json({
            memberId: wid, memberName: wMember.fullName,
            finesPaid: paid.reduce(function (n, e) { return n + e.fineAmount; }, 0),
            finesPaidCount: paid.length, finesDue: finesDue,
            paidFines: paidFines, openFines: openFines,
          }));
        }
      }

      if (parts[1] === 'loans') {
        if (parts.length === 2 && method === 'GET')
          return Promise.resolve(json(DB.loans.map(withFine)));
        if (parts.length === 3 && parts[2] === 'issue' && method === 'POST') {
          var member = DB.members.find(function (m) { return m.memberId === Number(body.memberId); });
          if (!member) return Promise.resolve(err('Member not found', 404));
          var bk = DB.books.find(function (b) { return b.bookId === Number(body.bookId); });
          if (!bk) return Promise.resolve(err('Book not found', 404));
          var branchId = Number(body.branchId) || 1;
          var copy = DB['book-copies'].find(function (c) { return c.bookId === bk.bookId && c.branchId === branchId && c.status === 'AVAILABLE'; });
          if (!copy) return Promise.resolve(err('No available copy for this book at that branch', 400));
          copy.status = 'ISSUED';
          var loan = { loanId: nextId(DB.loans, 'loanId'), memberId: member.memberId, copyId: copy.copyId, loanDate: today(), dueDate: plusDays(7), returnDate: null, status: 'ISSUED', borrowBranchId: branchId, returnBranchId: 0, fine: 0 };
          DB.loans.push(loan);
          return Promise.resolve(json(withFine(loan)));
        }
        if (parts.length === 4 && parts[3] === 'return' && method === 'POST') {
          var ln = DB.loans.find(function (l) { return l.loanId === Number(parts[2]); });
          if (!ln) return Promise.resolve(err('Loan not found', 404));
          if (ln.status !== 'ISSUED') return Promise.resolve(err('Loan is not currently issued', 400));
          var retBranch = (body && Number(body.returnBranchId)) || ln.borrowBranchId;
          ln.status = 'RETURNED'; ln.returnDate = today(); ln.returnBranchId = retBranch;
          var cp = DB['book-copies'].find(function (c) { return c.copyId === ln.copyId; });
          if (cp) { cp.status = 'AVAILABLE'; cp.branchId = retBranch; }
          // Phase 4: a fined return grows the return branch's wallet.
          var retFine = fineOf(ln);
          if (retFine > 0) {
            DB.wallets.push({ walletEntryId: nextId(DB.wallets, 'walletEntryId'), loanId: ln.loanId, copyId: ln.copyId, bookId: cp ? cp.bookId : 0, memberId: ln.memberId, branchId: retBranch, fineAmount: retFine, date: ln.returnDate });
          }
          return Promise.resolve(json(withFine(ln)));
        }
        // Phase 5: renew a loan once, +7 days from the later of the due
        // date and today. Blocked when already renewed, or when another
        // member is waiting (no AVAILABLE copy and another member has
        // this book out).
        if (parts.length === 4 && parts[3] === 'renew' && method === 'POST') {
          var rl = DB.loans.find(function (l) { return l.loanId === Number(parts[2]); });
          if (!rl) return Promise.resolve(err('Loan not found', 404));
          if (rl.status !== 'ISSUED') return Promise.resolve(err('Only a loan that is still out can be renewed', 400));
          if (rl.renewed) return Promise.resolve(err('Loan was already renewed once — no second renewal.', 400));
          var rcp = DB['book-copies'].find(function (c) { return c.copyId === rl.copyId; });
          var rBookId = rcp ? rcp.bookId : 0;
          var rAvail = DB['book-copies'].filter(function (c) { return c.bookId === rBookId && c.status === 'AVAILABLE'; }).length;
          var rWaiting = rAvail === 0 && DB.loans.some(function (l) {
            if (l.status !== 'ISSUED' || l.loanId === rl.loanId || l.memberId === rl.memberId) return false;
            var lc = DB['book-copies'].find(function (c) { return c.copyId === l.copyId; });
            return lc && lc.bookId === rBookId;
          });
          if (rWaiting) return Promise.resolve(err('Another member is waiting for this book — no copy is free, so this loan cannot be renewed.', 400));
          var rBase = rl.dueDate > today() ? rl.dueDate : today();
          rl.dueDate = addDays(rBase, 7);
          rl.renewed = true;
          return Promise.resolve(json(withFine(rl)));
        }
      }

      // Phase 6: admin login — same default as the backend (admin / admin123).
      // A wrong username or password gets a 401 and opens nothing.
      if (parts[1] === 'admin' && parts[2] === 'login' && method === 'POST') {
        if (body && body.username === 'admin' && body.password === 'admin123')
          return Promise.resolve(json({ username: 'admin', role: 'ADMIN' }));
        return Promise.resolve(err('Wrong admin username or password.', 401));
      }

      if (parts[1] === 'admin' && parts[2] === 'member-summary' && method === 'GET') {
        var summary = DB.members.map(function (m) {
          var issued = DB.loans.filter(function (l) { return l.memberId === m.memberId && l.status === 'ISSUED'; });
          var totalFine = 0;
          var loans = issued.map(function (l) {
            var f = fineOf(l); totalFine += f;
            var cp2 = DB['book-copies'].find(function (c) { return c.copyId === l.copyId; });
            var title = cp2 ? (DB.books.find(function (b) { return b.bookId === cp2.bookId; }) || {}).title : ('Book #' + l.copyId);
            return { loanId: l.loanId, copyId: l.copyId, bookTitle: title, loanDate: l.loanDate, dueDate: l.dueDate, borrowBranchId: l.borrowBranchId, fine: f };
          });
          return { memberId: m.memberId, fullName: m.fullName, booksTaken: loans.length, totalFine: totalFine, loans: loans };
        });
        return Promise.resolve(json(summary));
      }

      if (parts[1] === 'admin' && parts[2] === 'daily-reports' && parts.length === 3 && method === 'GET') {
        var reportDates = DB['daily-reports'].map(function (r) { return r.date; }).sort();
        return Promise.resolve(json(reportDates));
      }

      // Phase 5: one day's totals per saved report (borrowed-vs-returned chart).
      if (parts[1] === 'admin' && parts[2] === 'daily-reports' && parts[3] === 'totals' && method === 'GET') {
        var totals = DB['daily-reports'].slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; })
          .map(function (r) {
            return { date: r.date, booksBorrowed: r.totals.booksBorrowed, booksReturned: r.totals.booksReturned, finesAccrued: r.totals.finesAccrued, readingSeatHours: r.totals.readingSeatHours, computerHours: r.totals.computerHours, copiesLost: r.totals.copiesLost };
          });
        return Promise.resolve(json(totals));
      }

      if (parts[1] === 'admin' && parts[2] === 'daily-report') {
        if (method === 'GET') {
          var saved = DB['daily-reports'].find(function (r) { return r.date === q.date; });
          if (!saved) return Promise.resolve(err('No daily report for date: ' + q.date, 404));
          return Promise.resolve(json(saved));
        }
        if (method === 'POST' && parts[3] === 'run') {
          var runDate = (body && body.date) || today();
          var built = buildDailyReport(runDate);
          var idx = DB['daily-reports'].findIndex(function (r) { return r.date === runDate; });
          if (idx >= 0) DB['daily-reports'][idx] = built; else DB['daily-reports'].push(built);
          DB['daily-reports'].sort(function (a, b) { return a.date < b.date ? -1 : 1; });
          return Promise.resolve(json(built));
        }
      }

      // Phase 4: Finance tab — fines ledger (wallets.json) with per-day/per-branch
      // collections, per-branch totals, per-book totals and the grand total.
      if (parts[1] === 'admin' && parts[2] === 'finance' && parts.length === 3 && method === 'GET') {
        var wEntries = DB.wallets.slice().sort(function (a, b) { return a.walletEntryId - b.walletEntryId; });
        var rows = wEntries.map(function (e) {
          var bk = DB.books.find(function (x) { return x.bookId === e.bookId; });
          return { walletEntryId: e.walletEntryId, loanId: e.loanId, copyId: e.copyId, bookId: e.bookId, bookTitle: bk ? bk.title : ('Book #' + e.bookId), memberId: e.memberId, memberName: memberName(e.memberId), branchId: e.branchId, branchName: branchName(e.branchId), fineAmount: e.fineAmount, date: e.date };
        });
        var dailyMap = {};
        wEntries.forEach(function (e) {
          var k = e.date + '|' + e.branchId;
          if (!dailyMap[k]) dailyMap[k] = { date: e.date, branchId: e.branchId, branchName: branchName(e.branchId), amount: 0, entries: 0 };
          dailyMap[k].amount += e.fineAmount; dailyMap[k].entries += 1;
        });
        var daily = Object.keys(dailyMap).map(function (k) { return dailyMap[k]; }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.branchId - b.branchId; });
        var lending = DB.branches.filter(function (b) { return b.lending !== false && !b.central; });
        var branchTotals = lending.map(function (b) {
          var at = wEntries.filter(function (e) { return e.branchId === b.branchId; });
          return { branchId: b.branchId, branchName: b.branchName, total: at.reduce(function (n, e) { return n + e.fineAmount; }, 0), entries: at.length };
        });
        var bookMap = {};
        wEntries.forEach(function (e) {
          if (!bookMap[e.bookId]) { var bk2 = DB.books.find(function (x) { return x.bookId === e.bookId; }); bookMap[e.bookId] = { bookId: e.bookId, bookTitle: bk2 ? bk2.title : ('Book #' + e.bookId), returns: 0, totalFine: 0 }; }
          bookMap[e.bookId].returns += 1; bookMap[e.bookId].totalFine += e.fineAmount;
        });
        var bookTotals = Object.keys(bookMap).map(function (k) { return bookMap[k]; }).sort(function (a, b) { return b.totalFine - a.totalFine; });
        var grandTotal = wEntries.reduce(function (n, e) { return n + e.fineAmount; }, 0);
        return Promise.resolve(json({ entries: rows, dailyCollections: daily, branchTotals: branchTotals, bookTotals: bookTotals, grandTotal: grandTotal }));
      }

      // Phase 4: Super Admin — per-branch wallet balance, lost and stolen counts.
      if (parts[1] === 'admin' && parts[2] === 'super-admin' && parts.length === 3 && method === 'GET') {
        var lending2 = DB.branches.filter(function (b) { return b.lending !== false && !b.central; });
        var saRows = lending2.map(function (b) {
          var wallet = DB.wallets.filter(function (e) { return e.branchId === b.branchId; }).reduce(function (n, e) { return n + e.fineAmount; }, 0);
          var at = DB['book-copies'].filter(function (c) { return c.branchId === b.branchId; });
          return { branchId: b.branchId, branchName: b.branchName, walletBalance: wallet, lostCopies: at.filter(function (c) { return c.status === 'LOST'; }).length, stolenCopies: at.filter(function (c) { return c.status === 'STOLEN'; }).length, totalCopies: at.length };
        });
        var central = DB.branches.find(function (b) { return b.central; }) || null;
        var saGrand = saRows.reduce(function (n, r) { return n + r.walletBalance; }, 0);
        var saLost = saRows.reduce(function (n, r) { return n + r.lostCopies; }, 0);
        var saStolen = saRows.reduce(function (n, r) { return n + r.stolenCopies; }, 0);
        return Promise.resolve(json({ branches: saRows, centralBranch: central, grandTotal: saGrand, totalLost: saLost, totalStolen: saStolen }));
      }

      // Phase 5: monthly finance — fines collected per calendar month, by branch.
      if (parts[1] === 'admin' && parts[2] === 'finance' && parts[3] === 'monthly' && method === 'GET') {
        var months = {};
        DB.wallets.forEach(function (e) {
          var m = e.date.slice(0, 7);
          if (!months[m]) months[m] = [];
          months[m].push(e);
        });
        var lendingM = DB.branches.filter(function (b) { return b.lending !== false && !b.central; });
        var monthRows = Object.keys(months).sort().map(function (m) {
          var inMonth = months[m];
          var total = inMonth.reduce(function (n, e) { return n + e.fineAmount; }, 0);
          var branchesM = lendingM.map(function (b) {
            var at = inMonth.filter(function (e) { return e.branchId === b.branchId; });
            return { branchId: b.branchId, branchName: b.branchName, total: at.reduce(function (n, e) { return n + e.fineAmount; }, 0), entries: at.length };
          });
          return { month: m, total: total, entries: inMonth.length, branches: branchesM };
        });
        var mGrand = DB.wallets.reduce(function (n, e) { return n + e.fineAmount; }, 0);
        return Promise.resolve(json({ months: monthRows, grandTotal: mGrand }));
      }

      // Phase 5: super-admin branch comparison — top 5 books + top 5 members per branch.
      if (parts[1] === 'admin' && parts[2] === 'super-admin' && parts[3] === 'comparison' && method === 'GET') {
        var lendingC = DB.branches.filter(function (b) { return b.lending !== false && !b.central; });
        var compRows = lendingC.map(function (b) {
          var at = DB.loans.filter(function (l) { return l.borrowBranchId === b.branchId; });
          var bookCount = {};
          at.forEach(function (l) {
            var cp = DB['book-copies'].find(function (c) { return c.copyId === l.copyId; });
            var bid = cp ? cp.bookId : 0;
            if (bid) bookCount[bid] = (bookCount[bid] || 0) + 1;
          });
          var topBooks = Object.keys(bookCount).map(function (k) {
            var bk = DB.books.find(function (x) { return x.bookId === Number(k); });
            return { bookId: Number(k), bookTitle: bk ? bk.title : ('Book #' + k), loans: bookCount[k] };
          }).sort(function (x, y) { return y.loans - x.loans || x.bookId - y.bookId; }).slice(0, 5);
          var memCount = {};
          at.forEach(function (l) { memCount[l.memberId] = (memCount[l.memberId] || 0) + 1; });
          var topMembers = Object.keys(memCount).map(function (k) {
            return { memberId: Number(k), memberName: memberName(Number(k)), loans: memCount[k] };
          }).sort(function (x, y) { return y.loans - x.loans || x.memberId - y.memberId; }).slice(0, 5);
          return { branchId: b.branchId, branchName: b.branchName, totalLoans: at.length, topBooks: topBooks, topMembers: topMembers };
        });
        return Promise.resolve(json({ branches: compRows }));
      }

      // GET /api/copies (Phase 6, continued) — all physical copies, so
      // the admin member-details view can resolve a loan's copy to its book.
      if (parts[1] === 'copies' && parts.length === 2 && method === 'GET')
        return Promise.resolve(json(DB['book-copies']));

      if (parts[1] === 'copies' && parts.length === 4 && parts[3] === 'lost' && method === 'POST') {
        var lostCopy = DB['book-copies'].find(function (c) { return c.copyId === Number(parts[2]); });
        if (!lostCopy) return Promise.resolve(err('Copy not found', 404));
        if (lostCopy.status === 'LOST') return Promise.resolve(err('Copy is already lost', 400));
        if (lostCopy.status === 'ISSUED') {
          var outLoan = DB.loans.find(function (l) { return l.copyId === lostCopy.copyId && l.status === 'ISSUED'; });
          if (outLoan) { outLoan.status = 'LOST'; outLoan.returnDate = today(); outLoan.returnBranchId = outLoan.borrowBranchId; }
        }
        lostCopy.status = 'LOST';
        lostCopy.lostDate = today();
        return Promise.resolve(json(lostCopy));
      }

      // Phase 4: mark a copy stolen (distinct from lost; closes an open loan
      // as STOLEN and the fine clock stops at the stolen date).
      if (parts[1] === 'copies' && parts.length === 4 && parts[3] === 'stolen' && method === 'POST') {
        var stolenCopy = DB['book-copies'].find(function (c) { return c.copyId === Number(parts[2]); });
        if (!stolenCopy) return Promise.resolve(err('Copy not found', 404));
        if (stolenCopy.status === 'STOLEN') return Promise.resolve(err('Copy is already stolen', 400));
        if (stolenCopy.status === 'LOST') return Promise.resolve(err('Copy is already lost', 400));
        if (stolenCopy.status === 'ISSUED') {
          var stLoan = DB.loans.find(function (l) { return l.copyId === stolenCopy.copyId && l.status === 'ISSUED'; });
          if (stLoan) { stLoan.status = 'STOLEN'; stLoan.returnDate = today(); stLoan.returnBranchId = stLoan.borrowBranchId; }
        }
        stolenCopy.status = 'STOLEN';
        stolenCopy.stolenDate = today();
        return Promise.resolve(json(stolenCopy));
      }

      if (parts[1] === 'seats' && method === 'GET') {
        var seats = DB.seats.slice();
        if (q.branchId) seats = seats.filter(function (s) { return s.branchId === Number(q.branchId); });
        if (q.type) seats = seats.filter(function (s) { return s.type === q.type; });
        return Promise.resolve(json(seats));
      }

      if (parts[1] === 'seat-bookings') {
        if (parts.length === 2 && method === 'GET') {
          var bookings = DB['seat-bookings'].slice();
          if (q.memberId) bookings = bookings.filter(function (b) { return b.memberId === Number(q.memberId); });
          if (q.branchId) bookings = bookings.filter(function (b) { return b.branchId === Number(q.branchId); });
          return Promise.resolve(json(bookings));
        }
        if (parts.length === 2 && method === 'POST') {
          var sm = DB.members.find(function (m) { return m.memberId === Number(body.memberId); });
          if (!sm) return Promise.resolve(err('Member not found', 404));
          var seat = DB.seats.find(function (s) { return s.seatId === Number(body.seatId); });
          if (!seat) return Promise.resolve(err('Seat not found', 404));
          if (!body.date || body.date < today()) return Promise.resolve(err('Cannot book a seat in the past', 400));
          // Phase 6: for today's date the start time must be later than now.
          if (body.date === localToday() && toMinutes(body.startTime) <= nowMinutesLocal())
            return Promise.resolve(err('Cannot book a seat in the past: that time has already passed today', 400));
          var duration = seat.type === 'COMPUTER' ? 1 : 2;
          var start = toMinutes(body.startTime);
          var end = start + duration * 60;
          var clash = DB['seat-bookings'].some(function (b) {
            if (b.status !== 'ACTIVE' || b.seatId !== seat.seatId || b.date !== body.date) return false;
            var os = toMinutes(b.startTime), oe = os + b.durationHours * 60;
            return start < oe && os < end;
          });
          if (clash) return Promise.resolve(err('Seat ' + seat.label + ' is already booked at that time', 400));
          if (seat.type === 'COMPUTER') {
            var monday = mondayOf(body.date), sunday = addDays(monday, 6);
            var used = DB['seat-bookings']
              .filter(function (b) { return b.status === 'ACTIVE' && b.memberId === sm.memberId && b.date >= monday && b.date <= sunday; })
              .filter(function (b) { var st = DB.seats.find(function (s) { return s.seatId === b.seatId; }); return st && st.type === 'COMPUTER'; })
              .reduce(function (n, b) { return n + b.durationHours; }, 0);
            if (used + duration > 3) return Promise.resolve(err('Computer limit: 3 hours per week. Member already has ' + used + ' hour(s) booked that week.', 400));
          }
          var booking = { bookingId: nextId(DB['seat-bookings'], 'bookingId'), memberId: sm.memberId, seatId: seat.seatId, branchId: seat.branchId, date: body.date, startTime: body.startTime, durationHours: duration, status: 'ACTIVE' };
          DB['seat-bookings'].push(booking);
          return Promise.resolve(json(booking));
        }
        if (parts.length === 4 && parts[3] === 'cancel' && method === 'POST') {
          var bk2 = DB['seat-bookings'].find(function (b) { return b.bookingId === Number(parts[2]); });
          if (!bk2) return Promise.resolve(err('Seat booking not found', 404));
          if (bk2.status !== 'ACTIVE') return Promise.resolve(err('Seat booking is not currently active', 400));
          bk2.status = 'CANCELLED';
          return Promise.resolve(json(bk2));
        }
      }

      return Promise.resolve(err('Unknown preview route: ' + url, 404));
    } catch (e) {
      return Promise.resolve(err('Preview error: ' + e.message, 500));
    }
  };
})();
</script>
`;

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Library System Texas</title>
<style>
${css}
</style>
<style>
${compactCss}
</style>
<script>
window.__LIB_PREVIEW_DATA = ${JSON.stringify(data)};
</script>
${shim}
</head>
<body>
<div style="background:#eef3f7;color:#1f4e79;font-size:11px;line-height:1.4;padding:6px 10px;font-family:system-ui,sans-serif">Compact preview (Phase 6) — My Library now shows 10 books per page, the seat map and seat booking sit right below the books, the Admin Overview needs an admin login (admin / admin123) and is hidden from members, and a seat can no longer be booked for a time that has already passed today. Log in as one of the first 8 members — or as the newest member, ${newestMember.fullName} — pick a branch, borrow books with the Borrow button (7-day loans, $1/day fine), book seats, and open the End of Day tab for the 31 daily reports (Nov 9–Dec 9). First 8 of 50 books (plus books currently out on loan, so member details show their titles), first 8 of ${memberCount} members plus the newest member. Admin Overview now also has Member Details (pick a member, see their loans, fines and seat bookings) and Branch Seats (seats free per branch per day). Add-book / Issue / Seat-booking forms are hidden here; the full app on Windows has them. Lost copies show in red on the admin Books tab (Mark lost / Mark stolen). Changes here don't save.</div>
<div id="root"></div>
<script type="module">
${js}
</script>
</body>
</html>
`;

writeFileSync(outPath, html);
console.log(`Wrote ${outPath} (${html.length} bytes)`);
