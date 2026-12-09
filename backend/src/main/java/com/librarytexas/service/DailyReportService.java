package com.librarytexas.service;

import com.librarytexas.model.Book;
import com.librarytexas.model.BookCopy;
import com.librarytexas.model.Branch;
import com.librarytexas.model.DailyReport;
import com.librarytexas.model.DailyTotal;
import com.librarytexas.model.Loan;
import com.librarytexas.model.Member;
import com.librarytexas.model.Seat;
import com.librarytexas.model.SeatBooking;
import com.librarytexas.repository.LibraryRepository;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

/**
 * End-of-day reports. Builds one report per date from the repository data
 * and saves it to {@code backend/data/daily-reports.json} (one record per
 * date, upsert by date). Report-only: this service never changes a loan,
 * a copy or a booking — it only reads.
 *
 * The report shape is shared with {@code tools/generate-test-transactions.mjs},
 * which generates the backfilled days in exactly this shape, so the admin
 * End of Day page shows both the generated history and the live days the
 * same way.
 */
@Service
public class DailyReportService {

    private final LibraryRepository repository;
    private final LibraryService library;

    public DailyReportService(LibraryRepository repository, LibraryService library) {
        this.repository = repository;
        this.library = library;
    }

    /** Build the report for a date (not saved). */
    public DailyReport generateForDate(LocalDate date) {
        List<Loan> loans = repository.findAllLoans();
        List<BookCopy> copies = repository.findAllBookCopies();
        List<SeatBooking> bookings = repository.findAllSeatBookings();
        List<Member> members = repository.findAllMembers();
        List<Branch> branches = repository.findAllBranches();
        Map<Integer, Seat> seatsById = repository.findAllSeats().stream()
                .collect(Collectors.toMap(Seat::getSeatId, s -> s));

        // (1) Today's returns: which member returned which book to which branch.
        List<DailyReport.ReturnEntry> returns = loans.stream()
                .filter(l -> "RETURNED".equalsIgnoreCase(l.getStatus()))
                .filter(l -> date.equals(l.getReturnDate()))
                .sorted(Comparator.comparingInt(Loan::getLoanId))
                .map(l -> new DailyReport.ReturnEntry(
                        l.getLoanId(), l.getMemberId(), memberName(l.getMemberId()),
                        bookTitle(l.getCopyId()), l.getCopyId(),
                        l.getBorrowBranchId(), branchName(l.getBorrowBranchId()),
                        l.getReturnBranchId(), branchName(l.getReturnBranchId()),
                        l.getLoanDate(), l.getDueDate(), l.getReturnDate(),
                        library.computeFine(l)))
                .toList();

        // Copies lost today, with the member/loan when the copy was out.
        List<DailyReport.LostEntry> lost = copies.stream()
                .filter(c -> date.equals(c.getLostDate()))
                .sorted(Comparator.comparingInt(BookCopy::getCopyId))
                .map(c -> {
                    Loan loan = loans.stream()
                            .filter(l -> l.getCopyId() == c.getCopyId()
                                    && "LOST".equalsIgnoreCase(l.getStatus()))
                            .findFirst()
                            .orElse(null);
                    return new DailyReport.LostEntry(
                            c.getCopyId(), bookTitle(c.getBookId()), c.getBranchId(),
                            branchName(c.getBranchId()),
                            loan != null ? loan.getMemberId() : null,
                            loan != null ? memberName(loan.getMemberId()) : null,
                            loan != null ? loan.getLoanId() : null,
                            c.getLostDate(),
                            loan != null ? library.computeFine(loan) : BigDecimal.ZERO);
                })
                .toList();

        // (2) Total collections at each branch (end-of-day snapshot).
        // Lending branches only — the Central Library hub holds no copies,
        // so it has no row here (same as the generator's branchCollections).
        List<DailyReport.BranchCollection> branchCollections = branches.stream()
                .filter(Branch::isLendingBranch)
                .map(b -> {
                    List<BookCopy> at = copies.stream()
                            .filter(c -> c.getBranchId() == b.getBranchId())
                            .toList();
                    return new DailyReport.BranchCollection(
                            b.getBranchId(), b.getBranchName(), at.size(),
                            (int) at.stream().filter(c -> "AVAILABLE".equalsIgnoreCase(c.getStatus())).count(),
                            (int) at.stream().filter(c -> "ISSUED".equalsIgnoreCase(c.getStatus())).count(),
                            (int) at.stream().filter(c -> "LOST".equalsIgnoreCase(c.getStatus())).count());
                })
                .toList();

        // (3) Member usage for the day: every member appears, even with zeros.
        List<DailyReport.MemberUsage> memberUsage = members.stream()
                .map(m -> {
                    List<Loan> returnedToday = loans.stream()
                            .filter(l -> l.getMemberId() == m.getMemberId()
                                    && "RETURNED".equalsIgnoreCase(l.getStatus())
                                    && date.equals(l.getReturnDate()))
                            .toList();
                    List<Loan> lostToday = loans.stream()
                            .filter(l -> l.getMemberId() == m.getMemberId()
                                    && "LOST".equalsIgnoreCase(l.getStatus())
                                    && date.equals(l.getReturnDate()))
                            .toList();
                    int readingHours = bookings.stream()
                            .filter(b -> b.getMemberId() == m.getMemberId()
                                    && date.equals(b.getDate())
                                    && "ACTIVE".equalsIgnoreCase(b.getStatus()))
                            .filter(b -> isReading(b, seatsById))
                            .mapToInt(SeatBooking::getDurationHours)
                            .sum();
                    int computerHours = bookings.stream()
                            .filter(b -> b.getMemberId() == m.getMemberId()
                                    && date.equals(b.getDate())
                                    && "ACTIVE".equalsIgnoreCase(b.getStatus()))
                            .filter(b -> !isReading(b, seatsById))
                            .mapToInt(SeatBooking::getDurationHours)
                            .sum();
                    BigDecimal fines = sumFines(returnedToday).add(sumFines(lostToday));
                    return new DailyReport.MemberUsage(
                            m.getMemberId(), m.getFullName(), m.getMemberType(),
                            (int) loans.stream()
                                    .filter(l -> l.getMemberId() == m.getMemberId()
                                            && date.equals(l.getLoanDate()))
                                    .count(),
                            returnedToday.size(), readingHours, computerHours, fines);
                })
                .toList();

        DailyReport.Totals totals = new DailyReport.Totals(
                memberUsage.stream().mapToInt(DailyReport.MemberUsage::getBooksBorrowed).sum(),
                memberUsage.stream().mapToInt(DailyReport.MemberUsage::getBooksReturned).sum(),
                memberUsage.stream().map(DailyReport.MemberUsage::getFinesAccrued)
                        .reduce(BigDecimal.ZERO, BigDecimal::add),
                memberUsage.stream().mapToInt(DailyReport.MemberUsage::getReadingSeatHours).sum(),
                memberUsage.stream().mapToInt(DailyReport.MemberUsage::getComputerHours).sum(),
                lost.size());

        return new DailyReport(
                date,
                LocalDateTime.now().truncatedTo(ChronoUnit.SECONDS)
                        .format(DateTimeFormatter.ISO_LOCAL_DATE_TIME),
                returns, lost, branchCollections, memberUsage, totals);
    }

    /** Build the report for a date and save it (upsert by date). */
    public DailyReport generateAndSave(LocalDate date) {
        return repository.saveDailyReport(generateForDate(date));
    }

    /** The saved report for a date, if one exists. */
    public Optional<DailyReport> findByDate(LocalDate date) {
        return repository.findDailyReportByDate(date);
    }

    /** Saved report dates, oldest first. */
    public List<LocalDate> listDates() {
        return repository.findAllDailyReports().stream()
                .map(DailyReport::getDate)
                .sorted()
                .toList();
    }

    /** One day's totals per saved report, oldest first (Phase 5 chart). */
    public List<DailyTotal> listTotals() {
        return repository.findAllDailyReports().stream()
                .sorted(Comparator.comparing(DailyReport::getDate))
                .map(r -> new DailyTotal(r.getDate(), r.getTotals().getBooksBorrowed(),
                        r.getTotals().getBooksReturned(), r.getTotals().getFinesAccrued(),
                        r.getTotals().getReadingSeatHours(), r.getTotals().getComputerHours(),
                        r.getTotals().getCopiesLost()))
                .toList();
    }

    // -- helpers ---------------------------------------------------------

    private String memberName(int memberId) {
        return repository.findMemberById(memberId)
                .map(Member::getFullName)
                .orElse("Member #" + memberId);
    }

    private String bookTitle(int copyId) {
        return repository.findCopyById(copyId)
                .flatMap(c -> repository.findBookById(c.getBookId()))
                .map(Book::getTitle)
                .orElse("Book #" + copyId);
    }

    private String branchName(int branchId) {
        return repository.findBranchById(branchId)
                .map(Branch::getBranchName)
                .orElse("Branch #" + branchId);
    }

    private boolean isReading(SeatBooking booking, Map<Integer, Seat> seatsById) {
        Seat seat = seatsById.get(booking.getSeatId());
        return seat != null && "READING".equalsIgnoreCase(seat.getType());
    }

    private BigDecimal sumFines(List<Loan> loans) {
        return loans.stream()
                .map(library::computeFine)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
