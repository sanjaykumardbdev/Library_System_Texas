import { useEffect, useState } from 'react'
import { api } from '../api.js'

export default function BooksPage({ branches = [], currentBranch = null }) {
  const [books, setBooks] = useState([])
  const [authors, setAuthors] = useState([])
  const [publishers, setPublishers] = useState([])
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [authorId, setAuthorId] = useState('')
  const [availability, setAvailability] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [copies, setCopies] = useState(null)
  const [copiesFor, setCopiesFor] = useState('')
  const [editBook, setEditBook] = useState(null)
  const [editForm, setEditForm] = useState(null)
  const [form, setForm] = useState({
    title: '',
    category: 'FICTION',
    authorId: 1,
    publisherId: 1,
    isbn: '',
    publishYear: new Date().getFullYear(),
    totalCopies: 1,
  })
  const [issue, setIssue] = useState({ memberId: '', bookId: '', branchId: currentBranch?.branchId || 1 })

  const branchName = (id) => branches.find((b) => b.branchId === id)?.branchName || `Branch #${id}`

  const authorName = (id) => authors.find((a) => a.authorId === id)?.authorName || `#${id}`
  const publisherName = (id) => publishers.find((p) => p.publisherId === id)?.name || `#${id}`

  async function load(q, cat, auth) {
    setLoading(true)
    setError('')
    try {
      const [b, a, p, av] = await Promise.all([
        api.listBooks(q || undefined, cat || undefined, auth || undefined),
        api.listAuthors(),
        api.listPublishers(),
        api.bookAvailability(),
      ])
      setBooks(b)
      setAuthors(a)
      setPublishers(p)
      setAvailability(Object.fromEntries(av.map((r) => [r.bookId, r.availableCopies])))
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load('', '', '')
  }, [])

  async function onSearch(e) {
    e.preventDefault()
    load(search, category, authorId)
  }

  async function onAdd(e) {
    e.preventDefault()
    setError('')
    setNotice('')
    try {
      const saved = await api.addBook({
        ...form,
        authorId: Number(form.authorId),
        publisherId: Number(form.publisherId),
        publishYear: Number(form.publishYear),
        totalCopies: Number(form.totalCopies),
      })
      setNotice(`Added “${saved.title}” (book #${saved.bookId}) with ${saved.totalCopies} copy/copies.`)
      setForm({ ...form, title: '', isbn: '' })
      load(search, category, authorId)
    } catch (err) {
      setError(err.message)
    }
  }

  function startEdit(book) {
    setEditBook(book)
    setEditForm({
      title: book.title,
      category: book.category,
      authorId: book.authorId,
      publisherId: book.publisherId,
      isbn: book.isbn || '',
      publishYear: book.publishYear,
      totalCopies: book.totalCopies,
    })
  }

  async function onEditSave(e) {
    e.preventDefault()
    setError('')
    setNotice('')
    try {
      const saved = await api.updateBook(editBook.bookId, {
        ...editForm,
        authorId: Number(editForm.authorId),
        publisherId: Number(editForm.publisherId),
        publishYear: Number(editForm.publishYear),
        totalCopies: Number(editForm.totalCopies),
      })
      setNotice(`Updated “${saved.title}” (book #${saved.bookId}) — now ${saved.totalCopies} copy/copies.`)
      setEditBook(null)
      setEditForm(null)
      load(search, category, authorId)
    } catch (err) {
      setError(err.message)
    }
  }

  async function onIssue(e) {
    e.preventDefault()
    setError('')
    setNotice('')
    try {
      const loan = await api.issueBook(
        Number(issue.memberId),
        Number(issue.bookId),
        Number(issue.branchId),
      )
      setNotice(
        `Issued copy #${loan.copyId} to member #${loan.memberId} at ${branchName(loan.borrowBranchId)}. Due back ${loan.dueDate} (7 days, loan #${loan.loanId}).`,
      )
      setIssue({ memberId: '', bookId: '', branchId: issue.branchId })
    } catch (err) {
      setError(err.message)
    }
  }

  async function showCopies(book) {
    setCopiesFor(book.title)
    try {
      setCopies(await api.listCopiesForBook(book.bookId))
    } catch (err) {
      setError(err.message)
    }
  }

  async function onMarkLost(copy) {
    if (!window.confirm(`Mark copy #${copy.copyId} of “${copiesFor}” as LOST? A lost copy cannot be borrowed. If it is out on loan, that loan closes as lost and the fine clock stops today.`)) {
      return
    }
    setError('')
    setNotice('')
    try {
      const lost = await api.markCopyLost(copy.copyId)
      setNotice(`Copy #${lost.copyId} marked LOST on ${lost.lostDate}.`)
      // Refresh the copies panel from the server.
      setCopies(await api.listCopiesForBook(copy.bookId))
    } catch (err) {
      setError(err.message)
    }
  }

  async function onMarkStolen(copy) {
    if (!window.confirm(`Mark copy #${copy.copyId} of “${copiesFor}” as STOLEN? A stolen copy cannot be borrowed. If it is out on loan, that loan closes as stolen and the fine clock stops today.`)) {
      return
    }
    setError('')
    setNotice('')
    try {
      const stolen = await api.markCopyStolen(copy.copyId)
      setNotice(`Copy #${stolen.copyId} marked STOLEN on ${stolen.stolenDate}.`)
      // Refresh the copies panel from the server.
      setCopies(await api.listCopiesForBook(copy.bookId))
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <section>
      <h2>Books ({books.length})</h2>
      {error && <p className="error">{error}</p>}
      {notice && <p className="notice">{notice}</p>}

      <form className="row" onSubmit={onSearch}>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search title, category or ISBN…"
          aria-label="Search books"
        />
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
          <option value="">All categories</option>
          {['TECH', 'SCIENCE', 'FICTION', 'MATH', 'HISTORY'].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select value={authorId} onChange={(e) => setAuthorId(e.target.value)} aria-label="Author">
          <option value="">All authors</option>
          {authors.map((a) => (
            <option key={a.authorId} value={a.authorId}>
              {a.authorName}
            </option>
          ))}
        </select>
        <button type="submit">Search</button>
        <button
          type="button"
          onClick={() => {
            setSearch('')
            setCategory('')
            setAuthorId('')
            load('', '', '')
          }}
        >
          Clear
        </button>
      </form>

      {loading ? (
        <p>Loading books…</p>
      ) : (
        <table className="books-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Title</th>
              <th>Category</th>
              <th>Author</th>
              <th>Publisher</th>
              <th>ISBN</th>
              <th>Year</th>
              <th>Copies</th>
              <th>Free</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {books.map((b) => (
              <tr key={b.bookId}>
                <td>{b.bookId}</td>
                <td>{b.title}</td>
                <td>{b.category}</td>
                <td>{authorName(b.authorId)}</td>
                <td>{publisherName(b.publisherId)}</td>
                <td>{b.isbn}</td>
                <td>{b.publishYear}</td>
                <td>{b.totalCopies}</td>
                <td className={availability[b.bookId] === 0 ? 'fine' : ''}>
                  {availability[b.bookId] ?? '—'}
                </td>
                <td>
                  <button type="button" onClick={() => showCopies(b)}>
                    Copies
                  </button>{' '}
                  <button type="button" onClick={() => startEdit(b)}>
                    Edit
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {copies && (
        <div className="panel">
          <h3>Copies of “{copiesFor}”</h3>
          <p>
            {copies.filter((c) => c.status === 'AVAILABLE').length} of {copies.length} available.
          </p>
          <ul>
            {copies.map((c) => (
              <li
                key={c.copyId}
                className={c.status === 'LOST' ? 'lost' : c.status === 'STOLEN' ? 'stolen' : ''}
              >
                Copy #{c.copyId} — {branchName(c.branchId)} — {c.status}
                {c.status === 'LOST' && c.lostDate ? ` (lost ${c.lostDate})` : ''}
                {c.status === 'STOLEN' && c.stolenDate ? ` (stolen ${c.stolenDate})` : ''}
                {c.status !== 'LOST' && c.status !== 'STOLEN' && (
                  <>
                    <button type="button" onClick={() => onMarkLost(c)}>
                      Mark lost
                    </button>{' '}
                    <button type="button" onClick={() => onMarkStolen(c)}>
                      Mark stolen
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setCopies(null)}>
            Close
          </button>
        </div>
      )}

      <div className="forms">
        {editBook && editForm && (
          <form className="panel" onSubmit={onEditSave}>
            <h3>Edit book #{editBook.bookId}</h3>
            <label>
              Title
              <input
                value={editForm.title}
                onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                required
              />
            </label>
            <label>
              Category
              <select
                value={editForm.category}
                onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
              >
                {['TECH', 'SCIENCE', 'FICTION', 'MATH', 'HISTORY'].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Author
              <select
                value={editForm.authorId}
                onChange={(e) => setEditForm({ ...editForm, authorId: e.target.value })}
              >
                {authors.map((a) => (
                  <option key={a.authorId} value={a.authorId}>
                    {a.authorName}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Publisher
              <select
                value={editForm.publisherId}
                onChange={(e) => setEditForm({ ...editForm, publisherId: e.target.value })}
              >
                {publishers.map((p) => (
                  <option key={p.publisherId} value={p.publisherId}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              ISBN
              <input
                value={editForm.isbn}
                onChange={(e) => setEditForm({ ...editForm, isbn: e.target.value })}
              />
            </label>
            <label>
              Publish year
              <input
                type="number"
                value={editForm.publishYear}
                onChange={(e) => setEditForm({ ...editForm, publishYear: e.target.value })}
              />
            </label>
            <label>
              Copies
              <input
                type="number"
                min="0"
                value={editForm.totalCopies}
                onChange={(e) => setEditForm({ ...editForm, totalCopies: e.target.value })}
              />
            </label>
            <p className="hint">
              Raising the copy count adds new AVAILABLE copies at Irving. Lowering it removes
              AVAILABLE copies only — never a copy out on loan, lost or stolen.
            </p>
            <button type="submit">Save changes</button>{' '}
            <button
              type="button"
              onClick={() => {
                setEditBook(null)
                setEditForm(null)
              }}
            >
              Cancel
            </button>
          </form>
        )}

        <form className="panel" onSubmit={onAdd}>
          <h3>Add a book</h3>
          <label>
            Title
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          </label>
          <label>
            Category
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {['TECH', 'SCIENCE', 'FICTION', 'MATH', 'HISTORY'].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Author
            <select
              value={form.authorId}
              onChange={(e) => setForm({ ...form, authorId: e.target.value })}
            >
              {authors.map((a) => (
                <option key={a.authorId} value={a.authorId}>
                  {a.authorName}
                </option>
              ))}
            </select>
          </label>
          <label>
            Publisher
            <select
              value={form.publisherId}
              onChange={(e) => setForm({ ...form, publisherId: e.target.value })}
            >
              {publishers.map((p) => (
                <option key={p.publisherId} value={p.publisherId}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            ISBN
            <input value={form.isbn} onChange={(e) => setForm({ ...form, isbn: e.target.value })} />
          </label>
          <label>
            Publish year
            <input
              type="number"
              value={form.publishYear}
              onChange={(e) => setForm({ ...form, publishYear: e.target.value })}
            />
          </label>
          <label>
            Copies
            <input
              type="number"
              min="1"
              value={form.totalCopies}
              onChange={(e) => setForm({ ...form, totalCopies: e.target.value })}
            />
          </label>
          <button type="submit">Add book</button>
        </form>

        <form className="panel" onSubmit={onIssue}>
          <h3>Issue a book</h3>
          <label>
            Member #
            <input
              type="number"
              min="1"
              value={issue.memberId}
              onChange={(e) => setIssue({ ...issue, memberId: e.target.value })}
              placeholder="e.g. 1"
              required
            />
          </label>
          <label>
            Book #
            <input
              type="number"
              min="1"
              value={issue.bookId}
              onChange={(e) => setIssue({ ...issue, bookId: e.target.value })}
              placeholder="e.g. 2"
              required
            />
          </label>
          <label>
            Branch
            <select
              value={issue.branchId}
              onChange={(e) => setIssue({ ...issue, branchId: e.target.value })}
            >
              {branches.map((b) => (
                <option key={b.branchId} value={b.branchId}>
                  {b.branchName}
                </option>
              ))}
            </select>
          </label>
          <p className="hint">
            Takes the first AVAILABLE copy at that branch. Due back in 7 days; $1/day fine after that.
          </p>
          <button type="submit">Issue book</button>
        </form>
      </div>
    </section>
  )
}
