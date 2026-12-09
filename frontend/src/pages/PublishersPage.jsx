import { useEffect, useState } from 'react'
import { api } from '../api.js'

export default function PublishersPage() {
  const [publishers, setPublishers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState({ name: '', location: '' })

  async function load() {
    setLoading(true)
    setError('')
    try {
      setPublishers(await api.listPublishers())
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
      const saved = await api.addPublisher(form)
      setNotice(`Added publisher “${saved.name}” (#${saved.publisherId}).`)
      setForm({ name: '', location: '' })
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <section>
      <h2>Publishers ({publishers.length})</h2>
      {error && <p className="error">{error}</p>}
      {notice && <p className="notice">{notice}</p>}
      {loading ? (
        <p>Loading publishers…</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Name</th>
              <th>Location</th>
            </tr>
          </thead>
          <tbody>
            {publishers.map((p) => (
              <tr key={p.publisherId}>
                <td>{p.publisherId}</td>
                <td>{p.name}</td>
                <td>{p.location}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <form className="panel" onSubmit={onAdd}>
        <h3>Add a publisher</h3>
        <label>
          Name
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </label>
        <label>
          Location
          <input
            value={form.location}
            onChange={(e) => setForm({ ...form, location: e.target.value })}
          />
        </label>
        <button type="submit">Add publisher</button>
      </form>
    </section>
  )
}
