import { useEffect, useState } from 'react'
import { api } from '../api.js'

export default function AuthorsPage() {
  const [authors, setAuthors] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState({ authorName: '', country: '' })

  async function load() {
    setLoading(true)
    setError('')
    try {
      setAuthors(await api.listAuthors())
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
      const saved = await api.addAuthor(form)
      setNotice(`Added author “${saved.authorName}” (#${saved.authorId}).`)
      setForm({ authorName: '', country: '' })
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <section>
      <h2>Authors ({authors.length})</h2>
      {error && <p className="error">{error}</p>}
      {notice && <p className="notice">{notice}</p>}
      {loading ? (
        <p>Loading authors…</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Name</th>
              <th>Country</th>
            </tr>
          </thead>
          <tbody>
            {authors.map((a) => (
              <tr key={a.authorId}>
                <td>{a.authorId}</td>
                <td>{a.authorName}</td>
                <td>{a.country}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <form className="panel" onSubmit={onAdd}>
        <h3>Add an author</h3>
        <label>
          Name
          <input
            value={form.authorName}
            onChange={(e) => setForm({ ...form, authorName: e.target.value })}
            required
          />
        </label>
        <label>
          Country
          <input value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} />
        </label>
        <button type="submit">Add author</button>
      </form>
    </section>
  )
}
