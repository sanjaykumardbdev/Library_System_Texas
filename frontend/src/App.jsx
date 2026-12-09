import { useEffect, useState } from 'react'
import BooksPage from './pages/BooksPage.jsx'
import AuthorsPage from './pages/AuthorsPage.jsx'
import PublishersPage from './pages/PublishersPage.jsx'
import MembersPage from './pages/MembersPage.jsx'
import LoansPage from './pages/LoansPage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import MemberPage from './pages/MemberPage.jsx'
import AdminOverviewPage from './pages/AdminOverviewPage.jsx'
import EndOfDayPage from './pages/EndOfDayPage.jsx'
import { api } from './api.js'

const TABS = [
  { id: 'mine', label: 'My Library' },
  { id: 'overview', label: 'Admin Overview' },
  { id: 'endofday', label: 'End of Day' },
  { id: 'books', label: 'Books' },
  { id: 'authors', label: 'Authors' },
  { id: 'publishers', label: 'Publishers' },
  { id: 'members', label: 'Members' },
  { id: 'loans', label: 'Loans' },
]

export default function App() {
  const [tab, setTab] = useState('mine')
  const [backendUp, setBackendUp] = useState(null)
  const [members, setMembers] = useState([])
  const [branches, setBranches] = useState([])
  const [session, setSession] = useState(null) // { member, branch }
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .health()
      .then(() => setBackendUp(true))
      .catch(() => setBackendUp(false))
    Promise.all([api.listMembers(), api.listBranches()])
      .then(([m, b]) => {
        setMembers(m)
        setBranches(b)
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  // Lending branches only (Phase 4): the Central Library hub (lending:
  // false) holds no copies and no seats, so it never appears in the
  // login, branch-switch, borrow/return or seat-booking dropdowns.
  // The admin pages still get the full list (Super Admin shows the hub).
  const lendingBranches = branches.filter((b) => b.lending !== false)

  function onLogin(member, branch) {
    setSession({ member, branch })
    setTab('mine')
  }

  function onSwitchBranch(branchId) {
    const branch = branches.find((b) => b.branchId === branchId)
    if (branch) setSession((s) => ({ ...s, branch }))
  }

  function onLogout() {
    setSession(null)
    setTab('mine')
  }

  return (
    <div className="app">
      <header className="header">
        <div>
          <h1>Library System Texas</h1>
          <p className="subtitle">
            Books, members and loans — stored in plain JSON files, no database. Five lending
            branches: Irving, Ranchview, MacArthur, Louise Valley, Central Park, plus the
            Central Library hub (admin only).
          </p>
        </div>
        <span className={backendUp === null ? 'badge' : backendUp ? 'badge ok' : 'badge bad'}>
          {backendUp === null
            ? 'Checking backend…'
            : backendUp
              ? 'Backend connected (localhost:8080)'
              : 'Backend unreachable — start it with backend\\run-local.ps1'}
        </span>
      </header>
      <div className="bookshelf" aria-hidden="true" />

      {loading ? (
        <p>Loading…</p>
      ) : error ? (
        <p className="error">{error}</p>
      ) : !session ? (
        <LoginPage members={members} branches={lendingBranches} onLogin={onLogin} />
      ) : (
        <>
          <p className="session">
            Logged in as <strong>{session.member.fullName}</strong> at{' '}
            <strong>{session.branch.branchName}</strong> —{' '}
            <button type="button" className="link" onClick={onLogout}>
              Log out
            </button>
          </p>
          <nav className="tabs">
            {TABS.map((t) => (
              <button key={t.id} className={tab === t.id ? 'tab active' : 'tab'} onClick={() => setTab(t.id)}>
                {t.label}
              </button>
            ))}
          </nav>

          <main>
            {tab === 'mine' && (
              <MemberPage
                member={session.member}
                branch={session.branch}
                branches={lendingBranches}
                onSwitchBranch={onSwitchBranch}
              />
            )}
            {tab === 'overview' && <AdminOverviewPage branches={branches} />}
            {tab === 'endofday' && <EndOfDayPage />}
            {tab === 'books' && <BooksPage branches={lendingBranches} currentBranch={session.branch} />}
            {tab === 'authors' && <AuthorsPage />}
            {tab === 'publishers' && <PublishersPage />}
            {tab === 'members' && <MembersPage />}
            {tab === 'loans' && <LoansPage branches={lendingBranches} currentBranch={session.branch} />}
          </main>
        </>
      )}

      <footer className="footer">
        Data lives in <code>backend/data/*.json</code> — edit a file in Notepad and refresh to see it.
        Later this same app can switch to Oracle without changing these screens.
      </footer>
    </div>
  )
}
