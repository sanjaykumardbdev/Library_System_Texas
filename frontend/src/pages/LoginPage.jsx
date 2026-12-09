import { useState } from 'react'

// Login screen (Phase 2): no password yet — pick your member name and the branch
// you are at, then Log in. The branch you pick becomes your current branch.
export default function LoginPage({ members, branches, onLogin }) {
  const [memberId, setMemberId] = useState(members[0]?.memberId ?? '')
  const [branchId, setBranchId] = useState(branches[0]?.branchId ?? '')

  function onSubmit(e) {
    e.preventDefault()
    const member = members.find((m) => m.memberId === Number(memberId))
    const branch = branches.find((b) => b.branchId === Number(branchId))
    if (member && branch) onLogin(member, branch)
  }

  return (
    <section className="login">
      <div className="panel login-card">
        <h2>Log in to your library</h2>
        <p className="hint">
          Pick your name and the branch you are at. No password yet — that comes later.
        </p>
        <form onSubmit={onSubmit}>
          <label>
            Your name
            <select value={memberId} onChange={(e) => setMemberId(e.target.value)} required>
              {members.map((m) => (
                <option key={m.memberId} value={m.memberId}>
                  {m.fullName} ({m.memberType})
                </option>
              ))}
            </select>
          </label>
          <label>
            Branch you are at
            <select value={branchId} onChange={(e) => setBranchId(e.target.value)} required>
              {branches.map((b) => (
                <option key={b.branchId} value={b.branchId}>
                  {b.branchName} — {b.location}
                </option>
              ))}
            </select>
          </label>
          <button type="submit">Log in</button>
        </form>
      </div>
    </section>
  )
}
