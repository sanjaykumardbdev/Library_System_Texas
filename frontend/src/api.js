// Tiny wrapper around fetch() for the Spring Boot backend.
// In dev, Vite proxies /api to http://localhost:8080 (see vite.config.js).

async function request(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  })
  const text = await res.text()
  let body = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = text
  }
  if (!res.ok) {
    const message = body && body.message ? body.message : `Request failed (${res.status})`
    throw new Error(message)
  }
  return body
}

export const api = {
  health: () => request('/api/health'),
  listBranches: () => request('/api/branches'),
  // Phase 6 (continued): seats free at one branch on one date (whole-day
  // rule — a seat counts as free if it has no ACTIVE booking that date).
  getBranchSeatAvailability: (branchId, date) =>
    request(`/api/branches/${branchId}/seat-availability?date=${encodeURIComponent(date)}`),
  // Phase 6 (continued): all physical copies (loan copy -> book title).
  listCopies: () => request('/api/copies'),
  // Phase 5: search (free text) + exact category + author id, all optional.
  listBooks: (search, category, authorId) => {
    const q = new URLSearchParams()
    if (search) q.set('search', search)
    if (category) q.set('category', category)
    if (authorId) q.set('authorId', authorId)
    const s = q.toString()
    return request('/api/books' + (s ? `?${s}` : ''))
  },
  getBook: (id) => request(`/api/books/${id}`),
  // Copies of one book (renamed from the duplicate listCopies key — the
  // later duplicate used to win and broke api.listCopies() with no arg).
  listCopiesForBook: (bookId) => request(`/api/books/${bookId}/copies`),
  addBook: (book) => request('/api/books', { method: 'POST', body: JSON.stringify(book) }),
  // Phase 5: edit a book's details (title, category, author, publisher, copies).
  updateBook: (id, book) =>
    request(`/api/books/${id}`, { method: 'PUT', body: JSON.stringify(book) }),
  // Phase 5: free-copy counts per book; branchId limits it to that branch.
  bookAvailability: (branchId) =>
    request('/api/books/availability' + (branchId ? `?branchId=${branchId}` : '')),
  listAuthors: () => request('/api/authors'),
  addAuthor: (author) => request('/api/authors', { method: 'POST', body: JSON.stringify(author) }),
  listPublishers: () => request('/api/publishers'),
  addPublisher: (publisher) =>
    request('/api/publishers', { method: 'POST', body: JSON.stringify(publisher) }),
  listMembers: () => request('/api/members'),
  addMember: (member) => request('/api/members', { method: 'POST', body: JSON.stringify(member) }),
  listMemberLoans: (memberId) => request(`/api/members/${memberId}/loans`),
  // Phase 5: one member's wallet — fines paid and fines currently due.
  getMemberWallet: (memberId) => request(`/api/members/${memberId}/wallet`),
  // Phase 6 (continued): one member's seat bookings, oldest first.
  listMemberSeatBookings: (memberId) => request(`/api/members/${memberId}/seat-bookings`),
  listLoans: () => request('/api/loans'),
  issueBook: (memberId, bookId, branchId) =>
    request('/api/loans/issue', {
      method: 'POST',
      body: JSON.stringify({ memberId, bookId, branchId }),
    }),
  returnBook: (loanId, returnBranchId) =>
    request(`/api/loans/${loanId}/return`, {
      method: 'POST',
      body: JSON.stringify({ returnBranchId }),
    }),
  // Phase 5: renew a loan once, for 7 extra days (fails if already
  // renewed, or when another member is waiting for the book).
  renewLoan: (loanId) => request(`/api/loans/${loanId}/renew`, { method: 'POST' }),
  memberSummary: () => request('/api/admin/member-summary'),
  listDailyReports: () => request('/api/admin/daily-reports'),
  // Phase 5: one day's totals per saved report (borrowed-vs-returned chart).
  getDailyTotals: () => request('/api/admin/daily-reports/totals'),
  getDailyReport: (date) => request(`/api/admin/daily-report?date=${encodeURIComponent(date)}`),
  runDailyReport: (date) =>
    request('/api/admin/daily-report/run', {
      method: 'POST',
      body: JSON.stringify(date ? { date } : {}),
    }),
  markCopyLost: (copyId) => request(`/api/copies/${copyId}/lost`, { method: 'POST' }),
  markCopyStolen: (copyId) => request(`/api/copies/${copyId}/stolen`, { method: 'POST' }),
  // Phase 6: admin login — checked on the server (POST /api/admin/login).
  // Wrong username or password comes back 401 with a message.
  adminLogin: (username, password) =>
    request('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  getFinance: () => request('/api/admin/finance'),
  getSuperAdmin: () => request('/api/admin/super-admin'),
  // Phase 5: monthly collections by branch; per-branch top books/members.
  getMonthlyFinance: () => request('/api/admin/finance/monthly'),
  getBranchComparison: () => request('/api/admin/super-admin/comparison'),
  listSeats: (branchId, type) => {
    const q = new URLSearchParams()
    if (branchId) q.set('branchId', branchId)
    if (type) q.set('type', type)
    const s = q.toString()
    return request('/api/seats' + (s ? `?${s}` : ''))
  },
  listSeatBookings: (memberId, branchId) => {
    const q = new URLSearchParams()
    if (memberId) q.set('memberId', memberId)
    if (branchId) q.set('branchId', branchId)
    const s = q.toString()
    return request('/api/seat-bookings' + (s ? `?${s}` : ''))
  },
  bookSeat: (memberId, seatId, date, startTime) =>
    request('/api/seat-bookings', {
      method: 'POST',
      body: JSON.stringify({ memberId, seatId, date, startTime }),
    }),
  cancelSeatBooking: (bookingId) =>
    request(`/api/seat-bookings/${bookingId}/cancel`, { method: 'POST' }),
}
