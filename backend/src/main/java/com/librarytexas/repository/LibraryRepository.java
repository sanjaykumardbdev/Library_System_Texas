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

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

/**
 * THE seam for the future Oracle migration.
 *
 * The service layer only ever talks to this interface. Today it is backed by
 * {@link JsonLibraryRepository} (JSON files). When the data moves to Oracle,
 * add an Oracle implementation of this same interface (JdbcTemplate or JPA
 * against the AUTHORS / PUBLISHERS / BOOKS / BOOK_COPIES / MEMBERS /
 * LOAN_TRANSACTIONS tables in the Library_System repo) and swap the bean —
 * no service or controller code changes.
 *
 * save() inserts when the id is 0 and updates when the id already exists.
 */
public interface LibraryRepository {

    List<Author> findAllAuthors();

    Optional<Author> findAuthorById(int authorId);

    Author saveAuthor(Author author);

    List<Publisher> findAllPublishers();

    Optional<Publisher> findPublisherById(int publisherId);

    Publisher savePublisher(Publisher publisher);

    List<Branch> findAllBranches();

    Optional<Branch> findBranchById(int branchId);

    List<Member> findAllMembers();

    Optional<Member> findMemberById(int memberId);

    Member saveMember(Member member);

    List<Book> findAllBooks();

    Optional<Book> findBookById(int bookId);

    Book saveBook(Book book);

    List<BookCopy> findAllBookCopies();

    List<BookCopy> findCopiesByBookId(int bookId);

    Optional<BookCopy> findCopyById(int copyId);

    BookCopy saveBookCopy(BookCopy copy);

    /** Remove a physical copy (Phase 5: shrinking a book's copy count). */
    void deleteBookCopy(int copyId);

    List<Loan> findAllLoans();

    Optional<Loan> findLoanById(int loanId);

    Loan saveLoan(Loan loan);

    // -- seats (Phase 2) --------------------------------------------------------

    List<Seat> findAllSeats();

    Optional<Seat> findSeatById(int seatId);

    // -- seat bookings (Phase 2) ----------------------------------------------

    List<SeatBooking> findAllSeatBookings();

    Optional<SeatBooking> findSeatBookingById(int bookingId);

    SeatBooking saveSeatBooking(SeatBooking booking);

    // -- daily reports (Phase 3) -----------------------------------------

    /** All saved end-of-day reports (one per date). */
    List<DailyReport> findAllDailyReports();

    /** The saved report for one date, if it exists. */
    Optional<DailyReport> findDailyReportByDate(LocalDate date);

    /** Save a report, replacing any report already saved for that date. */
    DailyReport saveDailyReport(DailyReport report);

    // -- fines wallet (Phase 4) ------------------------------------------
    // The fines ledger: one entry per RETURNED loan with a fine above $0.
    // The file (wallets.json) is the source of truth; the live return flow
    // appends through saveWalletEntry, the test-data generator rebuilds
    // the whole file from loans.json.

    /** All wallet entries, in walletEntryId order. */
    List<WalletEntry> findAllWalletEntries();

    /** Append a wallet entry (id 0 = new, next id = max + 1). */
    WalletEntry saveWalletEntry(WalletEntry entry);
}
