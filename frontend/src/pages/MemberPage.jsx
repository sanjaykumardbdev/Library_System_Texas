import { useEffect, useState } from 'react'
import { api } from '../api.js'
import SeatMap from './SeatMap.jsx'

const START_TIMES = ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00']

function todayStr() {
  return new Date().toISOString().slice(0, 10)
}

// Phase 6: "now" on the member's own clock (local date + time). The seat
// date picker defaults to the UTC date (todayStr), but a start time is
// "in the past" when it is at or before the local time right now.
function localTodayStr() {
  const n = new Date()
  const p = (x) => String(x).padStart(2, '0')
  return `${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())}`
}

function nowMinutes() {
  const n = new Date()
  return n.getHours() * 60 + n.getMinutes()
}

function nowLabel() {
  const n = new Date()
  const p = (x) => String(x).padStart(2, '0')
  return `${p(n.getHours())}:${p(n.getMinutes())}`
}

// Books per page on My Library (Phase 6).
const PAGE_SIZE = 10

function mondayOf(dateStr) {
  const d = new Date(dateStr + 'T12:00:00')
  const day = d.getDay() === 0 ? 7 : d.getDay() // Mon=1..Sun=7
  d.setDate(d.getDate() - (day - 1))
  return d.toISOString().slice(0, 10)
}

// Member page (Phase 2): browse + borrow at the current branch, my loans with
// due dates/fines/return (any branch), seat booking + my seat bookings.
export default function MemberPage({ member, branch, branches, onSwitchBranch }) {
  const [books, setBooks] = useState([])
  const [authors, setAuthors] = useState([])
  const [allSeats, setAllSeats] = useState([])
  const [branchBookings, setBranchBookings] = useState([])
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [authorId, setAuthorId] = useState('')
  // Phase 6: My Library shows PAGE_SIZE books per page.
  const [page, setPage] = useState(1)
  const [availability, setAvailability] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [copies, setCopies] = useState(null)
  const [copiesFor, setCopiesFor] = useState('')
  const [myLoans, setMyLoans] = useState([])
  const [myBookings, setMyBookings] = useState([])
  const [wallet, setWallet] = useState(null)
  const [walletError, setWalletError] = useState('')
  const [returnBranch, setReturnBranch] = useState({})
  const [seatForm, setSeatForm] = useState({
    branchId: branch.branchId,
    date: todayStr(),
    type: 'READING',
    startTime: '10:00',
    seatId: '',
  })

  const authorName = (id) => authors.find((a) => a.authorId === id)?.authorName || `#${id}`
  const branchName = (id) => branches.find((b) => b.branchId === id)?.branchName || `Branch #${id}`
  const seatLabel = (id) => allSeats.find((s) => s.seatId === id)?.label || `#${id}`

  async function loadBooks(q, cat, auth, branchId) {
    const [b, a, av] = await Promise.all([
      api.listBooks(q || undefined, cat || undefined, auth || undefined),
      api.listAuthors(),
      api.bookAvailability(branchId),
    ])
    setBooks(b)
    setAuthors(a)
    setAvailability(Object.fromEntries(av.map((r) => [r.bookId, r.availableCopies])))
  }

  async function loadMine() {
    const [loans, bookings, seats, w] = await Promise.all([
      api.listMemberLoans(member.memberId),
      api.listSeatBookings(member.memberId),
      api.listSeats(),
      api.getMemberWallet(member.memberId).catch((e) => {
        setWalletError(e.message)
        return null
      }),
    ])
    setMyLoans(loans)
    setMyBookings(bookings)
    setAllSeats(seats)
    setWallet(w)
  }

  async function loadBranchBookings(branchId) {
    setBranchBookings(await api.listSeatBookings(null, branchId))
  }

  useEffect(() => {
    setLoading(true)
    setError('')
    setPage(1) // Phase 6: back to page 1 when the member or branch changes.
    Promise.all([loadBooks('', '', '', branch.branchId), loadMine(), loadBranchBookings(branch.branchId)])
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [member.memberId, branch.branchId])

  useEffect(() => {
    setSeatForm((f) => ({ ...f, branchId: branch.branchId }))
  }, [branch.branchId])

  // Phase 6: if the chosen date is today and the chosen start time has
  // since passed, move the form to the next start time that is still ahead.
  useEffect(() => {
    setSeatForm((f) => {
      if (f.date === localTodayStr() && toMinutes(f.startTime) <= nowMinutes()) {
        const next = START_TIMES.find((t) => toMinutes(t) > nowMinutes())
        return next ? { ...f, startTime: next, seatId: '' } : f
      }
      return f
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seatForm.date])

  async function onSearch(e) {
    e.preventDefault()
    setError('')
    try {
      await loadBooks(search, category, authorId, branch.branchId)
      setPage(1) // Phase 6: a new search starts on page 1.
    } catch (err) {
      setError(err.message)
    }
  }

  async function onBorrow(book) {
    setError('')
    setNotice('')
    try {
      const loan = await api.issueBook(member.memberId, book.bookId, branch.branchId)
      setNotice(
        `Borrowed “${book.title}” (copy #${loan.copyId}) from ${branchName(branch.branchId)}. Due back ${loan.dueDate} — 7 days. Loan #${loan.loanId}.`,
      )
      loadMine()
    } catch (err) {
      setError(err.message)
    }
  }

  async function showCopies(book) {
    setCopiesFor(book.title)
    try {
      setCopies(await api.listCopiesForBook(book.bookId))
    } catch (err) {
      setError(err.message)
    }
  }

  async function onReturn(loan) {
    setError('')
    setNotice('')
    try {
      const toBranch = Number(returnBranch[loan.loanId] || branch.branchId)
      const returned = await api.returnBook(loan.loanId, toBranch)
      setNotice(
        `Loan #${returned.loanId} returned at ${branchName(toBranch)} on ${returned.returnDate}. ` +
          (Number(returned.fine) > 0 ? `Fine paid: $${returned.fine}. ` : '') +
          `Copy #${returned.copyId} is now available at ${branchName(toBranch)}.`,
      )
      loadMine()
    } catch (err) {
      setError(err.message)
    }
  }

  async function onRenew(loan) {
    setError('')
    setNotice('')
    try {
      const renewed = await api.renewLoan(loan.loanId)
      setNotice(
        `Loan #${renewed.loanId} renewed once — new due date ${renewed.dueDate} (7 extra days). ` +
          `It cannot be renewed again.`,
      )
      loadMine()
    } catch (err) {
      setError(err.message)
    }
  }

  // -- seat booking ------------------------------------------------------

  function toMinutes(hhmm) {
    const [h, m] = hhmm.split(':').map(Number)
    return h * 60 + m
  }

  function freeSeats() {
    const duration = seatForm.type === 'COMPUTER' ? 1 : 2
    const start = toMinutes(seatForm.startTime)
    const end = start + duration * 60
    return allSeats
      .filter((s) => s.branchId === Number(seatForm.branchId) && s.type === seatForm.type)
      .filter((s) =>
        branchBookings
          .filter((b) => b.status === 'ACTIVE' && b.seatId === s.seatId && b.date === seatForm.date)
          .every((b) => {
            const os = toMinutes(b.startTime)
            const oe = os + b.durationHours * 60
            return start >= oe || os >= end
          }),
      )
  }

  function computerHoursThisWeek() {
    const monday = mondayOf(seatForm.date)
    const sunday = new Date(monday + 'T12:00:00')
    sunday.setDate(sunday.getDate() + 6)
    const sundayStr = sunday.toISOString().slice(0, 10)
    return myBookings
      .filter((b) => b.status === 'ACTIVE' && b.date >= monday && b.date <= sunday)
      .filter((b) => allSeats.find((s) => s.seatId === b.seatId)?.type === 'COMPUTER')
      .reduce((sum, b) => sum + b.durationHours, 0)
  }

  // Phase 6: a slot is in the past when its date is before today, or it is
  // today and its start time is at or before the current time.
  function isPastStart(date, startTime) {
    const today = localTodayStr()
    if (date < today) return true
    if (date !== today) return false
    return toMinutes(startTime) <= nowMinutes()
  }

  async function onBookSeat(e) {
    e.preventDefault()
    setError('')
    setNotice('')
    // Phase 6: never book a slot that has already started. The backend
    // checks this too — this message is the friendly first stop.
    if (isPastStart(seatForm.date, seatForm.startTime)) {
      setError(
        seatForm.date === localTodayStr()
          ? `That start time has already passed today (it is now ${nowLabel()}) — pick a later start time.`
          : `Cannot book a seat in the past: ${seatForm.date}.`,
      )
      return
    }
    try {
      const booking = await api.bookSeat(
        member.memberId,
        Number(seatForm.seatId),
        seatForm.date,
        seatForm.startTime,
      )
      setNotice(
        `Seat ${seatLabel(booking.seatId)} at ${branchName(booking.branchId)} booked for ` +
          `${booking.date} ${booking.startTime} (${booking.durationHours} hour${booking.durationHours > 1 ? 's' : ''}).`,
      )
      loadMine()
      loadBranchBookings(Number(seatForm.branchId))
    } catch (err) {
      setError(err.message)
    }
  }

  async function onCancelBooking(bookingId) {
    setError('')
    setNotice('')
    try {
      await api.cancelSeatBooking(bookingId)
      setNotice(`Seat booking #${bookingId} cancelled.`)
      loadMine()
      loadBranchBookings(Number(seatForm.branchId))
    } catch (err) {
      setError(err.message)
    }
  }

  const available = freeSeats()
  const weekHours = computerHoursThisWeek()
  const issuedLoans = myLoans.filter((l) => l.status === 'ISSUED')

  // Phase 6: My Library shows PAGE_SIZE books per page. The page resets
  // to 1 on a new search or a branch change (see above) and clamps when
  // the filtered list shrinks.
  const pageCount = Math.max(1, Math.ceil(books.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount)
  const pageBooks = books.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
  const firstOnPage = books.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1
  const lastOnPage = Math.min(safePage * PAGE_SIZE, books.length)

  // Phase 6: for today's date, start times at or before now are not
  // offered in the time dropdowns (the guard in onBookSeat still applies
  // if the clock moves past the chosen time while the page is open).
  const startTimesForForm =
    seatForm.date === localTodayStr()
      ? START_TIMES.filter((t) => toMinutes(t) > nowMinutes())
      : START_TIMES

  return (
    <section>
      <h2>
        My library — {member.fullName} at {branch.branchName}
      </h2>
      <p className="hint">
        You are logged in at <strong>{branch.branchName}</strong>. Borrow books here; return them at any
        branch. Loans are 7 days, then $1 a day per late book.
      </p>
      <div className="row">
        <label style={{ flex: 1 }}>
          Switch branch
          <select value={branch.branchId} onChange={(e) => onSwitchBranch(Number(e.target.value))}>
            {branches.map((b) => (
              <option key={b.branchId} value={b.branchId}>
                {b.branchName}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && <p className="error">{error}</p>}
      {notice && <p className="notice">{notice}</p>}

      <h3>My loans ({issuedLoans.length} out)</h3>
      {myLoans.length === 0 ? (
        <p>No loans yet — borrow a book below.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Loan #</th>
              <th>Copy #</th>
              <th>Borrowed from</th>
              <th>Loan date</th>
              <th>Due date</th>
              <th>Fine</th>
              <th>Status</th>
              <th>Return at</th>
              <th></th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {myLoans.map((l) => (
              <tr key={l.loanId}>
                <td>{l.loanId}</td>
                <td>{l.copyId}</td>
                <td>{branchName(l.borrowBranchId)}</td>
                <td>{l.loanDate}</td>
                <td>{l.dueDate}</td>
                <td className={Number(l.fine) > 0 ? 'fine' : ''}>
                  {Number(l.fine) > 0 ? `$${l.fine}` : '—'}
                </td>
                <td className={l.status === 'LOST' ? 'lost' : ''}>
                  {l.status === 'LOST' ? `LOST (${l.returnDate})` : l.status}
                </td>
                <td>
                  {l.status === 'ISSUED' ? (
                    <select
                      value={returnBranch[l.loanId] || branch.branchId}
                      onChange={(e) => setReturnBranch({ ...returnBranch, [l.loanId]: e.target.value })}
                      aria-label="Return branch"
                    >
                      {branches.map((b) => (
                        <option key={b.branchId} value={b.branchId}>
                          {b.branchName}
                        </option>
                      ))}
                    </select>
                  ) : (
                    branchName(l.returnBranchId) || '—'
                  )}
                </td>
                <td>
                  {l.status === 'ISSUED' && (
                    <button type="button" onClick={() => onReturn(l)}>
                      Return
                    </button>
                  )}
                </td>
                <td>
                  {l.status === 'ISSUED' &&
                    (l.renewed ? (
                      <span className="hint">Renewed</span>
                    ) : (
                      <button type="button" onClick={() => onRenew(l)}>
                        Renew
                      </button>
                    ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h3>My wallet</h3>
      {walletError && <p className="error">{walletError}</p>}
      {wallet ? (
        <>
          <div className="stat-cards">
            <div className="stat-card gold">
              <div className="num">${wallet.finesPaid}</div>
              <div className="lbl">Fines I have paid ({wallet.finesPaidCount})</div>
            </div>
            <div className={Number(wallet.finesDue) > 0 ? 'stat-card wine' : 'stat-card'}>
              <div className="num">${wallet.finesDue}</div>
              <div className="lbl">Fines I owe right now</div>
            </div>
          </div>
          <p className="hint">
            Fines are $1 per day past the 7-day due date. What you owe is the fine accruing on
            books still out (and on lost or stolen books). Pay it by returning the book — the
            fine is collected at the branch you return it to.
          </p>
          {wallet.openFines.length > 0 && (
            <>
              <h4>Fines accruing now</h4>
              <table>
                <thead>
                  <tr>
                    <th>Loan #</th>
                    <th>Book</th>
                    <th>Due date</th>
                    <th>Status</th>
                    <th>Fine so far</th>
                  </tr>
                </thead>
                <tbody>
                  {wallet.openFines.map((f) => (
                    <tr key={f.loanId}>
                      <td>{f.loanId}</td>
                      <td>{f.bookTitle}</td>
                      <td>{f.dueDate}</td>
                      <td>{f.status}</td>
                      <td className="fine">${f.fine}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          {wallet.paidFines.length > 0 && (
            <>
              <h4>Fines I paid</h4>
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Book</th>
                    <th>Returned to</th>
                    <th>Fine paid</th>
                  </tr>
                </thead>
                <tbody>
                  {wallet.paidFines.map((f) => (
                    <tr key={f.walletEntryId}>
                      <td>{f.date}</td>
                      <td>{f.bookTitle}</td>
                      <td>{f.branchName}</td>
                      <td className="fine">${f.fineAmount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          {wallet.openFines.length === 0 && wallet.paidFines.length === 0 && (
            <p>No fines paid and nothing owed.</p>
          )}
        </>
      ) : (
        !walletError && <p>Loading wallet…</p>
      )}

      <h3>Books at {branch.branchName} ({books.length})</h3>
      <form className="row" onSubmit={onSearch}>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search title, category or ISBN…"
          aria-label="Search books"
        />
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
          <option value="">All categories</option>
          {['TECH', 'SCIENCE', 'FICTION', 'MATH', 'HISTORY'].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select value={authorId} onChange={(e) => setAuthorId(e.target.value)} aria-label="Author">
          <option value="">All authors</option>
          {authors.map((a) => (
            <option key={a.authorId} value={a.authorId}>
              {a.authorName}
            </option>
          ))}
        </select>
        <button type="submit">Search</button>
        <button
          type="button"
          onClick={() => {
            setSearch('')
            setCategory('')
            setAuthorId('')
            setPage(1) // Phase 6: clearing the search starts on page 1.
            loadBooks('', '', '', branch.branchId)
          }}
        >
          Clear
        </button>
      </form>
      {loading ? (
        <p>Loading books…</p>
      ) : (
        <>
          <table className="member-books-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Title</th>
                <th>Category</th>
                <th>Author</th>
                <th>Copies</th>
                <th>Free here</th>
                <th></th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {pageBooks.map((b) => (
              <tr key={b.bookId}>
                <td>{b.bookId}</td>
                <td>{b.title}</td>
                <td>{b.category}</td>
                <td>{authorName(b.authorId)}</td>
                <td>{b.totalCopies}</td>
                <td className={availability[b.bookId] === 0 ? 'fine' : ''}>
                  {availability[b.bookId] ?? '—'}
                </td>
                <td>
                  <button type="button" onClick={() => showCopies(b)}>
                    Copies
                  </button>
                </td>
                <td>
                  <button type="button" onClick={() => onBorrow(b)}>
                    Borrow
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
          {/* Phase 6: 10 books per page, with Prev / Next + page numbers. */}
          {books.length > 0 && (
            <div className="pagination" role="navigation" aria-label="Book pages">
              <span>
                Showing {firstOnPage}–{lastOnPage} of {books.length} books
              </span>
              <button type="button" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>
                ← Prev
              </button>
              {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  className={n === safePage ? 'page active' : 'page'}
                  aria-current={n === safePage ? 'page' : undefined}
                  onClick={() => setPage(n)}
                >
                  {n}
                </button>
              ))}
              <button
                type="button"
                disabled={safePage >= pageCount}
                onClick={() => setPage(safePage + 1)}
              >
                Next →
              </button>
            </div>
          )}
        </>
      )}

      <div className="panel">
        <h3>Seat map — {branchName(seatForm.branchId)}</h3>
        <div className="row">
          <label style={{ flex: 1 }}>
            Branch
            <select
              value={seatForm.branchId}
              onChange={(e) => {
                const bid = Number(e.target.value)
                setSeatForm({ ...seatForm, branchId: bid, seatId: '' })
                loadBranchBookings(bid)
              }}
            >
              {branches.map((b) => (
                <option key={b.branchId} value={b.branchId}>
                  {b.branchName}
                </option>
              ))}
            </select>
          </label>
          <label>
            Date
            <input
              type="date"
              value={seatForm.date}
              min={localTodayStr()}
              onChange={(e) => setSeatForm({ ...seatForm, date: e.target.value, seatId: '' })}
              required
            />
          </label>
          <label>
            Start time
            <select
              value={seatForm.startTime}
              onChange={(e) => setSeatForm({ ...seatForm, startTime: e.target.value, seatId: '' })}
            >
              {startTimesForForm.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
        </div>
        <SeatMap
          seats={allSeats}
          bookings={branchBookings}
          branchId={seatForm.branchId}
          date={seatForm.date}
          startTime={seatForm.startTime}
          onPickSeat={(s) => setSeatForm({ ...seatForm, seatId: s.seatId, type: s.type })}
        />
      </div>

      <div className="forms">
        <form className="panel" onSubmit={onBookSeat}>
          <h3>Book a seat</h3>
          <label>
            Branch
            <select
              value={seatForm.branchId}
              onChange={(e) => {
                const bid = Number(e.target.value)
                setSeatForm({ ...seatForm, branchId: bid, seatId: '' })
                loadBranchBookings(bid)
              }}
            >
              {branches.map((b) => (
                <option key={b.branchId} value={b.branchId}>
                  {b.branchName}
                </option>
              ))}
            </select>
          </label>
          <label>
            Date
            <input
              type="date"
              value={seatForm.date}
              min={localTodayStr()}
              onChange={(e) => setSeatForm({ ...seatForm, date: e.target.value, seatId: '' })}
              required
            />
          </label>
          <label>
            Seat type
            <select
              value={seatForm.type}
              onChange={(e) => setSeatForm({ ...seatForm, type: e.target.value, seatId: '' })}
            >
              <option value="READING">Reading — 2 hours</option>
              <option value="COMPUTER">Computer — 1 hour</option>
            </select>
          </label>
          <label>
            Start time
            <select
              value={seatForm.startTime}
              onChange={(e) => setSeatForm({ ...seatForm, startTime: e.target.value, seatId: '' })}
            >
              {startTimesForForm.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          {startTimesForForm.length === 0 && seatForm.date === localTodayStr() && (
            <p className="hint">All start times for today have passed — pick a later date.</p>
          )}
          {seatForm.type === 'COMPUTER' && (
            <p className="hint">Computer use this week: {weekHours} / 3 hours (max 3 hours per week).</p>
          )}
          <label>
            Free seat ({available.length} free)
            <select
              value={seatForm.seatId}
              onChange={(e) => setSeatForm({ ...seatForm, seatId: e.target.value })}
              required
            >
              <option value="">— pick a seat —</option>
              {available.map((s) => (
                <option key={s.seatId} value={s.seatId}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <button type="submit">Book seat</button>
        </form>

        <div className="panel">
          <h3>My seat bookings ({myBookings.filter((b) => b.status === 'ACTIVE').length} active)</h3>
          {myBookings.length === 0 ? (
            <p>No seat bookings yet.</p>
          ) : (
            <ul>
              {myBookings.map((b) => (
                <li key={b.bookingId}>
                  {seatLabel(b.seatId)} — {branchName(b.branchId)} — {b.date} {b.startTime} (
                  {b.durationHours}h) — {b.status}
                  {b.status === 'ACTIVE' && (
                    <button type="button" onClick={() => onCancelBooking(b.bookingId)}>
                      Cancel
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {copies && (
        <div className="panel">
          <h3>Copies of “{copiesFor}”</h3>
          <p>
            {copies.filter((c) => c.status === 'AVAILABLE' && c.branchId === branch.branchId).length} of{' '}
            {copies.filter((c) => c.branchId === branch.branchId).length} available at {branch.branchName}.
          </p>
          <ul>
            {copies.map((c) => (
              <li key={c.copyId}>
                Copy #{c.copyId} — {branchName(c.branchId)} — {c.status}
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setCopies(null)}>
            Close
          </button>
        </div>
      )}

    </section>
  )
}
