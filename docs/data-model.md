# Data model — JSON files ↔ Oracle tables

Every JSON file maps 1-to-1 to one Oracle table from the `Library_System`
repo (`Lib_dbo/02_master_tables.sql` and `03_partition_tables.sql`). Field
names are the same columns in camelCase, so the migration is a mechanical
copy — no redesign.

| JSON file (`backend/data/`) | Oracle table | Key columns |
| --- | --- | --- |
| `authors.json` | `AUTHORS` | author_id, author_name, country |
| `publishers.json` | `PUBLISHERS` | publisher_id, name, location |
| `branches.json` | `LIBRARY_BRANCHES` | branch_id, branch_name, location, capacity, central, lending |
| `members.json` | `MEMBERS` | member_id, full_name, member_type, email, phone, join_date, status |
| `books.json` | `BOOKS` | book_id, title, category, author_id, publisher_id, isbn, publish_year, total_copies |
| `book-copies.json` | `BOOK_COPIES` | copy_id, book_id, branch_id, status (AVAILABLE / ISSUED / LOST / STOLEN), lost_date, stolen_date |
| `loans.json` | `LOAN_TRANSACTIONS` | loan_id, member_id, copy_id, loan_date, due_date, return_date, status (ISSUED / RETURNED / LOST / STOLEN), borrow_branch_id, return_branch_id, renewed (Phase 5: true once the loan has been renewed) |
| `seats.json` | `SEATING_MASTER` | seat_id, branch_id, type (READING / COMPUTER), label |
| `seat-bookings.json` | `SEAT_BOOKINGS` | booking_id, member_id, seat_id, branch_id, date, start_time, duration_hours, status (ACTIVE / CANCELLED) |
| `wallets.json` | `FINE_DEPOSITS` | wallet_entry_id, loan_id, copy_id, book_id, member_id, branch_id (return branch), fine_amount, date |
| `daily-reports.json` | `DAILY_REPORTS` (new table when migrating) | one row per date: date, generated_at, returns (JSON array), lost (JSON array), branch_collections (JSON array), member_usage (JSON array), totals (JSON object) — see below |
| `simulation-state.json` | — (JSON only, no Oracle table) | planned returns for the next daily run: loan_id, planned_return_date, planned_return_branch_id, late; consumed by the single-day generator mode |

Not carried over (Oracle-only extras, add them later if wanted):
`APP_USERS` (login/JWT lives in the old repo; this app logs in by picking
a member + branch, no password yet). The Phase 4 wallet maps to the old
repo's `FINE_DEPOSITS` idea (see `wallets.json` above); `daily-reports.json`
is a saved snapshot of a computed report, not a table — regenerate it from
the loans/copies/bookings, do not treat it as source data.

## Phase 4 notes

- **Central Library** (branch 6) is a row in `branches.json` with
  `central: true`, `lending: false`, capacity 0. It is the admin-only hub:
  no copies, no seats, no sessions, no wallet. Lending branches are the
  five rows where `lending` is not false. The generator, the verifiers,
  the end-of-day report and the frontend all filter on that flag, so a
  future branch added the same way stays out of lending automatically.
- **LOST vs STOLEN:** a copy's status is one of AVAILABLE / ISSUED / LOST /
  STOLEN. LOST means misplaced, STOLEN means taken — both can never be
  borrowed again and both stop the fine clock at the lost/stolen date, but
  they are counted separately (Super Admin). A loan closed for a lost or
  stolen copy has status LOST / STOLEN, `return_date` = the lost/stolen
  date and `return_branch_id` = the borrow branch.
- **Wallet:** one entry per RETURNED loan with a fine above $0, recorded
  at the return branch on the return date. A lost/stolen loan's fine is
  accrued on the loan, not collected, so it is not in the wallet.

## Phase 5 notes

- **Renewal:** a loan can be renewed once, for 7 extra days. The new due
  date is 7 days after the later of the current due date and today. The
  `renewed` flag on the loan records it (false in all checked-in data —
  no loan has been renewed yet). Renewal is blocked when another member is
  waiting: no AVAILABLE copy of the same book at any branch AND at least
  one other member currently has a copy of that book out. In Oracle this
  is the same check against `BOOK_COPIES` + `LOAN_TRANSACTIONS`.
- **Edit book:** changing a book's `total_copies` adjusts the physical
  copies — up adds AVAILABLE copies at branch 1 (Irving), down removes
  AVAILABLE copies only (never ISSUED / LOST / STOLEN). The repository
  interface gains `deleteBookCopy(copyId)` for the removal; the Oracle
  implementation deletes the row from `BOOK_COPIES`.
- **Derived, not stored:** book availability (Free column), the member
  wallet, monthly finance, branch comparison and daily totals are all
  computed from `book-copies.json`, `loans.json` and `wallets.json` —
  Phase 5 adds no new JSON file and no new Oracle table.

## Phase 6 notes

- **Admin login:** the admin username + password live in
  `backend/src/main/resources/application.properties`
  (`app.admin-username` / `app.admin-password`, default `admin` /
  `admin123`) — NOT in any JSON data file, so the test-data generator
  never rewrites them, and NOT in the Oracle migration: when the data
  moves to Oracle, the admin login stays a config value (or moves to a
  proper users table then — a new piece of work, not part of this
  migration). The backend checks the password on `POST /api/admin/login`
  and returns 401 on a wrong one; the frontend only shows the Admin
  Overview tab after a successful login. There is no session stored
  anywhere — the login lives in the browser's memory until logout.
- **Pagination:** 10 books per page on My Library is a display rule in
  the frontend only — the backend still returns the full filtered list,
  so no data shape changes.
- **No past-time bookings:** `bookSeat` rejects a booking whose date +
  start time is at or before the server's current moment (400). In
  Oracle this is the same check against `SEAT_BOOKINGS` + the server
  clock — no new column needed.

## Phase 6 (continued) notes — admin member details + branch seat availability

- **No new JSON file, no new table:** both views are derived from the
  files that already exist. Member details reads `members.json`,
  `loans.json`, `wallets.json`, `seat-bookings.json`, `books.json` and
  `book-copies.json`; branch availability reads `seats.json` +
  `seat-bookings.json`. The present/past split (loans still ISSUED vs
  returned/lost/stolen; bookings ACTIVE from today onward vs cancelled
  or earlier dates) is a display rule in the frontend.
- **New endpoints:** `GET /api/members/{id}/seat-bookings`,
  `GET /api/branches/{id}/seat-availability?date=YYYY-MM-DD` (date
  optional, defaults to today) and `GET /api/copies`. In Oracle these
  are the same queries against `SEAT_BOOKINGS`, `SEATS` and
  `BOOK_COPIES` — no new table needed. `SeatAvailability` is a
  response object only, never stored.
- **Availability rule (whole day):** a seat is free for a date if it
  has no ACTIVE booking on that date. It is deliberately different
  from the seat map's slot rule (free at a chosen start time, with
  overlap) — the counts answer "how many seats are free at all today",
  the map answers "which seats are free at 10:00".

## Where the seam is

```text
React frontend  →  REST controllers  →  LibraryService (rules)
                                        →  LibraryRepository  (interface)
                                             ├─ JsonLibraryRepository  ← today (JSON files)
                                             └─ OracleLibraryRepository ← later (JDBC / JPA)
```

Rules that must stay true in both implementations:

- `save()` inserts when the id is 0 (next id = max + 1) and updates otherwise.
- Issuing a book takes the first `AVAILABLE` copy of that book AT the branch
  the member is at, marks it `ISSUED`, and creates a loan due 7 days later
  (Phase 2; was 14 days in Phase 1). The loan records the borrow branch. Two issues
  must never take the same copy (the JSON version synchronizes the method;
  Oracle should do it in one transaction, e.g. `SELECT ... FOR UPDATE`).
- The fine is $1 per day past the due date, per book (Phase 2 — the old repo's
  $5/day rule is not used). For a loan still out it counts to today; for a
  returned loan, to the return date; for a lost or stolen loan, to the
  lost/stolen date (return_date = lost/stolen date when a loan is closed
  as LOST / STOLEN).
- Marking a copy LOST or STOLEN: the copy's status becomes `LOST` with
  `lost_date` = today, or `STOLEN` with `stolen_date` = today; if it was
  ISSUED, its open loan closes as `LOST` / `STOLEN` with return_date = the
  lost/stolen date and return_branch = the borrow branch. A LOST or STOLEN
  copy is never issued (issue only takes AVAILABLE copies) and never
  counted as available.
- Returning a loan sets `return_date` = today, status `RETURNED`, records
  the return branch, and the copy back to `AVAILABLE` AT that branch — the
  copy's branch moves to where it was returned. When the return has a fine
  above $0, a wallet entry is recorded in `wallets.json` for the return
  branch (Phase 4); on-time returns record nothing.
- Adding a book also creates its physical copies (5 per book in the sample
  data), all `AVAILABLE` on branch 1 — mirroring the copy-top-up block in
  `Lib_dbo/10_sample_data.sql`. The sample copies are spread one per branch.
- Seat booking: a reading seat books for 2 hours, a computer seat for 1
  hour. Computer use is capped at 3 hours total per member per week
  (Monday–Sunday). A seat cannot be double-booked for overlapping times on
  the same date; cancelling a booking frees the seat.
- Login is member + branch, no password yet: the branch picked at login
  becomes the member's current branch.

## Daily reports (Phase 3)

One record per date in `daily-reports.json`. The shape is shared by the
Java batch (`DailyReportService` / `EndOfDayBatch`, 8:00 PM), the generator
(`tools/generate-test-transactions.mjs`, which writes the same shape for the
backfill and for each single-day run) and the preview shim
(`buildDailyReport` in `tools/build-standalone-preview.mjs`).

- `date`, `generatedAt` (ISO, e.g. `2026-11-25T20:00:00`).
- `returns[]` — one per loan returned that day: loanId, memberId, memberName,
  bookTitle, copyId, borrowBranchId, borrowBranchName, returnBranchId,
  returnBranchName, loanDate, dueDate, returnDate, fine.
- `lost[]` — one per copy marked lost that day: copyId, bookTitle, branchId,
  branchName, memberId (null when the copy was on the shelf), memberName
  (null), loanId (null), lostDate, fine.
- `branchCollections[]` — end-of-day snapshot per branch: branchId,
  branchName, totalCopies, availableCopies, issuedCopies, lostCopies.
- `memberUsage[]` — one row per member (all 20, every day): memberId,
  memberName, memberType, booksBorrowed, booksReturned, readingSeatHours,
  computerHours, finesAccrued (fines on loans returned that day plus fines
  on loans closed LOST that day).
- `totals` — booksBorrowed, booksReturned, finesAccrued, readingSeatHours,
  computerHours, copiesLost.

## Test-data generator rules (Phase 3)

- Window: Nov 9–Dec 9, 2026 (31 days), seeded so reruns are identical.
- Sessions: 25 per day (5 users at each of the 5 lending branches), drawn
  from all 20 members; 5 members log in twice a day at different branches.
- Borrows: 2–3 books per session, at the session's branch; a member never
  borrows the same book twice in one day. Placements are throttled by the
  250-copy pool (a borrow is skipped when no copy of the book is free at
  that branch) — sessions and seat bookings still happen.
- Returns: every borrowed book is returned; exactly 50% on time, 50% late
  ($1/day); return branch ~50% same / ~50% cross-branch; returns in the
  final days are clamped to the window end so the dataset is complete.
- Seat bookings: one 2-hour READING seat per session per day (25/day), no
  overlapping bookings for the same seat on the same date.
- LOST: 4 fixed events (Nov 13 Irving, Nov 20 Ranchview, Nov 27 MacArthur,
  Dec 4 Louise Valley) — 2 while out on loan, 2 on the shelf.
- Single-day mode (`--date=YYYY-MM-DD`): returns the planned loans for that
  day, simulates the day's 25 sessions, writes the day's report, refuses to
  generate a day twice. There is NO backend 4 AM job; the daily run calls
  this mode from Muse's side.

## Migration steps (when ready)

1. Create the Oracle schema with the `Library_System` repo scripts:
   `Lib_dbo/02_master_tables.sql` + `03_partition_tables.sql` (and
   `05_sequences.sql` for the `seq_*` id generators).
2. Load the JSON files into the tables once (a small script, or SQL*Loader /
   a one-off Java loader — the JSON field names match the columns).
3. Add an `OracleLibraryRepository implements LibraryRepository` using
   Spring `JdbcTemplate` (add `spring-boot-starter-jdbc` + the Oracle JDBC
   driver to `pom.xml`) and set `app.data-dir` aside — no JSON reads anymore.
4. Point the backend at Oracle with `DB_URL` / `DB_USERNAME` / `DB_PASSWORD`
   (like FundWise's `run-local.ps1`) and restart. Controllers, service and
   frontend stay exactly as they are.
