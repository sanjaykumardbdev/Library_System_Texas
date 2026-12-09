import { useEffect, useState } from 'react'
import { api } from '../api.js'

export default function LoansPage({ branches = [], currentBranch = null }) {
  const [loans, setLoans] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [returnBranch, setReturnBranch] = useState({})

  const branchName = (id) => branches.find((b) => b.branchId === id)?.branchName || `Branch #${id}`

  async function load() {
    setLoading(true)
    setError('')
    try {
      setLoans(await api.listLoans())
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  async function onReturn(loan) {
    setError('')
    setNotice('')
    try {
      const toBranch = Number(returnBranch[loan.loanId] || currentBranch?.branchId || loan.borrowBranchId)
      const returned = await api.returnBook(loan.loanId, toBranch)
      setNotice(
        `Loan #${returned.loanId} returned at ${branchName(toBranch)} on ${returned.returnDate}. ` +
          (Number(returned.fine) > 0 ? `Fine: $${returned.fine}. ` : '') +
          `Copy #${returned.copyId} is available again at ${branchName(toBranch)}.`,
      )
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  const issued = loans.filter((l) => l.status === 'ISSUED')

  return (
    <section>
      <h2>
        Loans ({loans.length}) — {issued.length} currently issued
      </h2>
      {error && <p className="error">{error}</p>}
      {notice && <p className="notice">{notice}</p>}
      <p className="hint">
        Loans are 7 days, then $1 a day per late book. A book borrowed at one branch can be returned at
        any branch — pick the return branch before pressing Return.
      </p>
      {loading ? (
        <p>Loading loans…</p>
      ) : loans.length === 0 ? (
        <p>No loans yet — borrow a book from the My Library tab to create the first one.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Loan #</th>
              <th>Member #</th>
              <th>Copy #</th>
              <th>From</th>
              <th>Loan date</th>
              <th>Due date</th>
              <th>Returned</th>
              <th>Fine</th>
              <th>Status</th>
              <th>Return at</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {loans.map((l) => (
              <tr key={l.loanId}>
                <td>{l.loanId}</td>
                <td>{l.memberId}</td>
                <td>{l.copyId}</td>
                <td>{branchName(l.borrowBranchId)}</td>
                <td>{l.loanDate}</td>
                <td>{l.dueDate}</td>
                <td>{l.returnDate || '—'}</td>
                <td className={Number(l.fine) > 0 ? 'fine' : ''}>
                  {Number(l.fine) > 0 ? `$${l.fine}` : '—'}
                </td>
                <td className={l.status === 'LOST' ? 'lost' : ''}>
                  {l.status === 'LOST' ? `LOST (${l.returnDate})` : l.status}
                </td>
                <td>
                  {l.status === 'ISSUED' ? (
                    <select
                      value={returnBranch[l.loanId] || currentBranch?.branchId || l.borrowBranchId}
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
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
