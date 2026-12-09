import { useState } from 'react'
import { api } from '../api.js'

// Login screen (Phase 2 + Phase 6): two ways in.
//   Member — pick your member name and the branch you are at, then Log in.
//   No password. The branch you pick becomes your current branch.
//   Admin — username + password (default admin / admin123). The password
//   is checked by the backend (POST /api/admin/login); a wrong password
//   shows an error and opens nothing. Only an admin login sees the Admin
//   Overview tab — members never see it.
export default function LoginPage({ members, branches, onLogin, onAdminLogin }) {
  const [mode, setMode] = useState('member')
  const [memberId, setMemberId] = useState(members[0]?.memberId ?? '')
  const [branchId, setBranchId] = useState(branches[0]?.branchId ?? '')
  const [adminUsername, setAdminUsername] = useState('admin')
  const [adminPassword, setAdminPassword] = useState('')
  const [adminError, setAdminError] = useState('')
  const [adminBusy, setAdminBusy] = useState(false)

  function onMemberSubmit(e) {
    e.preventDefault()
    const member = members.find((m) => m.memberId === Number(memberId))
    const branch = branches.find((b) => b.branchId === Number(branchId))
    if (member && branch) onLogin(member, branch)
  }

  async function onAdminSubmit(e) {
    e.preventDefault()
    setAdminError('')
    setAdminBusy(true)
    try {
      const res = await api.adminLogin(adminUsername.trim(), adminPassword)
      onAdminLogin(res.username || adminUsername.trim())
    } catch (err) {
      setAdminError(err.message || 'Wrong admin username or password.')
    } finally {
      setAdminBusy(false)
    }
  }

  return (
    <section className="login">
      <div className="panel login-card">
        <h2>Log in to your library</h2>
        <div className="row" role="tablist" aria-label="Login type">
          <button
            type="button"
            className={mode === 'member' ? 'tab active' : 'tab'}
            onClick={() => setMode('member')}
          >
            Member
          </button>
          <button
            type="button"
            className={mode === 'admin' ? 'tab active' : 'tab'}
            onClick={() => setMode('admin')}
          >
            Admin
          </button>
        </div>

        {mode === 'member' ? (
          <>
            <p className="hint">
              Pick your name and the branch you are at. No password yet — that comes later.
            </p>
            <form onSubmit={onMemberSubmit}>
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
          </>
        ) : (
          <>
            <p className="hint">
              Admins only. The Admin Overview (members, finance, super admin) opens only
              after this login — members never see it.
            </p>
            {adminError && <p className="error">{adminError}</p>}
            <form onSubmit={onAdminSubmit}>
              <label>
                Admin username
                <input
                  value={adminUsername}
                  onChange={(e) => setAdminUsername(e.target.value)}
                  autoComplete="username"
                  required
                />
              </label>
              <label>
                Admin password
                <input
                  type="password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
              </label>
              <button type="submit" disabled={adminBusy}>
                {adminBusy ? 'Checking…' : 'Log in as admin'}
              </button>
            </form>
          </>
        )}
      </div>
    </section>
  )
}
