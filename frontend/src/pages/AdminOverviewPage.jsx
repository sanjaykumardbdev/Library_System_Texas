import { useEffect, useState } from 'react'
import { api } from '../api.js'
import SeatMap from './SeatMap.jsx'
import MemberDetailsView from './MemberDetailsView.jsx'
import BranchSeatsView from './BranchSeatsView.jsx'

// Admin overview (Phase 2): every member with the books they have taken, due
// dates and fines — plus all seat bookings across branches. Phase 4 adds
// two sub-tabs: Finance (fines ledger — daily collections, per-branch and
// per-book totals, grand total) and Super Admin (per-branch wallet
// balance, lost and stolen counts, plus the Central Library hub).
// Phase 5: monthly collections in Finance, branch comparison in Super
// Admin, and a seat map on the Overview tab.
export default function AdminOverviewPage({ branches }) {
  const [subTab, setSubTab] = useState('overview')
  const [summary, setSummary] = useState([])
  const [bookings, setBookings] = useState([])
  const [seats, setSeats] = useState([])
  const [members, setMembers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [finance, setFinance] = useState(null)
  const [financeLoading, setFinanceLoading] = useState(false)
  const [financeError, setFinanceError] = useState('')
  const [superAdmin, setSuperAdmin] = useState(null)
  const [superAdminLoading, setSuperAdminLoading] = useState(false)
  const [superAdminError, setSuperAdminError] = useState('')
  const [monthly, setMonthly] = useState(null)
  const [monthlyLoading, setMonthlyLoading] = useState(false)
  const [monthlyError, setMonthlyError] = useState('')
  const [comparison, setComparison] = useState(null)
  const [comparisonLoading, setComparisonLoading] = useState(false)
  const [comparisonError, setComparisonError] = useState('')
  const [mapBranch, setMapBranch] = useState(1)
  const [mapDate, setMapDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [mapTime, setMapTime] = useState('10:00')
  // Phase 6 (continued): member picked in the Member Details sub-tab
  // (dropdown choice) and the member whose details are open (after View).
  const [selectedMemberId, setSelectedMemberId] = useState('')
  const [viewedMemberId, setViewedMemberId] = useState('')

  const branchName = (id) => branches.find((b) => b.branchId === id)?.branchName || `Branch #${id}`
  const seatLabel = (id) => seats.find((s) => s.seatId === id)?.label || `#${id}`
  const memberName = (id) => members.find((m) => m.memberId === id)?.fullName || `Member #${id}`

  useEffect(() => {
    setLoading(true)
    Promise.all([api.memberSummary(), api.listSeatBookings(), api.listSeats(), api.listMembers()])
      .then(([s, b, st, m]) => {
        setSummary(s)
        setBookings(b)
        setSeats(st)
        setMembers(m)
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  function loadFinance() {
    if (finance || financeLoading) return
    setFinanceLoading(true)
    setFinanceError('')
    api
      .getFinance()
      .then(setFinance)
      .catch((e) => setFinanceError(e.message))
      .finally(() => setFinanceLoading(false))
  }

  function loadSuperAdmin() {
    if (superAdmin || superAdminLoading) return
    setSuperAdminLoading(true)
    setSuperAdminError('')
    api
      .getSuperAdmin()
      .then(setSuperAdmin)
      .catch((e) => setSuperAdminError(e.message))
      .finally(() => setSuperAdminLoading(false))
  }

  function loadMonthly() {
    if (monthly || monthlyLoading) return
    setMonthlyLoading(true)
    setMonthlyError('')
    api
      .getMonthlyFinance()
      .then(setMonthly)
      .catch((e) => setMonthlyError(e.message))
      .finally(() => setMonthlyLoading(false))
  }

  function loadComparison() {
    if (comparison || comparisonLoading) return
    setComparisonLoading(true)
    setComparisonError('')
    api
      .getBranchComparison()
      .then(setComparison)
      .catch((e) => setComparisonError(e.message))
      .finally(() => setComparisonLoading(false))
  }

  function pickSubTab(id) {
    setSubTab(id)
    // Leaving Member Details clears the picked member and closes any
    // open detail view, so the dropdown is fresh next time.
    if (id !== 'member') {
      setSelectedMemberId('')
      setViewedMemberId('')
    }
    if (id === 'finance') {
      loadFinance()
      loadMonthly()
    }
    if (id === 'superadmin') {
      loadSuperAdmin()
      loadComparison()
    }
  }

  const totalOut = summary.reduce((n, s) => n + s.booksTaken, 0)
  const totalFines = summary.reduce((n, s) => n + Number(s.totalFine || 0), 0)

  return (
    <section>
      <h2>Admin overview</h2>
      <nav className="subtabs">
        <button
          type="button"
          className={subTab === 'overview' ? 'subtab active' : 'subtab'}
          onClick={() => pickSubTab('overview')}
        >
          Overview
        </button>
        <button
          type="button"
          className={subTab === 'member' ? 'subtab active' : 'subtab'}
          onClick={() => pickSubTab('member')}
        >
          Member Details
        </button>
        <button
          type="button"
          className={subTab === 'branchseats' ? 'subtab active' : 'subtab'}
          onClick={() => pickSubTab('branchseats')}
        >
          Branch Seats
        </button>
        <button
          type="button"
          className={subTab === 'finance' ? 'subtab active' : 'subtab'}
          onClick={() => pickSubTab('finance')}
        >
          Finance
        </button>
        <button
          type="button"
          className={subTab === 'superadmin' ? 'subtab active' : 'subtab'}
          onClick={() => pickSubTab('superadmin')}
        >
          Super Admin
        </button>
      </nav>

      {subTab === 'overview' && (
        <>
          {error && <p className="error">{error}</p>}
          {loading ? (
            <p>Loading overview…</p>
          ) : (
            <>
              <p className="hint">
                {summary.length} members — {totalOut} book(s) currently out — total fines due: ${totalFines}.
              </p>
              <table>
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Books taken</th>
                    <th>Due dates</th>
                    <th>Fine</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.map((s) => (
                    <tr key={s.memberId}>
                      <td>
                        {s.fullName} (#{s.memberId})
                      </td>
                      <td>{s.booksTaken}</td>
                      <td>
                        {s.loans.length === 0
                          ? '—'
                          : s.loans
                              .map((l) => `${l.bookTitle} — due ${l.dueDate} (${branchName(l.borrowBranchId)})`)
                              .join('; ')}
                      </td>
                      <td className={Number(s.totalFine) > 0 ? 'fine' : ''}>
                        {Number(s.totalFine) > 0 ? `$${s.totalFine}` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <h3>Seat map</h3>
              <div className="row">
                <label style={{ flex: 1 }}>
                  Branch
                  <select value={mapBranch} onChange={(e) => setMapBranch(Number(e.target.value))}>
                    {branches
                      .filter((b) => b.lending !== false)
                      .map((b) => (
                        <option key={b.branchId} value={b.branchId}>
                          {b.branchName}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  Date
                  <input type="date" value={mapDate} onChange={(e) => setMapDate(e.target.value)} />
                </label>
                <label>
                  Start time
                  <select value={mapTime} onChange={(e) => setMapTime(e.target.value)}>
                    {['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00'].map(
                      (t) => (
                        <option key={t}>{t}</option>
                      ),
                    )}
                  </select>
                </label>
              </div>
              <SeatMap
                seats={seats}
                bookings={bookings}
                branchId={mapBranch}
                date={mapDate}
                startTime={mapTime}
              />

              <h3>All seat bookings ({bookings.filter((b) => b.status === 'ACTIVE').length} active)</h3>
              {bookings.length === 0 ? (
                <p>No seat bookings yet.</p>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Member</th>
                      <th>Seat</th>
                      <th>Branch</th>
                      <th>Date</th>
                      <th>Time</th>
                      <th>Hours</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bookings.map((b) => (
                      <tr key={b.bookingId}>
                        <td>{b.bookingId}</td>
                        <td>{memberName(b.memberId)}</td>
                        <td>{seatLabel(b.seatId)}</td>
                        <td>{branchName(b.branchId)}</td>
                        <td>{b.date}</td>
                        <td>{b.startTime}</td>
                        <td>{b.durationHours}</td>
                        <td>{b.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </>
          )}
        </>
      )}

      {subTab === 'member' && (
        <>
          {viewedMemberId ? (
            <MemberDetailsView
              member={members.find((m) => m.memberId === Number(viewedMemberId))}
              branches={branches}
              seats={seats}
              onBack={() => setViewedMemberId('')}
            />
          ) : (
            <>
              <h2>Member details</h2>
              <p className="hint">
                Pick a member to see everything about them on one page — their books (currently
                out and past history), fines paid and still due, and seat bookings (present and
                past).
              </p>
              <div className="row">
                <label style={{ flex: 1 }}>
                  Select member
                  <select value={selectedMemberId} onChange={(e) => setSelectedMemberId(e.target.value)}>
                    <option value="">Select a member…</option>
                    {members.map((m) => (
                      <option key={m.memberId} value={m.memberId}>
                        {m.fullName} (#{m.memberId}, {m.memberType})
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  disabled={!selectedMemberId}
                  onClick={() => selectedMemberId && setViewedMemberId(selectedMemberId)}
                >
                  View
                </button>
              </div>
            </>
          )}
        </>
      )}

      {subTab === 'branchseats' && (
        <BranchSeatsView branches={branches} seats={seats} bookings={bookings} />
      )}

      {subTab === 'finance' && (
        <>
          {financeError && <p className="error">{financeError}</p>}
          {financeLoading ? (
            <p>Loading finance…</p>
          ) : finance ? (
            <>
              <p className="hint">
                Fines are $1 per day past the 7-day due date. A fine is collected at the branch
                the book is returned to, so that branch&apos;s wallet grows. On-time returns and
                lost-book fines are not in the wallet.
              </p>
              <div className="stat-cards">
                <div className="stat-card gold">
                  <div className="num">${finance.grandTotal}</div>
                  <div className="lbl">Total collected to date</div>
                </div>
                <div className="stat-card">
                  <div className="num">{finance.entries.length}</div>
                  <div className="lbl">Fined returns</div>
                </div>
                <div className="stat-card">
                  <div className="num">{finance.dailyCollections.length}</div>
                  <div className="lbl">Branch-days with collections</div>
                </div>
              </div>

              <h3>Collections per branch</h3>
              <table>
                <thead>
                  <tr>
                    <th>Branch</th>
                    <th className="num">Total collected</th>
                    <th className="num">Fined returns</th>
                  </tr>
                </thead>
                <tbody>
                  {finance.branchTotals.map((b) => (
                    <tr key={b.branchId}>
                      <td>{b.branchName}</td>
                      <td className="num">${b.total}</td>
                      <td className="num">{b.entries}</td>
                    </tr>
                  ))}
                  <tr>
                    <td>
                      <strong>Grand total</strong>
                    </td>
                    <td className="num">
                      <strong>${finance.grandTotal}</strong>
                    </td>
                    <td className="num">
                      <strong>{finance.entries.length}</strong>
                    </td>
                  </tr>
                </tbody>
              </table>

              <h3>Daily collections (per day, per branch)</h3>
              {finance.dailyCollections.length === 0 ? (
                <p>No fines collected yet.</p>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Branch</th>
                      <th className="num">Collected</th>
                      <th className="num">Fined returns</th>
                    </tr>
                  </thead>
                  <tbody>
                    {finance.dailyCollections.map((d) => (
                      <tr key={`${d.date}-${d.branchId}`}>
                        <td>{d.date}</td>
                        <td>{d.branchName}</td>
                        <td className="num">${d.amount}</td>
                        <td className="num">{d.entries}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              <h3>Fines per book</h3>
              <p className="hint">
                Return amount and total fine paid for each book, across all its copies and returns.
              </p>
              {finance.bookTotals.length === 0 ? (
                <p>No fines collected yet.</p>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Book</th>
                      <th className="num">Fined returns</th>
                      <th className="num">Total fine paid</th>
                    </tr>
                  </thead>
                  <tbody>
                    {finance.bookTotals.map((b) => (
                      <tr key={b.bookId}>
                        <td>
                          {b.bookTitle} (#{b.bookId})
                        </td>
                        <td className="num">{b.returns}</td>
                        <td className="num">${b.totalFine}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              <h3>Monthly collections (by branch, over time)</h3>
              {monthlyError && <p className="error">{monthlyError}</p>}
              {monthlyLoading ? (
                <p>Loading monthly finance…</p>
              ) : monthly ? (
                <>
                  {monthly.months.length === 0 ? (
                    <p>No fines collected yet.</p>
                  ) : (
                    <table>
                      <thead>
                        <tr>
                          <th>Month</th>
                          <th>Branch</th>
                          <th className="num">Collected</th>
                          <th className="num">Fined returns</th>
                        </tr>
                      </thead>
                      <tbody>
                        {monthly.months.flatMap((m) => [
                          ...m.branches.map((b) => (
                            <tr key={`${m.month}-${b.branchId}`}>
                              <td>{m.month}</td>
                              <td>{b.branchName}</td>
                              <td className="num">${b.total}</td>
                              <td className="num">{b.entries}</td>
                            </tr>
                          )),
                          <tr key={`${m.month}-total`}>
                            <td>
                              <strong>{m.month} total</strong>
                            </td>
                            <td>
                              <strong>All branches</strong>
                            </td>
                            <td className="num">
                              <strong>${m.total}</strong>
                            </td>
                            <td className="num">
                              <strong>{m.entries}</strong>
                            </td>
                          </tr>,
                        ])}
                        <tr>
                          <td>
                            <strong>Grand total</strong>
                          </td>
                          <td>
                            <strong>All months</strong>
                          </td>
                          <td className="num">
                            <strong>${monthly.grandTotal}</strong>
                          </td>
                          <td className="num">
                            <strong>{monthly.months.reduce((n, m) => n + m.entries, 0)}</strong>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  )}
                </>
              ) : (
                <p>No monthly data yet.</p>
              )}

              <h3>Recent fined returns (latest {Math.min(50, finance.entries.length)} of {finance.entries.length})</h3>
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Book</th>
                    <th>Member</th>
                    <th>Returned to</th>
                    <th className="num">Fine</th>
                  </tr>
                </thead>
                <tbody>
                  {[...finance.entries]
                    .sort((a, b) => b.walletEntryId - a.walletEntryId)
                    .slice(0, 50)
                    .map((e) => (
                      <tr key={e.walletEntryId}>
                        <td>{e.date}</td>
                        <td>
                          {e.bookTitle} (copy #{e.copyId})
                        </td>
                        <td>{e.memberName}</td>
                        <td>{e.branchName}</td>
                        <td className="num fine">${e.fineAmount}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </>
          ) : (
            <p>No finance data yet.</p>
          )}
        </>
      )}

      {subTab === 'superadmin' && (
        <>
          {superAdminError && <p className="error">{superAdminError}</p>}
          {superAdminLoading ? (
            <p>Loading super admin…</p>
          ) : superAdmin ? (
            <>
              <p className="hint">
                One row per lending branch: the wallet balance (fines collected there), copies
                reported lost and copies reported stolen. LOST and STOLEN are different — a lost
                copy was misplaced, a stolen copy was taken — and neither can be borrowed again.
              </p>
              <div className="stat-cards">
                <div className="stat-card gold">
                  <div className="num">${superAdmin.grandTotal}</div>
                  <div className="lbl">Total collected, all branches</div>
                </div>
                <div className="stat-card wine">
                  <div className="num">{superAdmin.totalLost}</div>
                  <div className="lbl">Copies lost</div>
                </div>
                <div className="stat-card wine">
                  <div className="num">{superAdmin.totalStolen}</div>
                  <div className="lbl">Copies stolen</div>
                </div>
              </div>
              <table>
                <thead>
                  <tr>
                    <th>Branch</th>
                    <th className="num">Wallet balance</th>
                    <th className="num">Lost</th>
                    <th className="num">Stolen</th>
                    <th className="num">Total copies</th>
                  </tr>
                </thead>
                <tbody>
                  {superAdmin.branches.map((b) => (
                    <tr key={b.branchId}>
                      <td>{b.branchName}</td>
                      <td className="num">${b.walletBalance}</td>
                      <td className="num">{b.lostCopies}</td>
                      <td className="num">{b.stolenCopies}</td>
                      <td className="num">{b.totalCopies}</td>
                    </tr>
                  ))}
                  <tr>
                    <td>
                      <strong>All branches</strong>
                    </td>
                    <td className="num">
                      <strong>${superAdmin.grandTotal}</strong>
                    </td>
                    <td className="num">
                      <strong>{superAdmin.totalLost}</strong>
                    </td>
                    <td className="num">
                      <strong>{superAdmin.totalStolen}</strong>
                    </td>
                    <td className="num">
                      <strong>{superAdmin.branches.reduce((n, b) => n + b.totalCopies, 0)}</strong>
                    </td>
                  </tr>
                </tbody>
              </table>
              {superAdmin.centralBranch && (
                <p className="hint">
                  Central Library ({superAdmin.centralBranch.location}) is the admin-only hub — it
                  lends no books, holds no copies and has no wallet, so it has no row above.
                </p>
              )}

              <h3>Branch comparison — most borrowed books &amp; most active members</h3>
              {comparisonError && <p className="error">{comparisonError}</p>}
              {comparisonLoading ? (
                <p>Loading branch comparison…</p>
              ) : comparison ? (
                <div className="forms">
                  {comparison.branches.map((b) => (
                    <div key={b.branchId} className="panel">
                      <h3>
                        {b.branchName} ({b.totalLoans} loans)
                      </h3>
                      <h4>Most borrowed books</h4>
                      {b.topBooks.length === 0 ? (
                        <p>No loans at this branch yet.</p>
                      ) : (
                        <ol>
                          {b.topBooks.map((t) => (
                            <li key={t.bookId}>
                              {t.bookTitle} (#{t.bookId}) — {t.loans} loan{t.loans === 1 ? '' : 's'}
                            </li>
                          ))}
                        </ol>
                      )}
                      <h4>Most active members</h4>
                      {b.topMembers.length === 0 ? (
                        <p>No loans at this branch yet.</p>
                      ) : (
                        <ol>
                          {b.topMembers.map((t) => (
                            <li key={t.memberId}>
                              {t.memberName} (#{t.memberId}) — {t.loans} loan{t.loans === 1 ? '' : 's'}
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p>No comparison data yet.</p>
              )}
            </>
          ) : (
            <p>No super admin data yet.</p>
          )}
        </>
      )}
    </section>
  )
}
