# Library System Texas

A personal library app: log in as a member at one of five lending branches,
browse books, borrow and return them, and book reading and computer seats.
Built to learn the full stack — React frontend, Spring Boot backend —
**without any database**.

All data lives in plain JSON text files in `backend/data/` (open one in
Notepad to see it). The files are part of the project, so they check into
GitHub together with the code, and anyone who clones the repo gets the data
too. Later the same app can switch to Oracle without changing the screens —
see [docs/data-model.md](docs/data-model.md).

This is a new, separate app from the `Library_System` repo (Oracle + Spring
Boot + React). It reuses the same library idea and the same sample data from
that repo's `Lib_dbo/10_sample_data.sql`, converted into JSON.

## What it does (Phase 2)

| Screen | What you can do |
| --- | --- |
| Login | Two ways in. **Member:** pick your member name and the branch you are at, then Log in — no password. The branch you pick becomes your current branch. **Admin:** username + password (default `admin` / `admin123`) — only an admin login sees the Admin Overview tab. |
| My Library | Browse books — **10 per page** — see copies at your branch, Borrow (7-day loan); your loans with due dates and fines, Return at any branch; **below the books, the seat map and seat booking** (book a reading seat, 2 hours, or a computer seat, 1 hour, max 3 hours per week); your seat bookings in the sidebar, Cancel |
| Admin Overview | **Admin login only (Phase 6)** — members never see this tab. Every member with the books they have taken, each due date and fine; all seat bookings. **Phase 4:** three sub-tabs — Overview (as before), Finance, Super Admin. **Phase 6 (continued):** two more sub-tabs — Member Details (pick a member, see their loans, fines and seat bookings) and Branch Seats (seats free per branch per day) |
| End of Day | Pick a date and see that day's report (returns, copies lost, collections per branch, member usage, totals); "Run end-of-day report" generates today's report now |
| Books | Search by title / category / ISBN, see author, publisher and copy count, view copies, add a book, issue a book to a member at a branch; mark a copy lost or stolen |
| Authors | List, add |
| Publishers | List, add |
| Members | List, add (STUDENT / PROFESSIONAL) |
| Loans | List loans (with branch and fine), return a loan at any branch; lost loans show in red with the lost date |
| End of Day | Pick a date and view that day's report — returns, copies lost, collections per branch, member usage; list of saved report dates; run today's report now |

**Loans (Phase 2):** books go out for **7 days**; after that the fine is **$1 per
day per book**. Issuing a book takes the first AVAILABLE copy of that book AT
the branch you are at. Returning a loan marks the copy AVAILABLE again AT the
branch you return it to — a book borrowed at Irving can be returned at
Ranchview, MacArthur, Louise Valley or Central Park, and the copy then belongs
to that branch.

**Lost copies (Phase 3):** on the admin Books tab, open a book's Copies panel
and press **Mark lost** on any AVAILABLE or ISSUED copy (it asks you to
confirm first). A LOST copy cannot be borrowed and does not count as
available; it shows in red with the lost date. If the copy was out on loan,
that loan closes as LOST and the fine clock stops at the lost date (the
return date shown for a lost loan IS the lost date).

**Seats (Phase 2):** each branch has **50 reading seats** (R-1…R-50, bookable for
2 hours) and **20 computer seats** (C-1…C-20, 1-hour slots). Computer use is
capped at **3 hours total per member per week** (Monday–Sunday). A seat cannot
be double-booked for overlapping times on the same day.

## What it does (Phase 4 — library look, branch wallets, Finance tab, super admin)

**Library look:** warm wood and paper tones (browns, greens, golds) across
every screen, with a CSS bookshelf strip under the header — no external
images anywhere. The same look is on the end-of-day report page
(`~/workspace/library-end-of-day-report-2026-12-09.html`, rebuilt from
`daily-reports.json` by `tools/render-eod-report.mjs`).

**Wallet per branch:** every time a book is returned with a fine, the fine
is recorded in the fines ledger `backend/data/wallets.json` — loan id,
copy, book, member, the branch it was returned to, fine amount, date.
Each branch's wallet balance is the sum of fines collected at that branch.
Returning an overdue book updates the wallet automatically
(`LibraryService.returnBook`); the file is the source of truth, so the
wallet survives a restart. The test-data generator rebuilds the wallet
from `loans.json` after every run (`tools/build-wallet.mjs`, or
`node tools/build-wallet.mjs` by hand). On-time returns record nothing.
A LOST loan's fine (if any) is accrued on the loan but is **not** a
collected fine, so it is not in the wallet.

**Finance tab** (Admin Overview → Finance): daily collections per day per
branch, per-branch totals, per-book totals (return amount and total fine
paid for each book), and the grand total — all derived from the wallet.

**Central Library + Super Admin:** `branches.json` has a sixth branch,
Central Library (branch 6, `central: true`, `lending: false`, capacity 0)
— the admin-only hub. It holds no copies and no seats and never appears
in the login, borrow/return or seat-booking dropdowns. Admin Overview →
Super Admin shows, for EACH of the five lending branches, the wallet
balance, how many copies are reported LOST and how many are reported
STOLEN. Copies have distinct LOST and STOLEN statuses (admin can mark a
copy lost or stolen from the Books → Copies panel; neither can be
borrowed again). Super Admin is a tab in the admin view. Since Phase 6
the admin view opens only after an admin login (username + password) —
members never see the Admin Overview tab at all.

**Current numbers (from the data, Dec 9, 2026):** wallet grand total
**$938** across 631 fined returns — Irving $214, Ranchview $175,
MacArthur $211, Louise Valley $159, Central Park $179. Lost copies: 4
(one each at Irving, Ranchview, MacArthur, Louise Valley). Stolen
copies: 0.

## What it does (Phase 5 — search, seat map, renewals, charts, member wallet, monthly finance)

**Better search (Phase 1 improvements):** the Books tab and the My Library
book list now search by exact **category** (TECH / SCIENCE / FICTION / MATH /
HISTORY) and by **author**, as well as the free-text search (title / category /
ISBN). The book list also shows a **Free** column — how many copies of each
book are AVAILABLE right now (at your branch on My Library, across all
branches on the Books tab). The admin can **edit a book's details** from the
Books tab (Edit button per row): title, category, author, publisher, ISBN,
publish year, copy count. Raising the copy count adds new AVAILABLE copies at
Irving; lowering it removes AVAILABLE copies only — never a copy out on loan,
lost or stolen — and the save fails with a clear message when there are not
enough AVAILABLE copies to remove.

**Seat map (Phase 2 improvements):** a visual grid of a branch's seats for a
date and start time — green is free, red is busy — on My Library (above the
booking form) and on Admin Overview → Overview. Reading seats (R-1…R-50) and
computer seats (C-1…C-20) are shown separately with free counts. Clicking a
green seat on My Library picks it for booking. "Busy" uses the same overlap
rule as booking (reading 2 hours, computer 1 hour).

**Loan renewal (Phase 2 improvements) — THE RENEWAL RULE:** a member can
renew a loan **once**, for **7 extra days**. The new due date is 7 days after
the later of the current due date and today (so renewing an overdue loan gives
7 days from today, renewing early extends from the due date). Renewal only
works while the loan is still out (ISSUED), and it is **blocked when another
member is waiting for that book** — "waiting" means there is no AVAILABLE
copy of the same book at any branch AND at least one other member currently
has a copy of that book out. There is no hold/waiting list yet, so that is
the whole definition. A renewed loan shows "Renewed" and cannot be renewed
again. Renew from My Library → My loans → Renew.

**End of Day chart + print (Phase 3 improvements):** the End of Day page has
a borrowed-vs-returned bar chart across the month (one pair of bars per day —
green borrowed, brown returned — from the 31 saved daily reports, Nov 9–Dec 9,
2026), drawn as pure SVG with no chart library. **Print report** prints the
daily report in the same warm library look (header, tabs, buttons and forms
are hidden on paper). The standalone report page
(`~/workspace/library-end-of-day-report-2026-12-09.html`, rebuilt by
`tools/render-eod-report.mjs`) has the same print button.

**Member wallet (Phase 4 improvements):** My Library → My wallet shows what
a member has **paid** in fines (from the fines ledger) and what they **owe
right now** (fines accruing on books still out, plus lost/stolen books),
with the list of fines paid (date, book, branch returned to) and the fines
accruing now (book, due date, fine so far).

**Monthly finance (Phase 4 improvements):** Admin Overview → Finance →
Monthly collections shows fines collected per calendar month (2026-11:
$591, 2026-12: $347, grand total $938), broken down by branch, from the
fines ledger.

**Branch comparison (Phase 4 improvements):** Admin Overview → Super Admin →
Branch comparison shows, side by side for each branch, the **5 most
borrowed books** and the **5 most active members** (by loans borrowed at
that branch), derived from `loans.json`.

## What it does (Phase 6 — 10-per-page My Library, seat map below books, admin login, no past-time bookings)

**My Library, 10 books per page:** the book list on My Library shows **10
books on one page**, with Prev / Next buttons and page numbers underneath
("Showing 1–10 of 50 books"). The page resets to 1 on a new search, when
the search is cleared, and when the member switches branch. The search
filters (title, category, author) still apply first — paging works on the
filtered list.

**Seat map + booking below the books:** on My Library the **seat map** and
the **Book a seat form** sit directly underneath the books table, so a
member sees books first, then seats, on the same page. The **sidebar**
("My seat bookings", next to the booking form) is unchanged — a seat you
book shows up there right away, with Cancel, exactly as before.

**Admin login (the one password in the app):** the login screen now has
two modes, **Member** and **Admin**. Member login is unchanged — pick a
member name and a branch, no password. Admin login asks for a username and
a password; the default is **`admin` / `admin123`**. The password is
checked **on the server** (`POST /api/admin/login`, credentials in
`backend/src/main/resources/application.properties` —
`app.admin-username` / `app.admin-password` — change them there in that
one place and restart the backend). A wrong username or password gets a
401 and opens nothing. **After an admin login the Admin Overview tab
appears** (Overview / Finance / Super Admin as before) and the admin
lands on it. **After a member login the Admin Overview tab does not
appear at all** — members never see it. No other tab changed: Books,
Authors, Publishers, Members, Loans and End of Day keep the visibility
they always had. Admins do not borrow books, so My Library shows an admin
a short note instead of the member page. This is a learning-app login,
not real security — anyone who can read the config file knows the
password, and there is no lockout or session expiry (logging out clears
it).

**No booking in the past:** a seat or computer slot whose start is at or
before the current moment can never be booked — for **today's date** the
start time must be **later than the current time** (for example, at
10:30 you can no longer book today at 9:00 or 10:00, only 11:00 and
later). Booking a past date was already blocked; this closes the
same-day gap. It is enforced in **both** places: the My Library form
only offers start times still ahead today (and refuses a past start
with a clear message if the clock moves past the chosen time), and the
backend rejects it with a 400 error (`LibraryService.bookSeat` compares
the chosen date + start time against the server's current date and
time). It applies to reading seats (2 hours) and computer seats
(1 hour) alike. The standalone preview enforces the same rule.

**Admin member details (Phase 6, continued):** on the **Admin Overview** tab there is a new
**Member Details** sub-tab. Pick a member from the **Select member** dropdown and click
**View** — a separate Member Details page opens (with a **← Back to Admin Overview**
button) showing everything about that member: name, type (PROFESSIONAL / STUDENT),
email, phone, join date and status; summary counts (total books taken, currently out,
returned, lost, stolen); their **loans** split into **present** (books still out, with
book title, copy, borrow branch, taken date, due date, return date, fine and status)
and **past history** (returned, lost or stolen); their **fines** (paid, still due, and
total accrued, with the paid-fines and open-fines lists); and their **seat bookings**
split into **present** (active bookings from today onward) and **past history**
(cancelled bookings and bookings on earlier dates), each with seat, branch, date,
start time, duration and status. Members never see this — it lives on the
admin-only Admin Overview tab.

**Branch seats (Phase 6, continued):** the Admin Overview tab has a second new
sub-tab, **Branch Seats**. Pick a **branch** (the five lending branches — Irving,
Ranchview, MacArthur, Louise Valley, Central Park — default Irving) and a **date**
(default today) to see how many **reading seats (of 50)** and **computer seats (of 20)**
are free there that day, plus the seat map for the slot-by-slot picture at a chosen
start time. **Availability rule:** a seat counts as free for the chosen date if it
has **no ACTIVE booking on that date** — the whole day, not one time slot. So a seat
booked at 10:00 still counts as busy for the day even though it is free again at
noon; the seat map below the counts shows which seats are free or busy at the exact
start time you pick. The admin login has no branch of its own, so the branch is
always picked here. Served by `GET /api/branches/{id}/seat-availability?date=YYYY-MM-DD`
(the date is optional and defaults to today); the member-details page uses the
existing `GET /api/members/{id}/loans` and `GET /api/members/{id}/wallet` plus the
new `GET /api/members/{id}/seat-bookings` and `GET /api/copies` (all copies, so a
loan's copy resolves to its book title).

## Phase 3 — test transactions, end-of-day batch, daily 4 AM run

**Test transactions (Nov 9–Dec 9, 2026 — 31 days).** A test user (an
automated actor, not a member account) runs the app every day to build
transaction history, generated by `tools/generate-test-transactions.mjs`:

- Every day, **5 users log in at every branch** (5 branches × 5 users = 25
  sessions/day), drawn from the 20 members — all 20 are used every day, and
  5 of them log in twice a day (at two different branches). Each session
  collects 2–3 books at the branch it logged in to and books a 2-hour
  reading seat there.
- Every borrowed book is returned. Exactly **50% of returns are on time**
  ($0 fine) and **50% are late** ($1 per day past the due date) — 631 on
  time, 631 late out of 1,262 returned loans. Returns are about half at the
  borrow branch, half at a different branch (the copy moves to the return
  branch).
- 4 copies are marked LOST across 4 branches (2 while out on loan, 2 while
  on the shelf), so the data shows the LOST flow.
- 31 end-of-day reports (one per day) are generated in exactly the shape
  the 8:00 PM batch produces.

The checked-in data already holds all 31 days (1,266 test loans, 775 test seat
bookings), so it is there when you pull — no generation needed on Windows.
Live activity sits on top of it now: member 21 (Sanjay Kumar, added through
the app on Dec 9, 2026) has 5 books out and 2 seat bookings. The verify
scripts (`tools/verify-*.mjs`) check the test data on members 1–20 only and
check live loans/bookings separately, so real use no longer breaks them.

**Volume note — why fewer borrows than 25 sessions × 2–3 books:** a 50/50
on-time/late split with 7-day loans means every late loan stays out 8–10
days, and the library only has 250 copies. The generator attempts 2–3 books
per session and the pool throttles placements — a borrow is skipped when no
copy of the book is free at that branch at that moment (the library
physically cannot lend a book it does not have). In this run 1,927 borrows
were scheduled and 663 skipped; the sessions still happened and the seat
bookings still happened (25/day). The split stays exact over the loans that
were actually placed.

**End-of-day batch (8:00 PM).** Every day at 8:00 PM, when the library
closes, the backend batch (`EndOfDayBatch`, Spring `@Scheduled` cron
`0 0 20 * * *`) builds the daily report and saves it to
`backend/data/daily-reports.json` (one record per date). The report has:
today's returns (which member returned which book to which branch), copies
lost today, total collections at each branch (end-of-day snapshot), member
usage for the day (books borrowed/returned, reading-seat hours, computer
hours, fines accrued), and totals. Report-only — it never changes a loan,
a copy or a booking. The admin **End of Day** tab shows any saved date, and
**Run end-of-day report** generates today's report now from the current
data (same report the batch produces).

**Daily 4:00 AM run (from Dec 10, 2026).** Every morning at 4:00 AM a
scheduled task on Muse's side runs the same day's activity — 5 users per
branch borrowing, returning and booking seats — by calling the generator in
single-day mode:

```powershell
node tools/generate-test-transactions.mjs --date=YYYY-MM-DD
```

The single-day mode returns the loans the simulation planned to return
that day (kept in `backend/data/simulation-state.json`), simulates the
day's 25 sessions, and writes that day's end-of-day report. It refuses to
generate a day twice. **The backend runs NO 4:00 AM job** — having both
would double-generate each day. (The 8:00 PM batch above is the only
scheduled job in the backend.)

**Regenerating the test data.** To redo the whole 31 days from scratch:

```powershell
node tools/generate-test-transactions.mjs --reset
```

Without `--reset` the generator refuses to run when generated data is
already present, so a rerun never duplicates. The generator is seeded, so
reruns produce identical data. It does not touch members, branches, seats,
books, authors or publishers — only `loans.json`, `seat-bookings.json`,
`book-copies.json`, `daily-reports.json` and `simulation-state.json`.

## Sample data (carried over from Library_System)

Converted from `Lib_dbo/10_sample_data.sql` — the exact same rows the Oracle
version seeds, made deterministic (Oracle picked random authors/publishers
per book and used SYSDATE for join dates; here authors/publishers rotate in
order and every join date is 2026-12-08, so the checked-in data is identical
on every machine):

| File | Rows | Contents |
| --- | --- | --- |
| `backend/data/authors.json` | 10 | Author 1–10, Country 1–10 |
| `backend/data/publishers.json` | 5 | Publisher 1–5, City 1–5 |
| `backend/data/branches.json` | 6 | Irving, Ranchview, MacArthur, Louise Valley, Central Park (capacity 70 seats each) + Central Library hub (branch 6, admin-only, no lending, capacity 0) |
| `backend/data/members.json` | 21 | Member 1–20 (test), STUDENT on even numbers, PROFESSIONAL on odd, + member 21 Sanjay Kumar, added through the app Dec 9, 2026 |
| `backend/data/books.json` | 50 | Book Title 1–50, categories TECH / SCIENCE / FICTION / MATH / HISTORY, ISBN-1…ISBN-50, 5 copies each |
| `backend/data/book-copies.json` | 250 | 5 copies per book, spread round-robin — one copy of each book at each of the 5 branches to start; cross-branch returns have since redistributed them (Irving 56, Ranchview 46, MacArthur 65, Louise Valley 45, Central Park 38). Final status: 241 AVAILABLE, 4 LOST, 5 ISSUED (live loans by member 21) |
| `backend/data/loans.json` | 1,271 | Test transactions, Nov 9–Dec 9, 2026: 1,262 RETURNED (631 on time, 631 late, 649 cross-branch) and 4 closed LOST; total fines $939 ($938 collected in the wallet, $1 accrued on a lost loan) + 5 live ISSUED loans (member 21, borrowed Dec 9, due Dec 16) |
| `backend/data/seats.json` | 350 | 50 reading + 20 computer seats per branch × 5 branches |
| `backend/data/seat-bookings.json` | 777 | 775 test bookings, 25 per day, Nov 9–Dec 9, 2026 — one 2-hour reading seat per test session — + 2 live bookings by member 21 on Dec 9 (reading 2h + computer 1h) |
| `backend/data/daily-reports.json` | 31 | One end-of-day report per day, Nov 9–Dec 9, 2026 |
| `backend/data/wallets.json` | 631 | Fines ledger (Phase 4): one entry per RETURNED loan with a fine — $938 total (Irving $214, Ranchview $175, MacArthur $211, Louise Valley $159, Central Park $179) |
| `backend/data/simulation-state.json` | 0 | Planned returns for the daily 4 AM single-day runs; empty after the backfill, filled by each `--date` run |

## Project layout

```text
library-system-texas/
├── README.md
├── .gitignore
├── docs/
│   └── data-model.md               # JSON ↔ Oracle mapping + migration steps
├── backend/                        # Spring Boot 3.5.7, Java 17, embedded Tomcat
│   ├── pom.xml
│   ├── run-local.ps1               # start the backend (no password needed)
│   ├── run-local.bat
│   ├── data/                       # <-- the "database": plain JSON files
│   │   ├── authors.json  publishers.json  branches.json  members.json
│   │   ├── books.json  book-copies.json  loans.json
│   │   ├── seats.json  seat-bookings.json  daily-reports.json
│   │   ├── wallets.json            # Phase 4 fines ledger
│   │   └── simulation-state.json   # planned returns for the 4 AM run
│   └── src/main/java/com/librarytexas/
│       ├── LibraryTexasApplication.java  # @EnableScheduling (8 PM batch only)
│       ├── config/WebConfig.java           # CORS for localhost:5173
│       ├── model/                          # Author, Publisher, Branch, Member, Book, BookCopy, Loan,
│       │                                   # Seat, SeatBooking, MemberSummary, DailyReport,
│       │                                   # WalletEntry, FinanceSummary, SuperAdminSummary,
│       │                                   # BookAvailability, MemberWallet, MonthlyFinance,
│       │                                   # BranchComparison, DailyTotal
│       ├── store/JsonFileStore.java        # the ONLY class that touches the JSON files
│       ├── repository/
│       │   ├── LibraryRepository.java      # interface — THE seam for the Oracle migration
│       │   └── JsonLibraryRepository.java  # JSON implementation of that interface
│       ├── service/
│       │   ├── LibraryService.java         # rules: search, add, issue (7 days, $1/day fine),
│       │   │                               # cross-branch return, seat booking (2h reading / 1h
│       │   │                               # computer, 3h/week computer cap, no double-booking),
│       │   │                               # markCopyLost / markCopyStolen (close an open loan,
│       │   │                               # fine stops), wallet entry on a fined return,
│       │   │                               # finance + super-admin summaries, edit book,
│       │   │                               # renew loan once (+7 days, blocked when another
│       │   │                               # member is waiting), member wallet, monthly
│       │   │                               # finance, branch comparison, book availability
│       │   ├── DailyReportService.java     # builds a daily report from the JSON data
│       │   └── EndOfDayBatch.java          # @Scheduled 0 0 20 * * * (8 PM), report-only
│       └── controller/                     # REST APIs under /api/...
│           # CopyController.java (POST /api/copies/{id}/lost), AdminController.java
│           # (daily-report endpoints), plus the v2 controllers
└── frontend/                       # React 19 + Vite 7
    ├── package.json  vite.config.js  index.html
    └── src/
        ├── main.jsx  App.jsx  api.js  styles.css
        └── pages/  LoginPage.jsx  MemberPage.jsx  AdminOverviewPage.jsx
                    BooksPage.jsx  AuthorsPage.jsx  PublishersPage.jsx
                    MembersPage.jsx  LoansPage.jsx  EndOfDayPage.jsx
                    SeatMap.jsx
├── tools/
│   ├── setup-v2-data.mjs           # one-off: 5 branches, spread copies, generate seats
│   ├── verify-v2.mjs               # checks data + replays the Phase 2 rules (run: node tools/verify-v2.mjs)
│   ├── generate-test-transactions.mjs # Phase 3: 31-day backfill + single-day mode for the 4 AM run
│   │                               # (also rebuilds wallets.json after every write)
│   ├── build-wallet.mjs            # Phase 4: rebuild wallets.json from loans.json
│   ├── verify-phase2.mjs           # checks the Phase 3 data, reports, lost copies, no 4 AM cron
│   ├── verify-phase3.mjs           # checks wallets, finance, super admin, central branch, look
│   ├── verify-phase5.mjs           # checks Phase 5: search, seat map, renewal, wallet,
│   │                               # monthly finance, comparison, chart, print
│   ├── verify-phase6.mjs           # checks Phase 6: 10-per-page, seat map below books,
│   │                               # admin login, no past-time bookings
│   ├── render-eod-report.mjs       # renders the end-of-day HTML report from daily-reports.json
│   └── build-standalone-preview.mjs # rebuilds the compact one-screen preview HTML
```

## Run it (Windows)

You need: Java 17+ and Maven 3.9+ for the backend, Node 20+ for the frontend.
No Oracle, no database. Members log in with no password; the admin login is
`admin` / `admin123` (change it in `backend/src/main/resources/application.properties`).

**1. Backend** — open PowerShell in the `backend` folder:

```powershell
.\run-local.ps1
```

(or double-click `run-local.bat`). It runs `mvn spring-boot:run` and the API
listens on http://localhost:8080. Check it: http://localhost:8080/api/health
should say `{"status":"UP","storage":"json-files",...}`.

**2. Frontend** — open a second PowerShell in the `frontend` folder:

```powershell
npm install
npm run dev
```

Open http://localhost:5173. The page shows “Backend connected” at the top
when the backend is running.

**3. Try it:** log in as Member 1 at Irving, borrow Book #2 from the My
Library tab, then look at your loans and return it at Ranchview. Book a
reading seat for 2 hours. Open `backend/data/loans.json` and
`backend/data/book-copies.json` in Notepad — you will see the files changed
(the copy moved to Ranchview).

## API (all under http://localhost:8080)

| Method | URL | What it does |
| --- | --- | --- |
| GET | `/api/health` | Backend up? |
| GET | `/api/branches` | All branches (5 lending + Central Library hub) |
| GET | `/api/books?search=fiction&category=TECH&authorId=1` | List / search books (free text + exact category + author) |
| GET | `/api/books/{id}` | One book |
| POST | `/api/books` | Add a book (also creates its copies) |
| PUT | `/api/books/{id}` | Edit a book (title, category, author, publisher, copies) |
| GET | `/api/books/availability?branchId=1` | Free-copy counts per book (all branches, or one branch) |
| GET | `/api/books/{id}/copies` | Copies of a book (with branch + status) |
| GET / POST | `/api/authors`, `/api/publishers` | List / add |
| GET / POST | `/api/members` | List / add |
| GET | `/api/members/{id}/loans` | One member's loans (with fine) |
| GET | `/api/members/{id}/wallet` | One member's wallet: fines paid + fines due |
| GET | `/api/members/{id}/seat-bookings` | One member's seat bookings, oldest first (admin member details) |
| GET | `/api/branches/{id}/seat-availability?date=2026-12-09` | Seats free at one branch on one date (whole-day rule: no ACTIVE booking that date) |
| GET | `/api/copies` | All physical copies (loan copy → book title) |
| GET | `/api/loans` | List loans (with fine) |
| POST | `/api/loans/issue` `{"memberId":1,"bookId":2,"branchId":1}` | Issue a book at a branch (7-day loan) |
| POST | `/api/loans/{id}/return` `{"returnBranchId":2}` | Return a loan at any branch (copy moves there) |
| POST | `/api/loans/{id}/renew` | Renew a loan once, +7 days (blocked if already renewed or another member is waiting) |
| POST | `/api/admin/login` `{"username":"admin","password":"admin123"}` | Admin login — 200 { username, role } or 401 on a wrong username or password |
| GET | `/api/admin/member-summary` | Every member: books taken, due dates, fines |
| GET | `/api/admin/daily-reports` | Dates with a saved end-of-day report |
| GET | `/api/admin/daily-reports/totals` | One day's totals per saved report (borrowed-vs-returned chart) |
| GET | `/api/admin/daily-report?date=2026-12-09` | The saved end-of-day report for one date |
| POST | `/api/admin/daily-report/run` `{"date":"2026-12-09"}` | Generate (and save) the end-of-day report now |
| GET | `/api/admin/finance` | Finance summary: daily collections, branch totals, per-book totals, grand total |
| GET | `/api/admin/finance/monthly` | Monthly collections by branch (Nov 2026, Dec 2026, …) |
| GET | `/api/admin/super-admin` | Super Admin summary: per-branch wallet balance, lost, stolen |
| GET | `/api/admin/super-admin/comparison` | Branch comparison: top 5 books + top 5 members per branch |
| POST | `/api/copies/{id}/lost` | Mark a copy LOST (closes an open loan as LOST) |
| POST | `/api/copies/{id}/stolen` | Mark a copy STOLEN (closes an open loan as STOLEN) |
| GET | `/api/seats?branchId=1&type=READING` | Seats (filter by branch / type) |
| GET | `/api/seat-bookings?memberId=1` | Seat bookings (filter by member / branch) |
| POST | `/api/seat-bookings` `{"memberId":1,"seatId":5,"date":"2026-12-09","startTime":"10:00"}` | Book a seat (reading 2h, computer 1h, 3h/week computer cap) |
| POST | `/api/seat-bookings/{id}/cancel` | Cancel a seat booking |

Fines: a loan's `fine` is $1 × days past the due date (0 if on time; for a
returned loan it counts to the return date; for a lost or stolen book the
clock stops at the lost/stolen date). The old repo's $5/day rule is
NOT used. A fine is collected at the branch the book is returned to and
recorded in `wallets.json` (see the Phase 4 section above). Verify the data
and the code with:

```powershell
node tools/verify-v2.mjs
node tools/verify-phase2.mjs
node tools/verify-phase3.mjs
node tools/verify-phase5.mjs
node tools/verify-phase6.mjs
```

(The Java backend cannot be compiled on a machine without Java/Maven —
the verifiers check the Java at source level. The first
`mvn spring-boot:run` on Windows is the real backend test.)

## Check it into GitHub

```powershell
git init
git add .
git commit -m "Library System Texas Phase 1 — file-based storage (JSON)"
git branch -M main
git remote add origin https://github.com/sanjaykumardbdev/Library_System_Texas.git
git push -u origin main
```

(Create the empty `Library_System_Texas` repo on github.com first. The
`data/*.json` files are checked in on purpose — they ARE the database. The
`.gitignore` keeps out `node_modules/`, `target/` and `dist/`.)

## Later: move the data to Oracle

See [docs/data-model.md](docs/data-model.md). Short version: write one new
class that implements `LibraryRepository` with JDBC against the Oracle tables
(`AUTHORS`, `PUBLISHERS`, `BOOKS`, `BOOK_COPIES`, `MEMBERS`,
`LOAN_TRANSACTIONS` — scripts already in the `Library_System` repo under
`Lib_dbo/`), load the JSON files into those tables once, and swap the bean.
The service, controllers and frontend do not change.
