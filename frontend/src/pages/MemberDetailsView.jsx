import { useEffect, useState } from 'react'
import { api } from '../api.js'

// Admin member details (Phase 6, continued): everything about one member
// on a single page — who they are, every book they have taken (present
// loans still out, plus past history), their fines (paid and still due),
// and their seat bookings (present and past). Admin-only: this view is
// only reachable from the Admin Overview tab, which members never see.
function localTodayStr() {
  const n = new Date()
  const p = (x) => String(x).padStart(2, '0')
  return `${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())}`
}

export default function MemberDetailsView({ member, branches, seats, onBack }) {
  const [loans, setLoans] = useState([])
  const [bookings, setBookings] = useState([])
  const [wallet, setWallet] = useState(null)
  const [books, setBooks] = useState([])
  const [copies, setCopies] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [walletError, setWalletError] = useState('')

  const branchName = (id) => branches.find((b) => b.branchId === id)?.branchName || `Branch #${id}`
  const seatLabel = (id) => seats.find((s) => s.seatId === id)?.label || `#${id}`
  const bookById = (id) => books.find((b) => b.bookId === id)
  const bookTitleOfCopy = (copyId) => {
    const copy = copies.find((c) => c.copyId === copyId)
    if (!copy) return `Copy #${copyId}`
    const book = bookById(copy.bookId)
    return book ? book.title : `Book #${copy.bookId}`
  }

  useEffect(() => {
    setLoading(true)
    setError('')
    setWalletError('')
    Promise.all([
      api.listMemberLoans(member.memberId),
      api.listMemberSeatBookings(member.memberId),
      api.listBooks(),
      api.listCopies(),
      api.getMemberWallet(member.memberId).catch((e) => {
        setWalletError(e.message)
        return null
      }),
    ])
      .then(([l, b, bk, cp, w]) => {
        setLoans(l)
        setBookings(b)
        setBooks(bk)
        setCopies(cp)
        setWallet(w)
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [member.memberId])

  const today = localTodayStr()
  // Present = still out now. Past history = returned, lost or stolen.
  const presentLoans = loans.filter((l) => l.status === 'ISSUED')
  const pastLoans = loans.filter((l) => l.status !== 'ISSUED')
  // Present = an active booking from today onward. Past history = a
  // cancelled booking, or any booking on an earlier date (already used).
  const presentBookings = bookings.filter((b) => b.status === 'ACTIVE' && b.date >= today)
  const pastBookings = bookings.filter((b) => !(b.status === 'ACTIVE' && b.date >= today))

  const totalTaken = loans.length
  const outNow = presentLoans.length
  const returned = loans.filter((l) => l.status === 'RETURNED').length
  const lost = loans.filter((l) => l.status === 'LOST').length
  const stolen = loans.filter((l) => l.status === 'STOLEN').length
  const finesPaid = wallet ? Number(wallet.finesPaid || 0) : 0
  const finesDue = wallet ? Number(wallet.finesDue || 0) : 0

  function loanRows(list) {
    return list.map((l) => (
      <tr key={l.loanId}>
        <td>{bookTitleOfCopy(l.copyId)}</td>
        <td>#{l.copyId}</td>
        <td>{branchName(l.borrowBranchId)}</td>
        <td>{l.loanDate}</td>
        <td>{l.dueDate}</td>
        <td>{l.returnDate || 'Not returned'}</td>
        <td>{l.status === 'ISSUED' ? '—' : branchName(l.returnBranchId)}</td>
        <td className={Number(l.fine) > 0 ? 'fine' : ''}>{Number(l.fine) > 0 ? `$${l.fine}` : '—'}</td>
        <td className={l.status === 'LOST' || l.status === 'STOLEN' ? 'lost' : ''}>{l.status}</td>
      </tr>
    ))
  }

  function bookingRows(list) {
    return list.map((b) => (
      <tr key={b.bookingId}>
        <td>{seatLabel(b.seatId)}</td>
        <td>{branchName(b.branchId)}</td>
        <td>{b.date}</td>
        <td>{b.startTime}</td>
        <td>{b.durationHours}</td>
        <td>{b.status}</td>
      </tr>
    ))
  }

  return (
    <section>
      <button type="button" className="link" onClick={onBack}>
        ← Back to Admin Overview
      </button>
      <h2>
        Member details — {member.fullName} (#{member.memberId})
      </h2>
      {error && <p className="error">{error}</p>}
      {loading ? (
        <p>Loading member details…</p>
      ) : (
        <>
          <table>
            <tbody>
              <tr>
                <td>
                  <strong>Name</strong>
                </td>
                <td>{member.fullName}</td>
                <td>
                  <strong>Type</strong>
                </td>
                <td>{member.memberType}</td>
              </tr>
              <tr>
                <td>
                  <strong>Email</strong>
                </td>
                <td>{member.email}</td>
                <td>
                  <strong>Phone</strong>
                </td>
                <td>{member.phone}</td>
              </tr>
              <tr>
                <td>
                  <strong>Joined</strong>
                </td>
                <td>{member.joinDate}</td>
                <td>
                  <strong>Status</strong>
                </td>
                <td>{member.status}</td>
              </tr>
            </tbody>
          </table>

          <div className="stat-cards">
            <div className="stat-card">
              <div className="num">{totalTaken}</div>
              <div className="lbl">Books taken (total)</div>
            </div>
            <div className="stat-card">
              <div className="num">{outNow}</div>
              <div className="lbl">Currently out</div>
            </div>
            <div className="stat-card">
              <div className="num">{returned}</div>
              <div className="lbl">Returned</div>
            </div>
            <div className="stat-card wine">
              <div className="num">{lost}</div>
              <div className="lbl">Lost</div>
            </div>
            <div className="stat-card wine">
              <div className="num">{stolen}</div>
              <div className="lbl">Stolen</div>
            </div>
          </div>

          <h3>Books currently out — present ({presentLoans.length})</h3>
          {presentLoans.length === 0 ? (
            <p>No books currently out.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Book</th>
                  <th>Copy</th>
                  <th>Borrowed from</th>
                  <th>Taken date</th>
                  <th>Due date</th>
                  <th>Return date</th>
                  <th>Returned to</th>
                  <th>Fine</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>{loanRows(presentLoans)}</tbody>
            </table>
          )}

          <h3>Past history — returned, lost or stolen ({pastLoans.length})</h3>
          {pastLoans.length === 0 ? (
            <p>No past loans yet.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Book</th>
                  <th>Copy</th>
                  <th>Borrowed from</th>
                  <th>Taken date</th>
                  <th>Due date</th>
                  <th>Return date</th>
                  <th>Returned to</th>
                  <th>Fine</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>{loanRows(pastLoans)}</tbody>
            </table>
          )}

          <h3>Fines</h3>
          {walletError && <p className="error">{walletError}</p>}
          {wallet ? (
            <>
              <div className="stat-cards">
                <div className="stat-card">
                  <div className="num">${finesPaid}</div>
                  <div className="lbl">Fines paid ({wallet.finesPaidCount})</div>
                </div>
                <div className={finesDue > 0 ? 'stat-card wine' : 'stat-card'}>
                  <div className="num">${finesDue}</div>
                  <div className="lbl">Fines still due</div>
                </div>
                <div className="stat-card gold">
                  <div className="num">${finesPaid + finesDue}</div>
                  <div className="lbl">Total fines accrued</div>
                </div>
              </div>
              <p className="hint">
                Fines are $1 per day past the 7-day due date. A fine is collected when the book
                is returned late; fines on lost or stolen books are accrued, not collected.
              </p>
              {wallet.openFines.length > 0 && (
                <>
                  <h4>Open fines (accruing now)</h4>
                  <table>
                    <thead>
                      <tr>
                        <th>Loan #</th>
                        <th>Book</th>
                        <th>Due date</th>
                        <th>Status</th>
                        <th>Fine</th>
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
                  <h4>Fines paid</h4>
                  <table>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Book</th>
                        <th>Returned to</th>
                        <th>Fine</th>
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
            !walletError && <p>Loading fines…</p>
          )}

          <h3>Seat bookings — present ({presentBookings.length})</h3>
          <p className="hint">Active bookings from today onward.</p>
          {presentBookings.length === 0 ? (
            <p>No upcoming seat bookings.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Seat</th>
                  <th>Branch</th>
                  <th>Date</th>
                  <th>Start time</th>
                  <th>Hours</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>{bookingRows(presentBookings)}</tbody>
            </table>
          )}

          <h3>Seat bookings — past history ({pastBookings.length})</h3>
          <p className="hint">Cancelled bookings, and bookings on earlier dates.</p>
          {pastBookings.length === 0 ? (
            <p>No past seat bookings.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Seat</th>
                  <th>Branch</th>
                  <th>Date</th>
                  <th>Start time</th>
                  <th>Hours</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>{bookingRows(pastBookings)}</tbody>
            </table>
          )}
        </>
      )}
    </section>
  )
}
