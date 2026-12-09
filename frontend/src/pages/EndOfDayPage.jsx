import { useEffect, useState } from 'react'
import { api } from '../api.js'

function todayStr() {
  return new Date().toISOString().slice(0, 10)
}

// Admin "End of Day" page (Phase 3): pick a date, view that day's report
// (returns, copies lost, collections per branch, member usage, totals),
// and the list of saved report dates. Reports are generated daily at
// 8:00 PM by the backend batch; "Run end-of-day report" generates today's
// report now from the current data.
export default function EndOfDayPage() {
  const [dates, setDates] = useState([])
  const [date, setDate] = useState(todayStr())
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [totals, setTotals] = useState([])
  const [totalsError, setTotalsError] = useState('')

  async function loadDates() {
    setDates(await api.listDailyReports())
  }

  async function loadTotals() {
    try {
      setTotals(await api.getDailyTotals())
    } catch (e) {
      setTotalsError(e.message)
    }
  }

  async function loadReport(d) {
    setLoading(true)
    setError('')
    setReport(null)
    try {
      setReport(await api.getDailyReport(d))
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDates().catch((e) => setError(e.message))
    loadTotals()
    loadReport(todayStr())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function onPick(d) {
    setDate(d)
    loadReport(d)
  }

  async function onRun() {
    setError('')
    setNotice('')
    try {
      const saved = await api.runDailyReport(date)
      setReport(saved)
      await loadDates()
      setNotice(`End-of-day report for ${saved.date} generated and saved.`)
    } catch (e) {
      setError(e.message)
    }
  }

  return (
    <section>
      <h2>End of Day</h2>
      <p className="hint">
        One report per day, generated at 8:00 PM when the library closes — which member returned which
        book to which branch, total collections at each branch, and how much each member used (books,
        seats, fines). Pick a date to view its saved report, or run today&apos;s report now.
      </p>
      {error && <p className="error">{error}</p>}
      {notice && <p className="notice">{notice}</p>}

      <div className="row">
        <label>
          Date
          <input type="date" value={date} onChange={(e) => onPick(e.target.value)} required />
        </label>
        <button type="button" onClick={onRun}>
          Run end-of-day report
        </button>
        <button type="button" onClick={() => window.print()}>
          Print report
        </button>
      </div>

      <h3>Borrowed vs returned — across the month</h3>
      {totalsError && <p className="error">{totalsError}</p>}
      {totals.length === 0 ? (
        !totalsError && <p>Loading chart…</p>
      ) : (
        <MonthChart totals={totals} />
      )}

      {dates.length > 0 && (
        <p className="hint">
          Saved reports: {dates.join(', ')}
        </p>
      )}

      {loading ? (
        <p>Loading report…</p>
      ) : !report ? (
        <p>No report saved for {date} yet — run it now, or wait for the 8:00 PM batch.</p>
      ) : (
        <>
          <h3>
            {report.date} — {report.totals.booksBorrowed} borrowed, {report.totals.booksReturned}{' '}
            returned, ${report.totals.finesAccrued} fines, {report.totals.readingSeatHours} reading-seat
            hours, {report.totals.copiesLost} {report.totals.copiesLost === 1 ? 'copy' : 'copies'} lost
          </h3>

          <h3>Returns ({report.returns.length})</h3>
          {report.returns.length === 0 ? (
            <p>No returns that day.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Book</th>
                  <th>Copy #</th>
                  <th>Borrowed from</th>
                  <th>Returned to</th>
                  <th>Loan date</th>
                  <th>Due date</th>
                  <th>Returned</th>
                  <th>Fine</th>
                </tr>
              </thead>
              <tbody>
                {report.returns.map((r) => (
                  <tr key={r.loanId}>
                    <td>{r.memberName}</td>
                    <td>{r.bookTitle}</td>
                    <td>{r.copyId}</td>
                    <td>{r.borrowBranchName}</td>
                    <td>{r.returnBranchName}</td>
                    <td>{r.loanDate}</td>
                    <td>{r.dueDate}</td>
                    <td>{r.returnDate}</td>
                    <td className={Number(r.fine) > 0 ? 'fine' : ''}>
                      {Number(r.fine) > 0 ? `$${r.fine}` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {report.lost.length > 0 && (
            <>
              <h3>Copies lost ({report.lost.length})</h3>
              <ul>
                {report.lost.map((l) => (
                  <li key={l.copyId} className="lost">
                    Copy #{l.copyId} — “{l.bookTitle}” at {l.branchName} — lost {l.lostDate}
                    {l.memberName ? ` (was out to ${l.memberName}, loan #${l.loanId})` : ' (was on the shelf)'}
                    {Number(l.fine) > 0 ? ` — fine $${l.fine}` : ''}
                  </li>
                ))}
              </ul>
            </>
          )}

          <h3>Collections per branch</h3>
          <table>
            <thead>
              <tr>
                <th>Branch</th>
                <th>Total copies</th>
                <th>Available</th>
                <th>Issued</th>
                <th>Lost</th>
              </tr>
            </thead>
            <tbody>
              {report.branchCollections.map((b) => (
                <tr key={b.branchId}>
                  <td>{b.branchName}</td>
                  <td>{b.totalCopies}</td>
                  <td>{b.availableCopies}</td>
                  <td>{b.issuedCopies}</td>
                  <td className={b.lostCopies > 0 ? 'lost' : ''}>{b.lostCopies}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <h3>Member usage</h3>
          <table>
            <thead>
              <tr>
                <th>Member</th>
                <th>Type</th>
                <th>Borrowed</th>
                <th>Returned</th>
                <th>Reading hours</th>
                <th>Computer hours</th>
                <th>Fines</th>
              </tr>
            </thead>
            <tbody>
              {report.memberUsage.map((u) => (
                <tr key={u.memberId}>
                  <td>{u.memberName}</td>
                  <td>{u.memberType}</td>
                  <td>{u.booksBorrowed}</td>
                  <td>{u.booksReturned}</td>
                  <td>{u.readingSeatHours}</td>
                  <td>{u.computerHours}</td>
                  <td className={Number(u.finesAccrued) > 0 ? 'fine' : ''}>
                    {Number(u.finesAccrued) > 0 ? `$${u.finesAccrued}` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="hint">Report generated at {report.generatedAt}.</p>
        </>
      )}
    </section>
  )
}

// Borrowed-vs-returned bar chart (Phase 5): pure SVG, no chart library.
// One pair of bars per day — green = borrowed, brown = returned.
function MonthChart({ totals }) {
  const W = 920
  const H = 240
  const PAD_L = 36
  const PAD_B = 24
  const PAD_T = 10
  const chartH = H - PAD_T - PAD_B
  const chartW = W - PAD_L - 8
  const max = Math.max(1, ...totals.map((t) => Math.max(t.booksBorrowed, t.booksReturned)))
  const slot = chartW / totals.length
  const barW = Math.max(4, Math.min(16, slot * 0.36))
  const y = (v) => PAD_T + chartH - (v / max) * chartH
  const monthName = (iso) => {
    const d = new Date(iso + 'T12:00:00')
    return d.toLocaleDateString('en-US', { month: 'short' }) + ' ' + d.getDate()
  }
  const gridVals = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(max * f))

  return (
    <div className="chart-wrap">
      <p className="hint">
        <span className="chart-key borrowed">borrowed</span>{' '}
        <span className="chart-key returned">returned</span> — {totals.length} days,{' '}
        {totals.reduce((n, t) => n + t.booksBorrowed, 0)} borrowed,{' '}
        {totals.reduce((n, t) => n + t.booksReturned, 0)} returned in total.
      </p>
      <svg
        className="chart"
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        role="img"
        aria-label="Bar chart of books borrowed vs returned per day"
      >
        {gridVals.map((v) => (
          <g key={v}>
            <line x1={PAD_L} y1={y(v)} x2={W - 8} y2={y(v)} className="chart-grid" />
            <text x={PAD_L - 6} y={y(v) + 4} textAnchor="end" className="chart-axis">
              {v}
            </text>
          </g>
        ))}
        {totals.map((t, i) => {
          const x = PAD_L + i * slot + (slot - barW * 2 - 2) / 2
          return (
            <g key={t.date}>
              <rect
                x={x}
                y={y(t.booksBorrowed)}
                width={barW}
                height={chartH - (y(t.booksBorrowed) - PAD_T)}
                className="chart-bar borrowed"
              >
                <title>
                  {t.date}: {t.booksBorrowed} borrowed
                </title>
              </rect>
              <rect
                x={x + barW + 2}
                y={y(t.booksReturned)}
                width={barW}
                height={chartH - (y(t.booksReturned) - PAD_T)}
                className="chart-bar returned"
              >
                <title>
                  {t.date}: {t.booksReturned} returned
                </title>
              </rect>
              {i % 5 === 0 && (
                <text x={PAD_L + i * slot + slot / 2} y={H - 6} textAnchor="middle" className="chart-axis">
                  {monthName(t.date)}
                </text>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}
