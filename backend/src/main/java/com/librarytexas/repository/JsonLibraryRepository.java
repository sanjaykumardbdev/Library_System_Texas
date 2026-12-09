package com.librarytexas.repository;

import com.librarytexas.model.Author;
import com.librarytexas.model.Book;
import com.librarytexas.model.BookCopy;
import com.librarytexas.model.Branch;
import com.librarytexas.model.DailyReport;
import com.librarytexas.model.Loan;
import com.librarytexas.model.Member;
import com.librarytexas.model.Publisher;
import com.librarytexas.model.Seat;
import com.librarytexas.model.SeatBooking;
import com.librarytexas.model.WalletEntry;
import com.librarytexas.store.JsonFileStore;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.function.BiConsumer;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * JSON-file implementation of {@link LibraryRepository}.
 * One file per table, in {@code backend/data/}.
 */
@Repository
public class JsonLibraryRepository implements LibraryRepository {

    private final JsonFileStore store;

    public JsonLibraryRepository(JsonFileStore store) {
        this.store = store;
    }

    // -- generic helpers -------------------------------------------------

    private <T> List<T> load(String file, Class<T> type) {
        return store.readAll(file, type);
    }

    private <T> T save(String file, Class<T> type, T row,
                       Function<T, Integer> getId, BiConsumer<T, Integer> setId) {
        List<T> rows = load(file, type);
        int id = getId.apply(row);
        if (id == 0) {
            id = rows.stream().mapToInt(getId::apply).max().orElse(0) + 1;
            setId.accept(row, id);
            rows.add(row);
        } else {
            int existing = id;
            rows.removeIf(r -> getId.apply(r) == existing);
            rows.add(row);
        }
        store.writeAll(file, rows);
        return row;
    }

    private <T> Optional<T> findById(String file, Class<T> type, int id,
                                     Function<T, Integer> getId) {
        return load(file, type).stream()
                .filter(r -> getId.apply(r) == id)
                .findFirst();
    }

    // -- authors ---------------------------------------------------------

    @Override
    public List<Author> findAllAuthors() {
        return load("authors.json", Author.class);
    }

    @Override
    public Optional<Author> findAuthorById(int authorId) {
        return findById("authors.json", Author.class, authorId, Author::getAuthorId);
    }

    @Override
    public Author saveAuthor(Author author) {
        return save("authors.json", Author.class, author,
                Author::getAuthorId, Author::setAuthorId);
    }

    // -- publishers ------------------------------------------------------

    @Override
    public List<Publisher> findAllPublishers() {
        return load("publishers.json", Publisher.class);
    }

    @Override
    public Optional<Publisher> findPublisherById(int publisherId) {
        return findById("publishers.json", Publisher.class, publisherId, Publisher::getPublisherId);
    }

    @Override
    public Publisher savePublisher(Publisher publisher) {
        return save("publishers.json", Publisher.class, publisher,
                Publisher::getPublisherId, Publisher::setPublisherId);
    }

    // -- branches (read-only in v1; seeded from the Oracle sample data) ---

    @Override
    public List<Branch> findAllBranches() {
        return load("branches.json", Branch.class);
    }

    @Override
    public Optional<Branch> findBranchById(int branchId) {
        return findById("branches.json", Branch.class, branchId, Branch::getBranchId);
    }

    // -- members ---------------------------------------------------------

    @Override
    public List<Member> findAllMembers() {
        return load("members.json", Member.class);
    }

    @Override
    public Optional<Member> findMemberById(int memberId) {
        return findById("members.json", Member.class, memberId, Member::getMemberId);
    }

    @Override
    public Member saveMember(Member member) {
        return save("members.json", Member.class, member,
                Member::getMemberId, Member::setMemberId);
    }

    // -- books -----------------------------------------------------------

    @Override
    public List<Book> findAllBooks() {
        return load("books.json", Book.class);
    }

    @Override
    public Optional<Book> findBookById(int bookId) {
        return findById("books.json", Book.class, bookId, Book::getBookId);
    }

    @Override
    public Book saveBook(Book book) {
        return save("books.json", Book.class, book,
                Book::getBookId, Book::setBookId);
    }

    // -- book copies -----------------------------------------------------

    @Override
    public List<BookCopy> findAllBookCopies() {
        return load("book-copies.json", BookCopy.class);
    }

    @Override
    public List<BookCopy> findCopiesByBookId(int bookId) {
        return load("book-copies.json", BookCopy.class).stream()
                .filter(c -> c.getBookId() == bookId)
                .collect(Collectors.toList());
    }

    @Override
    public Optional<BookCopy> findCopyById(int copyId) {
        return findById("book-copies.json", BookCopy.class, copyId, BookCopy::getCopyId);
    }

    @Override
    public BookCopy saveBookCopy(BookCopy copy) {
        return save("book-copies.json", BookCopy.class, copy,
                BookCopy::getCopyId, BookCopy::setCopyId);
    }

    @Override
    public void deleteBookCopy(int copyId) {
        List<BookCopy> rows = load("book-copies.json", BookCopy.class);
        rows.removeIf(c -> c.getCopyId() == copyId);
        store.writeAll("book-copies.json", rows);
    }

    // -- loans -----------------------------------------------------------

    @Override
    public List<Loan> findAllLoans() {
        return load("loans.json", Loan.class);
    }

    @Override
    public Optional<Loan> findLoanById(int loanId) {
        return findById("loans.json", Loan.class, loanId, Loan::getLoanId);
    }

    @Override
    public Loan saveLoan(Loan loan) {
        return save("loans.json", Loan.class, loan,
                Loan::getLoanId, Loan::setLoanId);
    }

    // -- seats (v2; read-only, seeded in seats.json) ----------------------

    @Override
    public List<Seat> findAllSeats() {
        return load("seats.json", Seat.class);
    }

    @Override
    public Optional<Seat> findSeatById(int seatId) {
        return findById("seats.json", Seat.class, seatId, Seat::getSeatId);
    }

    // -- seat bookings (Phase 2) ----------------------------------------------

    @Override
    public List<SeatBooking> findAllSeatBookings() {
        return load("seat-bookings.json", SeatBooking.class);
    }

    @Override
    public Optional<SeatBooking> findSeatBookingById(int bookingId) {
        return findById("seat-bookings.json", SeatBooking.class, bookingId,
                SeatBooking::getBookingId);
    }

    @Override
    public SeatBooking saveSeatBooking(SeatBooking booking) {
        return save("seat-bookings.json", SeatBooking.class, booking,
                SeatBooking::getBookingId, SeatBooking::setBookingId);
    }

    // -- daily reports (Phase 3) -----------------------------------------
    // A report's id is its date, not an int, so it does not use the
    // generic save() helper above: upsert by date, kept sorted by date.

    @Override
    public List<DailyReport> findAllDailyReports() {
        return load("daily-reports.json", DailyReport.class);
    }

    @Override
    public Optional<DailyReport> findDailyReportByDate(LocalDate date) {
        return load("daily-reports.json", DailyReport.class).stream()
                .filter(r -> r.getDate().equals(date))
                .findFirst();
    }

    @Override
    public DailyReport saveDailyReport(DailyReport report) {
        List<DailyReport> rows = load("daily-reports.json", DailyReport.class);
        rows.removeIf(r -> r.getDate().equals(report.getDate()));
        rows.add(report);
        rows.sort(Comparator.comparing(DailyReport::getDate));
        store.writeAll("daily-reports.json", rows);
        return report;
    }

    // -- fines wallet (Phase 4) ------------------------------------------
    // Generic save() works here: walletEntryId 0 = new entry, next id is
    // max + 1, and entries stay in id order because ids only grow.

    @Override
    public List<WalletEntry> findAllWalletEntries() {
        return load("wallets.json", WalletEntry.class);
    }

    @Override
    public WalletEntry saveWalletEntry(WalletEntry entry) {
        return save("wallets.json", WalletEntry.class, entry,
                WalletEntry::getWalletEntryId, WalletEntry::setWalletEntryId);
    }
}
