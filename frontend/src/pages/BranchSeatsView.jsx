import { useEffect, useState } from 'react'
import { api } from '../api.js'
import SeatMap from './SeatMap.jsx'

// Branch seats (Phase 6, continued): for one branch on one date, how many
// reading seats (of 50) and computer seats (of 20) are free — plus the
// seat map for the slot-by-slot picture. Admin-only: this view lives on
// the Admin Overview tab, which members never see. The admin login has
// no branch of its own, so the branch is picked here.
function localTodayStr() {
  const n = new Date()
  const p = (x) => String(x).padStart(2, '0')
  return `${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())}`
}

const START_TIMES = ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00']

export default function BranchSeatsView({ branches, seats, bookings }) {
  const lending = branches.filter((b) => b.lending !== false)
  const [branchId, setBranchId] = useState(1)
  const [date, setDate] = useState(() => localTodayStr())
  const [startTime, setStartTime] = useState('10:00')
  const [availability, setAvailability] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    setLoading(true)
    setError('')
    api
      .getBranchSeatAvailability(branchId, date)
      .then(setAvailability)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [branchId, date])

  const branchName = (id) => branches.find((b) => b.branchId === id)?.branchName || `Branch #${id}`

  return (
    <section>
      <h2>Branch seats — {branchName(branchId)}</h2>
      <p className="hint">
        Availability rule: a seat counts as free for the chosen date if it has <strong>no ACTIVE
        booking on that date</strong> — the whole day, not one time slot. A seat booked at 10:00
        still counts as busy for the day even though it is free again at noon; the seat map
        below shows the slot-by-slot picture for the start time you pick.
      </p>
      <div className="row">
        <label style={{ flex: 1 }}>
          Branch
          <select value={branchId} onChange={(e) => setBranchId(Number(e.target.value))}>
            {lending.map((b) => (
              <option key={b.branchId} value={b.branchId}>
                {b.branchName}
              </option>
            ))}
          </select>
        </label>
        <label>
          Date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label>
          Start time (for the seat map)
          <select value={startTime} onChange={(e) => setStartTime(e.target.value)}>
            {START_TIMES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      </div>

      {error && <p className="error">{error}</p>}
      {loading ? (
        <p>Loading seat availability…</p>
      ) : availability ? (
        <>
          <div className="stat-cards">
            <div className="stat-card gold">
              <div className="num">
                {availability.readingAvailable} of {availability.readingTotal}
              </div>
              <div className="lbl">Reading seats free on {availability.date}</div>
            </div>
            <div className="stat-card gold">
              <div className="num">
                {availability.computerAvailable} of {availability.computerTotal}
              </div>
              <div className="lbl">Computer seats free on {availability.date}</div>
            </div>
          </div>
          <p className="hint">
            {availability.readingTotal - availability.readingAvailable} reading seat(s) and{' '}
            {availability.computerTotal - availability.computerAvailable} computer seat(s) have
            an ACTIVE booking on {availability.date} at {branchName(branchId)}.
          </p>
        </>
      ) : (
        !error && <p>No availability data yet.</p>
      )}

      <h3>Seat map</h3>
      <SeatMap seats={seats} bookings={bookings} branchId={branchId} date={date} startTime={startTime} />
    </section>
  )
}
