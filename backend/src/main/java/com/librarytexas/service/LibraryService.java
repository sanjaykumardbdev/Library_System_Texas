package com.librarytexas.service;
import com.librarytexas.model.SeatAvailability;
import com.librarytexas.exception.NotFoundException;
import com.librarytexas.model.Author;
import com.librarytexas.model.Book;
import com.librarytexas.model.BookAvailability;
import com.librarytexas.model.BookCopy;
import com.librarytexas.model.Branch;
import com.librarytexas.model.BranchComparison;
import com.librarytexas.model.FinanceSummary;
import com.librarytexas.model.Loan;
import com.librarytexas.model.Member;
import com.librarytexas.model.MemberSummary;
import com.librarytexas.model.MemberWallet;
import com.librarytexas.model.MonthlyFinance;
import com.librarytexas.model.Publisher;
import com.librarytexas.model.Seat;
import com.librarytexas.model.SeatAvailability;
import com.librarytexas.model.SeatBooking;
import com.librarytexas.model.SuperAdminSummary;
import com.librarytexas.model.WalletEntry;
import com.librarytexas.repository.LibraryRepository;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

/**
 * Business rules. Talks only to {@link LibraryRepository}, never to files
 * or to a database, so the Oracle migration does not touch this class.
 */
@Service
public class LibraryService {

    /** v2 loan period: books are due back 7 days after issue (was 14 in v1). */
    public static final int LOAN_DAYS = 7;

    /** v2 fine: $1 per day past the due date, per overdue book. */
    public static final BigDecimal DAILY_FINE = BigDecimal.ONE;

    /** Loan renewal (Phase 5): one renewal adds 7 days, same as the loan period. */
    public static final int RENEWAL_DAYS = 7;

    /** Reading seats are booked for 2 hours; computer seats for 1 hour. */
    public static final int READING_BOOKING_HOURS = 2;
    public static final int COMPUTER_BOOKING_HOURS = 1;

    /** Computer use: at most 3 hours total per member per week (Mon-Sun). */
    public static final int COMPUTER_WEEKLY_HOURS = 3;

    private final LibraryRepository repository;

    public LibraryService(LibraryRepository repository) {
        this.repository = repository;
    }

    // -- reads -----------------------------------------------------------

    public List<Author> listAuthors() {
        return repository.findAllAuthors();
    }

    public List<Publisher> listPublishers() {
        return repository.findAllPublishers();
    }

    public List<Branch> listBranches() {
        return repository.findAllBranches();
    }

    /** The five lending branches — the Central Library hub is not one of them. */
    public List<Branch> listLendingBranches() {
        return repository.findAllBranches().stream()
                .filter(Branch::isLendingBranch)
                .collect(Collectors.toList());
    }

    public Branch getBranch(int branchId) {
        return repository.findBranchById(branchId)
                .orElseThrow(() -> new NotFoundException("Branch not found: " + branchId));
    }

    public List<Member> listMembers() {
        return repository.findAllMembers();
    }

    public Member getMember(int memberId) {
        return repository.findMemberById(memberId)
                .orElseThrow(() -> new NotFoundException("Member not found: " + memberId));
    }

    /**
     * List books. Phase 5: besides the free-text search (title / category /
     * ISBN), callers can filter by exact category and/or author id — both
     * optional, all three filters combine (AND).
     */
    public List<Book> listBooks(String search, String category, Integer authorId) {
        List<Book> books = repository.findAllBooks();
        String needle = search == null ? null : search.trim().toLowerCase();
        return books.stream()
                .filter(b -> needle == null || needle.isBlank()
                        || (b.getTitle() != null && b.getTitle().toLowerCase().contains(needle))
                        || (b.getCategory() != null && b.getCategory().toLowerCase().contains(needle))
                        || (b.getIsbn() != null && b.getIsbn().toLowerCase().contains(needle)))
                .filter(b -> category == null || category.isBlank()
                        || category.equalsIgnoreCase(b.getCategory()))
                .filter(b -> authorId == null || b.getAuthorId() == authorId)
                .toList();
    }

    public Book getBook(int bookId) {
        return repository.findBookById(bookId)
                .orElseThrow(() -> new NotFoundException("Book not found: " + bookId));
    }

    public List<BookCopy> listCopiesForBook(int bookId) {
        getBook(bookId); // 404 if the book does not exist
        return repository.findCopiesByBookId(bookId);
    }

    /** All loans, each with its fine computed as of today (or return date). */
    public List<Loan> listLoans() {
        return repository.findAllLoans().stream()
                .map(this::withFine)
                .collect(Collectors.toList());
    }

    public Loan getLoan(int loanId) {
        return withFine(repository.findLoanById(loanId)
                .orElseThrow(() -> new NotFoundException("Loan not found: " + loanId)));
    }

    /** One member's loans (newest first), each with its fine computed. */
    public List<Loan> listMemberLoans(int memberId) {
        getMember(memberId); // 404 if the member does not exist
        return repository.findAllLoans().stream()
                .filter(l -> l.getMemberId() == memberId)
                .sorted((a, b) -> Integer.compare(b.getLoanId(), a.getLoanId()))
                .map(this::withFine)
                .collect(Collectors.toList());
    }

    /**
     * Admin overview: every member, how many books they currently have
     * taken, and each of those loans with its due date and fine.
     */
    public List<MemberSummary> memberSummary() {
        List<Loan> issued = repository.findAllLoans().stream()
                .filter(l -> "ISSUED".equalsIgnoreCase(l.getStatus()))
                .toList();
        List<MemberSummary> result = new ArrayList<>();
        for (Member member : repository.findAllMembers()) {
            List<MemberSummary.SummaryLoan> loans = new ArrayList<>();
            BigDecimal totalFine = BigDecimal.ZERO;
            for (Loan loan : issued) {
                if (loan.getMemberId() != member.getMemberId()) {
                    continue;
                }
                BigDecimal fine = computeFine(loan);
                totalFine = totalFine.add(fine);
                String title = repository.findCopyById(loan.getCopyId())
                        .flatMap(c -> repository.findBookById(c.getBookId()))
                        .map(Book::getTitle)
                        .orElse("Book #" + loan.getCopyId());
                loans.add(new MemberSummary.SummaryLoan(
                        loan.getLoanId(), loan.getCopyId(), title,
                        loan.getLoanDate(), loan.getDueDate(),
                        loan.getBorrowBranchId(), fine));
            }
            result.add(new MemberSummary(member.getMemberId(), member.getFullName(),
                    loans.size(), totalFine, loans));
        }
        return result;
    }

    // -- fines -----------------------------------------------------------

    /**
     * $1 per day past the due date. For a loan still out, days are counted
     * to today; for a returned, LOST or STOLEN loan, to the return date
     * (for a lost or stolen book the fine clock stops at the lost/stolen
     * date). On time = $0.
     */
    public BigDecimal computeFine(Loan loan) {
        if (loan.getDueDate() == null) {
            return BigDecimal.ZERO;
        }
        LocalDate end = ("RETURNED".equalsIgnoreCase(loan.getStatus())
                || "LOST".equalsIgnoreCase(loan.getStatus())
                || "STOLEN".equalsIgnoreCase(loan.getStatus())) && loan.getReturnDate() != null
                ? loan.getReturnDate()
                : LocalDate.now();
        long daysOverdue = ChronoUnit.DAYS.between(loan.getDueDate(), end);
        if (daysOverdue <= 0) {
            return BigDecimal.ZERO;
        }
        return DAILY_FINE.multiply(BigDecimal.valueOf(daysOverdue));
    }

    private Loan withFine(Loan loan) {
        loan.setFine(computeFine(loan));
        return loan;
    }

    /**
     * Free-copy counts, one row per book (Phase 5). With a branch id the
     * counts are for AVAILABLE copies at that branch only; without one
     * they cover all lending branches. Derived from book-copies.json.
     */
    public List<BookAvailability> bookAvailability(Integer branchId) {
        List<BookCopy> copies = repository.findAllBookCopies();
        return repository.findAllBooks().stream()
                .map(b -> {
                    int available = (int) copies.stream()
                            .filter(c -> c.getBookId() == b.getBookId())
                            .filter(c -> "AVAILABLE".equalsIgnoreCase(c.getStatus()))
                            .filter(c -> branchId == null || c.getBranchId() == branchId)
                            .count();
                    return new BookAvailability(b.getBookId(), b.getTotalCopies(), available);
                })
                .toList();
    }

    // -- writes: books ---------------------------------------------------

    public Author addAuthor(Author author) {
        requireText(author.getAuthorName(), "authorName is required");
        return repository.saveAuthor(author);
    }

    public Publisher addPublisher(Publisher publisher) {
        requireText(publisher.getName(), "name is required");
        return repository.savePublisher(publisher);
    }

    public Member addMember(Member member) {
        requireText(member.getFullName(), "fullName is required");
        if (member.getJoinDate() == null) {
            member.setJoinDate(LocalDate.now());
        }
        if (member.getStatus() == null || member.getStatus().isBlank()) {
            member.setStatus("ACTIVE");
        }
        return repository.saveMember(member);
    }

    public Book addBook(Book book) {
        requireText(book.getTitle(), "title is required");
        repository.findAuthorById(book.getAuthorId())
                .orElseThrow(() -> new NotFoundException("Author not found: " + book.getAuthorId()));
        repository.findPublisherById(book.getPublisherId())
                .orElseThrow(() -> new NotFoundException("Publisher not found: " + book.getPublisherId()));
        if (book.getTotalCopies() <= 0) {
            book.setTotalCopies(1);
        }
        Book saved = repository.saveBook(book);
        // Create the physical copies the catalog promises (like the Oracle
        // 10_sample_data.sql copy-top-up block). New books start AVAILABLE
        // at branch 1 (Irving) until they are returned elsewhere.
        int existing = repository.findCopiesByBookId(saved.getBookId()).size();
        for (int i = existing; i < saved.getTotalCopies(); i++) {
            BookCopy copy = new BookCopy();
            copy.setBookId(saved.getBookId());
            copy.setBranchId(1);
            copy.setStatus("AVAILABLE");
            repository.saveBookCopy(copy);
        }
        return saved;
    }

    /**
     * Edit a book's details (Phase 5): title, category, author, publisher,
     * ISBN, publish year and copy count. The author and publisher must
     * exist. Raising the copy count creates new AVAILABLE copies at
     * branch 1 (Irving), same as adding a book. Lowering it removes
     * AVAILABLE copies only — never a copy that is out on loan, lost or
     * stolen — and fails with a clear message when there are not enough
     * AVAILABLE copies to remove.
     */
    public synchronized Book updateBook(int bookId, Book changes) {
        Book book = getBook(bookId);
        requireText(changes.getTitle(), "title is required");
        repository.findAuthorById(changes.getAuthorId())
                .orElseThrow(() -> new NotFoundException("Author not found: " + changes.getAuthorId()));
        repository.findPublisherById(changes.getPublisherId())
                .orElseThrow(() -> new NotFoundException("Publisher not found: " + changes.getPublisherId()));
        int newTotal = changes.getTotalCopies();
        List<BookCopy> copies = repository.findCopiesByBookId(bookId);
        int current = copies.size();
        if (newTotal < 0) {
            throw new IllegalArgumentException("totalCopies cannot be negative: " + newTotal);
        }
        if (newTotal < current) {
            int toRemove = current - newTotal;
            List<BookCopy> removable = copies.stream()
                    .filter(c -> "AVAILABLE".equalsIgnoreCase(c.getStatus()))
                    .sorted((a, b) -> Integer.compare(b.getCopyId(), a.getCopyId()))
                    .toList();
            if (removable.size() < toRemove) {
                throw new IllegalStateException("Cannot reduce copies to " + newTotal
                        + ": only " + removable.size() + " AVAILABLE copy/copies can be removed, "
                        + "the rest are out on loan, lost or stolen.");
            }
            for (int i = 0; i < toRemove; i++) {
                deleteCopy(removable.get(i).getCopyId());
            }
        }
        book.setTitle(changes.getTitle());
        book.setCategory(changes.getCategory());
        book.setAuthorId(changes.getAuthorId());
        book.setPublisherId(changes.getPublisherId());
        book.setIsbn(changes.getIsbn());
        book.setPublishYear(changes.getPublishYear());
        book.setTotalCopies(newTotal);
        Book saved = repository.saveBook(book);
        int after = repository.findCopiesByBookId(bookId).size();
        for (int i = after; i < newTotal; i++) {
            BookCopy copy = new BookCopy();
            copy.setBookId(bookId);
            copy.setBranchId(1);
            copy.setStatus("AVAILABLE");
            repository.saveBookCopy(copy);
        }
        return saved;
    }

    // -- writes: loans ---------------------------------------------------

    /**
     * Issue the first AVAILABLE copy of a book AT the given branch to a
     * member. Whole method is synchronized: two people cannot take the
     * last copy. The loan records the branch it was borrowed from and is
     * due back in 7 days.
     */
    public synchronized Loan issueBook(int memberId, int bookId, int branchId) {
        Member member = getMember(memberId);
        if (!"ACTIVE".equalsIgnoreCase(member.getStatus())) {
            throw new IllegalArgumentException("Member is not ACTIVE: " + memberId);
        }
        getBook(bookId);
        getBranch(branchId);
        BookCopy copy = repository.findCopiesByBookId(bookId).stream()
                .filter(c -> c.getBranchId() == branchId)
                .filter(c -> "AVAILABLE".equalsIgnoreCase(c.getStatus()))
                .findFirst()
                .orElseThrow(() -> new IllegalStateException(
                        "No available copy for book " + bookId + " at branch " + branchId));

        copy.setStatus("ISSUED");
        repository.saveBookCopy(copy);

        Loan loan = new Loan();
        loan.setMemberId(memberId);
        loan.setCopyId(copy.getCopyId());
        loan.setLoanDate(LocalDate.now());
        loan.setDueDate(LocalDate.now().plusDays(LOAN_DAYS));
        loan.setStatus("ISSUED");
        loan.setBorrowBranchId(branchId);
        loan.setFine(BigDecimal.ZERO);
        return repository.saveLoan(loan);
    }

    /**
     * Return a loan at any branch: the copy goes back to AVAILABLE AT the
     * return branch (its branch moves there), the loan is marked RETURNED
     * and records where it was returned. A book borrowed at branch 1 can
     * be returned at branch 2 or 3.
     *
     * Phase 4: when the return has a fine, the fine is COLLECTED at the
     * return branch, so a wallet entry is recorded in the fines ledger
     * (wallets.json) for that branch. On-time returns record nothing.
     */
    public synchronized Loan returnBook(int loanId, int returnBranchId) {
        Loan loan = repository.findLoanById(loanId)
                .orElseThrow(() -> new NotFoundException("Loan not found: " + loanId));
        if (!"ISSUED".equalsIgnoreCase(loan.getStatus())) {
            throw new IllegalStateException("Loan is not currently issued: " + loanId);
        }
        getBranch(returnBranchId);
        int bookId = repository.findCopyById(loan.getCopyId())
                .map(BookCopy::getBookId)
                .orElse(0);
        repository.findCopyById(loan.getCopyId()).ifPresent(copy -> {
            copy.setStatus("AVAILABLE");
            copy.setBranchId(returnBranchId);
            repository.saveBookCopy(copy);
        });
        loan.setReturnDate(LocalDate.now());
        loan.setReturnBranchId(returnBranchId);
        loan.setStatus("RETURNED");
        loan = repository.saveLoan(loan);
        loan = withFine(loan);
        if (loan.getFine() != null && loan.getFine().compareTo(BigDecimal.ZERO) > 0) {
            repository.saveWalletEntry(new WalletEntry(
                    0, loan.getLoanId(), loan.getCopyId(), bookId, loan.getMemberId(),
                    returnBranchId, loan.getFine(), loan.getReturnDate()));
        }
        return loan;
    }

    /**
     * Renew a loan once, for 7 extra days (Phase 5).
     *
     * THE RENEWAL RULE: a loan can be renewed exactly once, only while it
     * is still ISSUED. The new due date is 7 days after the later of the
     * current due date and today (so renewing an overdue loan gives 7 days
     * from today, renewing early extends from the due date). Renewal is
     * BLOCKED when another member is waiting for that book — "waiting"
     * means there is no AVAILABLE copy of the same book at any branch AND
     * at least one other member currently has a copy of that book issued.
     * There is no hold/waiting list yet, so that is the whole definition.
     */
    public synchronized Loan renewLoan(int loanId) {
        Loan loan = repository.findLoanById(loanId)
                .orElseThrow(() -> new NotFoundException("Loan not found: " + loanId));
        if (!"ISSUED".equalsIgnoreCase(loan.getStatus())) {
            throw new IllegalStateException("Only a loan that is still out can be renewed: " + loanId);
        }
        if (loan.isRenewed()) {
            throw new IllegalStateException("Loan " + loanId + " was already renewed once — no second renewal.");
        }
        int bookId = repository.findCopyById(loan.getCopyId())
                .map(BookCopy::getBookId)
                .orElse(0);
        int available = (int) repository.findCopiesByBookId(bookId).stream()
                .filter(c -> "AVAILABLE".equalsIgnoreCase(c.getStatus()))
                .count();
        boolean someoneWaiting = available == 0 && repository.findAllLoans().stream()
                .filter(l -> "ISSUED".equalsIgnoreCase(l.getStatus()))
                .filter(l -> l.getLoanId() != loanId)
                .filter(l -> l.getMemberId() != loan.getMemberId())
                .anyMatch(l -> repository.findCopyById(l.getCopyId())
                        .map(c -> c.getBookId() == bookId)
                        .orElse(false));
        if (someoneWaiting) {
            throw new IllegalStateException(
                    "Another member is waiting for this book — no copy is free, so this loan cannot be renewed.");
        }
        LocalDate base = loan.getDueDate().isAfter(LocalDate.now()) ? loan.getDueDate() : LocalDate.now();
        loan.setDueDate(base.plusDays(RENEWAL_DAYS));
        loan.setRenewed(true);
        return withFine(repository.saveLoan(loan));
    }

    /**
     * Mark a copy LOST. A LOST copy cannot be borrowed (issue only takes
     * AVAILABLE copies) and does not count as available. If the copy is
     * currently out on loan, that loan is closed as LOST and the fine
     * clock stops at today (the lost date). The copy keeps the branch it
     * was at — it was never returned anywhere.
     */
    public synchronized BookCopy markCopyLost(int copyId) {
        BookCopy copy = repository.findCopyById(copyId)
                .orElseThrow(() -> new NotFoundException("Copy not found: " + copyId));
        if ("LOST".equalsIgnoreCase(copy.getStatus())) {
            throw new IllegalStateException("Copy is already lost: " + copyId);
        }
        if ("STOLEN".equalsIgnoreCase(copy.getStatus())) {
            throw new IllegalStateException("Copy is already marked stolen: " + copyId);
        }
        if ("ISSUED".equalsIgnoreCase(copy.getStatus())) {
            repository.findAllLoans().stream()
                    .filter(l -> l.getCopyId() == copyId)
                    .filter(l -> "ISSUED".equalsIgnoreCase(l.getStatus()))
                    .findFirst()
                    .ifPresent(loan -> {
                        loan.setStatus("LOST");
                        loan.setReturnDate(LocalDate.now());
                        loan.setReturnBranchId(loan.getBorrowBranchId());
                        repository.saveLoan(withFine(loan));
                    });
        }
        copy.setStatus("LOST");
        copy.setLostDate(LocalDate.now());
        return repository.saveBookCopy(copy);
    }

    /**
     * Mark a copy STOLEN — distinct from LOST. A STOLEN copy cannot be
     * borrowed (issue only takes AVAILABLE copies) and does not count as
     * available. If the copy is currently out on loan, that loan is
     * closed as STOLEN and the fine clock stops at today (the stolen
     * date). The copy keeps the branch it was at — it was never returned
     * anywhere. A stolen copy's fine, if any, is accrued on the loan but
     * is NOT a collected fine, so it does not go in the wallet.
     */
    public synchronized BookCopy markCopyStolen(int copyId) {
        BookCopy copy = repository.findCopyById(copyId)
                .orElseThrow(() -> new NotFoundException("Copy not found: " + copyId));
        if ("STOLEN".equalsIgnoreCase(copy.getStatus())) {
            throw new IllegalStateException("Copy is already marked stolen: " + copyId);
        }
        if ("LOST".equalsIgnoreCase(copy.getStatus())) {
            throw new IllegalStateException("Copy is already lost: " + copyId);
        }
        if ("ISSUED".equalsIgnoreCase(copy.getStatus())) {
            repository.findAllLoans().stream()
                    .filter(l -> l.getCopyId() == copyId)
                    .filter(l -> "ISSUED".equalsIgnoreCase(l.getStatus()))
                    .findFirst()
                    .ifPresent(loan -> {
                        loan.setStatus("STOLEN");
                        loan.setReturnDate(LocalDate.now());
                        loan.setReturnBranchId(loan.getBorrowBranchId());
                        repository.saveLoan(withFine(loan));
                    });
        }
        copy.setStatus("STOLEN");
        copy.setStolenDate(LocalDate.now());
        return repository.saveBookCopy(copy);
    }

    // -- reads: finance + super admin (Phase 4) --------------------------

    /**
     * Finance summary, built from the fines ledger (wallets.json): every
     * fined return with names resolved, collections per day per branch,
     * totals per branch, totals per book, and the grand total. Nothing
     * here is stored — it is all derived from the wallet entries.
     */
    public FinanceSummary financeSummary() {
        List<WalletEntry> entries = repository.findAllWalletEntries().stream()
                .sorted((a, b) -> Integer.compare(a.getWalletEntryId(), b.getWalletEntryId()))
                .toList();

        List<FinanceSummary.WalletEntryRow> rows = entries.stream()
                .map(e -> new FinanceSummary.WalletEntryRow(
                        e.getWalletEntryId(), e.getLoanId(), e.getCopyId(), e.getBookId(),
                        bookTitle(e.getBookId()), e.getMemberId(), memberName(e.getMemberId()),
                        e.getBranchId(), branchName(e.getBranchId()),
                        e.getFineAmount(), e.getDate()))
                .toList();

        List<FinanceSummary.DailyCollection> daily = entries.stream()
                .collect(Collectors.groupingBy(e -> e.getDate() + "|" + e.getBranchId()))
                .entrySet().stream()
                .map(en -> {
                    List<WalletEntry> group = en.getValue();
                    WalletEntry first = group.get(0);
                    BigDecimal amount = group.stream()
                            .map(WalletEntry::getFineAmount)
                            .reduce(BigDecimal.ZERO, BigDecimal::add);
                    return new FinanceSummary.DailyCollection(
                            first.getDate(), first.getBranchId(), branchName(first.getBranchId()),
                            amount, group.size());
                })
                .sorted((a, b) -> {
                    int byDate = a.getDate().compareTo(b.getDate());
                    return byDate != 0 ? byDate : Integer.compare(a.getBranchId(), b.getBranchId());
                })
                .toList();

        List<FinanceSummary.BranchTotal> branchTotals = listLendingBranches().stream()
                .map(b -> {
                    List<WalletEntry> at = entries.stream()
                            .filter(e -> e.getBranchId() == b.getBranchId())
                            .toList();
                    BigDecimal total = at.stream()
                            .map(WalletEntry::getFineAmount)
                            .reduce(BigDecimal.ZERO, BigDecimal::add);
                    return new FinanceSummary.BranchTotal(
                            b.getBranchId(), b.getBranchName(), total, at.size());
                })
                .toList();

        List<FinanceSummary.BookTotal> bookTotals = entries.stream()
                .collect(Collectors.groupingBy(WalletEntry::getBookId))
                .entrySet().stream()
                .map(en -> {
                    List<WalletEntry> group = en.getValue();
                    BigDecimal total = group.stream()
                            .map(WalletEntry::getFineAmount)
                            .reduce(BigDecimal.ZERO, BigDecimal::add);
                    return new FinanceSummary.BookTotal(
                            en.getKey(), bookTitle(en.getKey()), group.size(), total);
                })
                .sorted((a, b) -> b.getTotalFine().compareTo(a.getTotalFine()))
                .toList();

        BigDecimal grandTotal = entries.stream()
                .map(WalletEntry::getFineAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return new FinanceSummary(rows, daily, branchTotals, bookTotals, grandTotal);
    }

    /**
     * Super Admin summary: for EACH lending branch, the wallet balance
     * (total fines collected there), how many copies are reported LOST
     * and how many are reported STOLEN, plus the central hub record.
     * The branch-admin view is untouched by this — it is a separate tab.
     */
    public SuperAdminSummary superAdminSummary() {
        List<WalletEntry> entries = repository.findAllWalletEntries();
        List<BookCopy> copies = repository.findAllBookCopies();

        List<SuperAdminSummary.BranchRow> rows = listLendingBranches().stream()
                .map(b -> {
                    BigDecimal wallet = entries.stream()
                            .filter(e -> e.getBranchId() == b.getBranchId())
                            .map(WalletEntry::getFineAmount)
                            .reduce(BigDecimal.ZERO, BigDecimal::add);
                    List<BookCopy> at = copies.stream()
                            .filter(c -> c.getBranchId() == b.getBranchId())
                            .toList();
                    return new SuperAdminSummary.BranchRow(
                            b.getBranchId(), b.getBranchName(), wallet,
                            (int) at.stream().filter(c -> "LOST".equalsIgnoreCase(c.getStatus())).count(),
                            (int) at.stream().filter(c -> "STOLEN".equalsIgnoreCase(c.getStatus())).count(),
                            at.size());
                })
                .toList();

        Branch central = repository.findAllBranches().stream()
                .filter(Branch::isCentralBranch)
                .findFirst()
                .orElse(null);
        BigDecimal grandTotal = rows.stream()
                .map(SuperAdminSummary.BranchRow::getWalletBalance)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        int totalLost = rows.stream().mapToInt(SuperAdminSummary.BranchRow::getLostCopies).sum();
        int totalStolen = rows.stream().mapToInt(SuperAdminSummary.BranchRow::getStolenCopies).sum();
        return new SuperAdminSummary(rows, central, grandTotal, totalLost, totalStolen);
    }

    // -- reads: Phase 5 --------------------------------------------------

    /**
     * One member's wallet: fines PAID (their wallet entries) and fines DUE
     * right now (fines accruing on loans still out, plus fines on LOST /
     * STOLEN loans — accrued, not collected). Derived; nothing is stored.
     */
    public MemberWallet memberWallet(int memberId) {
        Member member = getMember(memberId);
        List<WalletEntry> paid = repository.findAllWalletEntries().stream()
                .filter(e -> e.getMemberId() == memberId)
                .sorted((a, b) -> Integer.compare(b.getWalletEntryId(), a.getWalletEntryId()))
                .toList();
        BigDecimal finesPaid = paid.stream()
                .map(WalletEntry::getFineAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        List<MemberWallet.PaidFine> paidFines = paid.stream()
                .map(e -> new MemberWallet.PaidFine(
                        e.getWalletEntryId(), e.getLoanId(), bookTitle(e.getBookId()),
                        branchName(e.getBranchId()), e.getFineAmount(), e.getDate()))
                .toList();
        List<MemberWallet.OpenFine> openFines = repository.findAllLoans().stream()
                .filter(l -> l.getMemberId() == memberId)
                .filter(l -> "ISSUED".equalsIgnoreCase(l.getStatus())
                        || "LOST".equalsIgnoreCase(l.getStatus())
                        || "STOLEN".equalsIgnoreCase(l.getStatus()))
                .map(l -> {
                    BigDecimal fine = computeFine(l);
                    String title = repository.findCopyById(l.getCopyId())
                            .flatMap(c -> repository.findBookById(c.getBookId()))
                            .map(Book::getTitle)
                            .orElse("Book #" + l.getCopyId());
                    return new MemberWallet.OpenFine(
                            l.getLoanId(), title, l.getDueDate(), l.getStatus(), fine);
                })
                .filter(o -> o.getFine().compareTo(BigDecimal.ZERO) > 0)
                .toList();
        BigDecimal finesDue = openFines.stream()
                .map(MemberWallet.OpenFine::getFine)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return new MemberWallet(member.getMemberId(), member.getFullName(),
                finesPaid, paid.size(), finesDue, paidFines, openFines);
    }

    /**
     * Monthly finance summary: fines collected per calendar month
     * (yyyy-MM), broken down by branch — from the fines ledger.
     */
    public MonthlyFinance monthlyFinance() {
        List<WalletEntry> entries = repository.findAllWalletEntries();
        List<String> months = entries.stream()
                .map(e -> e.getDate().toString().substring(0, 7))
                .distinct()
                .sorted()
                .toList();
        List<MonthlyFinance.MonthRow> rows = months.stream()
                .map(m -> {
                    List<WalletEntry> inMonth = entries.stream()
                            .filter(e -> e.getDate().toString().startsWith(m))
                            .toList();
                    BigDecimal total = inMonth.stream()
                            .map(WalletEntry::getFineAmount)
                            .reduce(BigDecimal.ZERO, BigDecimal::add);
                    List<MonthlyFinance.BranchMonth> branches = listLendingBranches().stream()
                            .map(b -> {
                                List<WalletEntry> at = inMonth.stream()
                                        .filter(e -> e.getBranchId() == b.getBranchId())
                                        .toList();
                                BigDecimal branchTotal = at.stream()
                                        .map(WalletEntry::getFineAmount)
                                        .reduce(BigDecimal.ZERO, BigDecimal::add);
                                return new MonthlyFinance.BranchMonth(
                                        b.getBranchId(), b.getBranchName(), branchTotal, at.size());
                            })
                            .toList();
                    return new MonthlyFinance.MonthRow(m, total, inMonth.size(), branches);
                })
                .toList();
        BigDecimal grandTotal = entries.stream()
                .map(WalletEntry::getFineAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return new MonthlyFinance(rows, grandTotal);
    }

    /**
     * Super-admin branch comparison: for EACH lending branch, the 5 most
     * borrowed books and the 5 most active members (by loans borrowed at
     * that branch) — derived from loans.json. Ties break by id, so the
     * order is stable.
     */
    public BranchComparison branchComparison() {
        List<Loan> loans = repository.findAllLoans();
        List<BranchComparison.ComparisonRow> rows = listLendingBranches().stream()
                .map(b -> {
                    List<Loan> at = loans.stream()
                            .filter(l -> l.getBorrowBranchId() == b.getBranchId())
                            .toList();
                    List<BranchComparison.TopBook> topBooks = at.stream()
                            .collect(Collectors.groupingBy(
                                    l -> repository.findCopyById(l.getCopyId())
                                            .map(BookCopy::getBookId).orElse(0),
                                    Collectors.counting()))
                            .entrySet().stream()
                            .filter(en -> en.getKey() != 0)
                            .map(en -> new BranchComparison.TopBook(
                                    en.getKey(), bookTitle(en.getKey()), en.getValue().intValue()))
                            .sorted((x, y) -> {
                                int byCount = Integer.compare(y.getLoans(), x.getLoans());
                                return byCount != 0 ? byCount : Integer.compare(x.getBookId(), y.getBookId());
                            })
                            .limit(5)
                            .toList();
                    List<BranchComparison.TopMember> topMembers = at.stream()
                            .collect(Collectors.groupingBy(Loan::getMemberId, Collectors.counting()))
                            .entrySet().stream()
                            .map(en -> new BranchComparison.TopMember(
                                    en.getKey(), memberName(en.getKey()), en.getValue().intValue()))
                            .sorted((x, y) -> {
                                int byCount = Integer.compare(y.getLoans(), x.getLoans());
                                return byCount != 0 ? byCount : Integer.compare(x.getMemberId(), y.getMemberId());
                            })
                            .limit(5)
                            .toList();
                    return new BranchComparison.ComparisonRow(
                            b.getBranchId(), b.getBranchName(), at.size(), topBooks, topMembers);
                })
                .toList();
        return new BranchComparison(rows);
    }

    // -- reads: seats ----------------------------------------------------

    /** Seats, optionally filtered by branch and/or type (READING/COMPUTER). */
    public List<Seat> listSeats(Integer branchId, String type) {
        return repository.findAllSeats().stream()
                .filter(s -> branchId == null || s.getBranchId() == branchId)
                .filter(s -> type == null || type.isBlank()
                        || s.getType().equalsIgnoreCase(type))
                .collect(Collectors.toList());
    }

    /** All physical copies (Phase 6, continued): the admin member-details view resolves a loan's copy to its book title. */
    public List<BookCopy> listAllCopies() {
        return repository.findAllBookCopies();
    }

    /** One member's seat bookings (Phase 6, continued), oldest first by date/time. */
    public List<SeatBooking> listMemberSeatBookings(int memberId) {
        getMember(memberId); // 404 if the member does not exist
        return listSeatBookings(memberId, null);
    }

    /**
     * Seat availability for one branch on one date (Phase 6, continued).
     * Rule: a seat is available for the date if it has NO ACTIVE booking
     * on that date — the whole day, not one time slot.
     */
    public SeatAvailability seatAvailability(int branchId, LocalDate date) {
        Branch branch = getBranch(branchId); // 404 if the branch does not exist
        LocalDate day = date == null ? LocalDate.now() : date;
        List<Seat> atBranch = repository.findAllSeats().stream()
                .filter(s -> s.getBranchId() == branchId)
                .collect(Collectors.toList());
        java.util.Set<Integer> booked = repository.findAllSeatBookings().stream()
                .filter(b -> "ACTIVE".equalsIgnoreCase(b.getStatus()))
                .filter(b -> b.getDate().equals(day))
                .map(SeatBooking::getSeatId)
                .collect(Collectors.toSet());
        List<Integer> readingBooked = new ArrayList<>();
        List<Integer> computerBooked = new ArrayList<>();
        int readingTotal = 0;
        int computerTotal = 0;
        for (Seat seat : atBranch) {
            boolean isComputer = "COMPUTER".equalsIgnoreCase(seat.getType());
            if (isComputer) {
                computerTotal++;
                if (booked.contains(seat.getSeatId())) {
                    computerBooked.add(seat.getSeatId());
                }
            } else {
                readingTotal++;
                if (booked.contains(seat.getSeatId())) {
                    readingBooked.add(seat.getSeatId());
                }
            }
        }
        return new SeatAvailability(branch.getBranchId(), branch.getBranchName(), day,
                readingTotal, readingTotal - readingBooked.size(),
                computerTotal, computerTotal - computerBooked.size(),
                readingBooked, computerBooked);
    }

    /** Seat bookings, optionally filtered by member and/or branch. */
    public List<SeatBooking> listSeatBookings(Integer memberId, Integer branchId) {
        return repository.findAllSeatBookings().stream()
                .filter(b -> memberId == null || b.getMemberId() == memberId)
                .filter(b -> branchId == null || b.getBranchId() == branchId)
                .sorted((a, b) -> {
                    int byDate = a.getDate().compareTo(b.getDate());
                    return byDate != 0 ? byDate : a.getStartTime().compareTo(b.getStartTime());
                })
                .collect(Collectors.toList());
    }

    /** Is this seat free at this date/time (no overlapping ACTIVE booking)? */
    public boolean isSeatFree(int seatId, LocalDate date, int startMinutes, int durationHours) {
        int endMinutes = startMinutes + durationHours * 60;
        return repository.findAllSeatBookings().stream()
                .filter(b -> "ACTIVE".equalsIgnoreCase(b.getStatus()))
                .filter(b -> b.getSeatId() == seatId)
                .filter(b -> b.getDate().equals(date))
                .noneMatch(b -> {
                    int otherStart = toMinutes(b.getStartTime());
                    int otherEnd = otherStart + b.getDurationHours() * 60;
                    return startMinutes < otherEnd && otherStart < endMinutes;
                });
    }

    /** Computer hours a member already has booked in the Mon-Sun week of a date. */
    public int computerHoursBookedInWeek(int memberId, LocalDate date) {
        LocalDate monday = date.with(DayOfWeek.MONDAY);
        LocalDate sunday = monday.plusDays(6);
        return repository.findAllSeatBookings().stream()
                .filter(b -> "ACTIVE".equalsIgnoreCase(b.getStatus()))
                .filter(b -> b.getMemberId() == memberId)
                .filter(b -> !b.getDate().isBefore(monday) && !b.getDate().isAfter(sunday))
                .filter(b -> {
                    Seat seat = repository.findSeatById(b.getSeatId()).orElse(null);
                    return seat != null && "COMPUTER".equalsIgnoreCase(seat.getType());
                })
                .mapToInt(SeatBooking::getDurationHours)
                .sum();
    }

    // -- writes: seat bookings ------------------------------------------

    /**
     * Book a seat. Reading = 2 hours, computer = 1 hour. Computer use is
     * capped at 3 hours total per member per week (Mon-Sun). A seat cannot
     * be double-booked for overlapping times on the same date.
     * Phase 6: a slot whose start is at or before the current moment can
     * never be booked — for today's date the start time must be later
     * than the current time (server local time). Past dates stay blocked.
     */
    public synchronized SeatBooking bookSeat(int memberId, int seatId,
                                            LocalDate date, String startTime) {
        getMember(memberId);
        Seat seat = repository.findSeatById(seatId)
                .orElseThrow(() -> new NotFoundException("Seat not found: " + seatId));
        if (date == null) {
            throw new IllegalArgumentException("date is required");
        }
        if (date.isBefore(LocalDate.now())) {
            throw new IllegalArgumentException("Cannot book a seat in the past: " + date);
        }
        int startMinutes = toMinutes(requireTime(startTime));
        if (date.equals(LocalDate.now())) {
            int nowMinutes = LocalTime.now().getHour() * 60 + LocalTime.now().getMinute();
            if (startMinutes <= nowMinutes) {
                throw new IllegalArgumentException("Cannot book a seat in the past: "
                        + date + " " + startTime + " has already passed");
            }
        }
        int duration = "COMPUTER".equalsIgnoreCase(seat.getType())
                ? COMPUTER_BOOKING_HOURS
                : READING_BOOKING_HOURS;

        if (!isSeatFree(seatId, date, startMinutes, duration)) {
            throw new IllegalStateException("Seat " + seat.getLabel()
                    + " is already booked at that time on " + date);
        }
        if ("COMPUTER".equalsIgnoreCase(seat.getType())) {
            int already = computerHoursBookedInWeek(memberId, date);
            if (already + duration > COMPUTER_WEEKLY_HOURS) {
                throw new IllegalStateException("Computer limit: 3 hours per week. "
                        + "Member already has " + already + " hour(s) booked that week.");
            }
        }

        SeatBooking booking = new SeatBooking();
        booking.setMemberId(memberId);
        booking.setSeatId(seatId);
        booking.setBranchId(seat.getBranchId());
        booking.setDate(date);
        booking.setStartTime(startTime);
        booking.setDurationHours(duration);
        booking.setStatus("ACTIVE");
        return repository.saveSeatBooking(booking);
    }

    /** Cancel a seat booking (frees the seat for that time). */
    public synchronized SeatBooking cancelSeatBooking(int bookingId) {
        SeatBooking booking = repository.findSeatBookingById(bookingId)
                .orElseThrow(() -> new NotFoundException("Seat booking not found: " + bookingId));
        if (!"ACTIVE".equalsIgnoreCase(booking.getStatus())) {
            throw new IllegalStateException("Seat booking is not currently active: " + bookingId);
        }
        booking.setStatus("CANCELLED");
        return repository.saveSeatBooking(booking);
    }

    // -- helpers ---------------------------------------------------------

    /** Remove one physical copy (Phase 5: shrinking a book's copy count). */
    private void deleteCopy(int copyId) {
        repository.deleteBookCopy(copyId);
    }

    private static String requireTime(String value) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException("startTime is required (HH:mm)");
        }
        return value.trim();
    }

    private String memberName(int memberId) {
        return repository.findMemberById(memberId)
                .map(Member::getFullName)
                .orElse("Member #" + memberId);
    }

    private String bookTitle(int bookId) {
        return repository.findBookById(bookId)
                .map(Book::getTitle)
                .orElse("Book #" + bookId);
    }

    private String branchName(int branchId) {
        return repository.findBranchById(branchId)
                .map(Branch::getBranchName)
                .orElse("Branch #" + branchId);
    }

    /** "HH:mm" -> minutes since midnight. */
    static int toMinutes(String hhmm) {
        String[] parts = hhmm.split(":");
        if (parts.length != 2) {
            throw new IllegalArgumentException("startTime must be HH:mm, got: " + hhmm);
        }
        int hours = Integer.parseInt(parts[0]);
        int minutes = Integer.parseInt(parts[1]);
        if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
            throw new IllegalArgumentException("startTime must be HH:mm, got: " + hhmm);
        }
        return hours * 60 + minutes;
    }

    private static void requireText(String value, String message) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException(message);
        }
    }
}
