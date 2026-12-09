import { useMemo } from 'react'

// Seat map (Phase 5): a visual grid of a branch's seats for one date and
// start time — green = free at that slot, red = busy. Reading seats are
// 2-hour bookings, computer seats 1-hour, so "busy" means an ACTIVE
// booking overlaps the slot, same rule as the booking form. Clicking a
// free seat calls onPickSeat(seat) when given (the member page uses it
// to fill the booking form).
function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export default function SeatMap({ seats = [], bookings = [], branchId, date, startTime, onPickSeat }) {
  const { reading, computer, busySet } = useMemo(() => {
    const start = toMinutes(startTime)
    const seatById = new Map(seats.map((s) => [s.seatId, s]))
    const busy = new Set()
    for (const b of bookings) {
      if (b.status !== 'ACTIVE' || b.date !== date) continue
      const seat = seatById.get(b.seatId)
      const slot = seat && seat.type === 'COMPUTER' ? 60 : 120
      const os = toMinutes(b.startTime)
      const oe = os + b.durationHours * 60
      if (start < oe && os < start + slot) busy.add(b.seatId)
    }
    const atBranch = seats.filter((s) => s.branchId === Number(branchId))
    return {
      reading: atBranch.filter((s) => s.type === 'READING'),
      computer: atBranch.filter((s) => s.type === 'COMPUTER'),
      busySet: busy,
    }
  }, [seats, bookings, branchId, date, startTime])

  const readingFree = reading.filter((s) => !busySet.has(s.seatId)).length
  const computerFree = computer.filter((s) => !busySet.has(s.seatId)).length

  function renderGrid(list) {
    return (
      <div className="seat-grid">
        {list.map((s) => {
          const isBusy = busySet.has(s.seatId)
          return (
            <button
              key={s.seatId}
              type="button"
              className={isBusy ? 'seat busy' : 'seat free'}
              title={`${s.label} — ${isBusy ? 'busy' : 'free'} at ${startTime} on ${date}`}
              disabled={isBusy || !onPickSeat}
              onClick={() => onPickSeat && onPickSeat(s)}
            >
              {s.label}
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <div className="seat-map">
      <p className="hint">
        Seat map for {date} at {startTime} — green is free, red is busy.
        {onPickSeat ? ' Click a green seat to pick it for booking.' : ''}
      </p>
      <h4>
        Reading seats — {readingFree} of {reading.length} free
      </h4>
      {renderGrid(reading)}
      <h4>
        Computer seats — {computerFree} of {computer.length} free
      </h4>
      {renderGrid(computer)}
      <p className="hint">
        <span className="seat-key free">free</span> <span className="seat-key busy">busy</span>
      </p>
    </div>
  )
}
