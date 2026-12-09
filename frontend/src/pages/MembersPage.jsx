import { useEffect, useState } from 'react'
import { api } from '../api.js'

export default function MembersPage() {
  const [members, setMembers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState({ fullName: '', memberType: 'STUDENT', email: '', phone: '' })

  async function load() {
    setLoading(true)
    setError('')
    try {
      setMembers(await api.listMembers())
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  async function onAdd(e) {
    e.preventDefault()
    setError('')
    setNotice('')
    try {
      const saved = await api.addMember(form)
      setNotice(`Added member “${saved.fullName}” (#${saved.memberId}).`)
      setForm({ fullName: '', memberType: 'STUDENT', email: '', phone: '' })
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <section>
      <h2>Members ({members.length})</h2>
      {error && <p className="error">{error}</p>}
      {notice && <p className="notice">{notice}</p>}
      {loading ? (
        <p>Loading members…</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Name</th>
              <th>Type</th>
              <th>Email</th>
              <th>Phone</th>
              <th>Joined</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.memberId}>
                <td>{m.memberId}</td>
                <td>{m.fullName}</td>
                <td>{m.memberType}</td>
                <td>{m.email}</td>
                <td>{m.phone}</td>
                <td>{m.joinDate}</td>
                <td>{m.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <form className="panel" onSubmit={onAdd}>
        <h3>Add a member</h3>
        <label>
          Full name
          <input
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            required
          />
        </label>
        <label>
          Type
          <select value={form.memberType} onChange={(e) => setForm({ ...form, memberType: e.target.value })}>
            <option>STUDENT</option>
            <option>PROFESSIONAL</option>
          </select>
        </label>
        <label>
          Email
          <input
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </label>
        <label>
          Phone
          <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </label>
        <button type="submit">Add member</button>
      </form>
    </section>
  )
}
