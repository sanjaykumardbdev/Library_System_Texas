package com.librarytexas.model;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * One end-of-day report, stored as one record per date in
 * {@code backend/data/daily-reports.json}. Built by
 * {@link com.librarytexas.service.DailyReportService} — once a day by the
 * 8:00 PM batch (EndOfDayBatch), or on demand from the admin End of Day
 * page — and also by {@code tools/generate-test-transactions.mjs} for the
 * backfilled days, in exactly this same shape (field names and nesting
 * match the generator's output, so the two are interchangeable).
 *
 * Contents: today's returns (which member returned which book to which
 * branch), the copies lost today, total collections at each branch
 * (end-of-day snapshot), member usage for the day, and totals.
 * Fines are $1 per day past the due date, counted on the day the loan
 * closed (returned or lost).
 */
public class DailyReport {
    private LocalDate date;
    private String generatedAt;
    private List<ReturnEntry> returns;
    private List<LostEntry> lost;
    private List<BranchCollection> branchCollections;
    private List<MemberUsage> memberUsage;
    private Totals totals;

    public DailyReport() {
    }

    public DailyReport(LocalDate date, String generatedAt, List<ReturnEntry> returns,
                       List<LostEntry> lost, List<BranchCollection> branchCollections,
                       List<MemberUsage> memberUsage, Totals totals) {
        this.date = date;
        this.generatedAt = generatedAt;
        this.returns = returns;
        this.lost = lost;
        this.branchCollections = branchCollections;
        this.memberUsage = memberUsage;
        this.totals = totals;
    }

    public LocalDate getDate() {
        return date;
    }

    public void setDate(LocalDate date) {
        this.date = date;
    }

    public String getGeneratedAt() {
        return generatedAt;
    }

    public void setGeneratedAt(String generatedAt) {
        this.generatedAt = generatedAt;
    }

    public List<ReturnEntry> getReturns() {
        return returns;
    }

    public void setReturns(List<ReturnEntry> returns) {
        this.returns = returns;
    }

    public List<LostEntry> getLost() {
        return lost;
    }

    public void setLost(List<LostEntry> lost) {
        this.lost = lost;
    }

    public List<BranchCollection> getBranchCollections() {
        return branchCollections;
    }

    public void setBranchCollections(List<BranchCollection> branchCollections) {
        this.branchCollections = branchCollections;
    }

    public List<MemberUsage> getMemberUsage() {
        return memberUsage;
    }

    public void setMemberUsage(List<MemberUsage> memberUsage) {
        this.memberUsage = memberUsage;
    }

    public Totals getTotals() {
        return totals;
    }

    public void setTotals(Totals totals) {
        this.totals = totals;
    }

    /** One book returned today: who, what, from where, to where, and the fine. */
    public static class ReturnEntry {
        private int loanId;
        private int memberId;
        private String memberName;
        private String bookTitle;
        private int copyId;
        private int borrowBranchId;
        private String borrowBranchName;
        private int returnBranchId;
        private String returnBranchName;
        private LocalDate loanDate;
        private LocalDate dueDate;
        private LocalDate returnDate;
        private BigDecimal fine;

        public ReturnEntry() {
        }

        public ReturnEntry(int loanId, int memberId, String memberName, String bookTitle,
                           int copyId, int borrowBranchId, String borrowBranchName,
                           int returnBranchId, String returnBranchName, LocalDate loanDate,
                           LocalDate dueDate, LocalDate returnDate, BigDecimal fine) {
            this.loanId = loanId;
            this.memberId = memberId;
            this.memberName = memberName;
            this.bookTitle = bookTitle;
            this.copyId = copyId;
            this.borrowBranchId = borrowBranchId;
            this.borrowBranchName = borrowBranchName;
            this.returnBranchId = returnBranchId;
            this.returnBranchName = returnBranchName;
            this.loanDate = loanDate;
            this.dueDate = dueDate;
            this.returnDate = returnDate;
            this.fine = fine;
        }

        public int getLoanId() {
            return loanId;
        }

        public void setLoanId(int loanId) {
            this.loanId = loanId;
        }

        public int getMemberId() {
            return memberId;
        }

        public void setMemberId(int memberId) {
            this.memberId = memberId;
        }

        public String getMemberName() {
            return memberName;
        }

        public void setMemberName(String memberName) {
            this.memberName = memberName;
        }

        public String getBookTitle() {
            return bookTitle;
        }

        public void setBookTitle(String bookTitle) {
            this.bookTitle = bookTitle;
        }

        public int getCopyId() {
            return copyId;
        }

        public void setCopyId(int copyId) {
            this.copyId = copyId;
        }

        public int getBorrowBranchId() {
            return borrowBranchId;
        }

        public void setBorrowBranchId(int borrowBranchId) {
            this.borrowBranchId = borrowBranchId;
        }

        public String getBorrowBranchName() {
            return borrowBranchName;
        }

        public void setBorrowBranchName(String borrowBranchName) {
            this.borrowBranchName = borrowBranchName;
        }

        public int getReturnBranchId() {
            return returnBranchId;
        }

        public void setReturnBranchId(int returnBranchId) {
            this.returnBranchId = returnBranchId;
        }

        public String getReturnBranchName() {
            return returnBranchName;
        }

        public void setReturnBranchName(String returnBranchName) {
            this.returnBranchName = returnBranchName;
        }

        public LocalDate getLoanDate() {
            return loanDate;
        }

        public void setLoanDate(LocalDate loanDate) {
            this.loanDate = loanDate;
        }

        public LocalDate getDueDate() {
            return dueDate;
        }

        public void setDueDate(LocalDate dueDate) {
            this.dueDate = dueDate;
        }

        public LocalDate getReturnDate() {
            return returnDate;
        }

        public void setReturnDate(LocalDate returnDate) {
            this.returnDate = returnDate;
        }

        public BigDecimal getFine() {
            return fine;
        }

        public void setFine(BigDecimal fine) {
            this.fine = fine;
        }
    }

    /** One copy marked LOST today. memberId/memberName/loanId are null when
     * the copy was AVAILABLE (not out on loan) when it was lost. */
    public static class LostEntry {
        private int copyId;
        private String bookTitle;
        private int branchId;
        private String branchName;
        private Integer memberId;
        private String memberName;
        private Integer loanId;
        private LocalDate lostDate;
        private BigDecimal fine;

        public LostEntry() {
        }

        public LostEntry(int copyId, String bookTitle, int branchId, String branchName,
                         Integer memberId, String memberName, Integer loanId,
                         LocalDate lostDate, BigDecimal fine) {
            this.copyId = copyId;
            this.bookTitle = bookTitle;
            this.branchId = branchId;
            this.branchName = branchName;
            this.memberId = memberId;
            this.memberName = memberName;
            this.loanId = loanId;
            this.lostDate = lostDate;
            this.fine = fine;
        }

        public int getCopyId() {
            return copyId;
        }

        public void setCopyId(int copyId) {
            this.copyId = copyId;
        }

        public String getBookTitle() {
            return bookTitle;
        }

        public void setBookTitle(String bookTitle) {
            this.bookTitle = bookTitle;
        }

        public int getBranchId() {
            return branchId;
        }

        public void setBranchId(int branchId) {
            this.branchId = branchId;
        }

        public String getBranchName() {
            return branchName;
        }

        public void setBranchName(String branchName) {
            this.branchName = branchName;
        }

        public Integer getMemberId() {
            return memberId;
        }

        public void setMemberId(Integer memberId) {
            this.memberId = memberId;
        }

        public String getMemberName() {
            return memberName;
        }

        public void setMemberName(String memberName) {
            this.memberName = memberName;
        }

        public Integer getLoanId() {
            return loanId;
        }

        public void setLoanId(Integer loanId) {
            this.loanId = loanId;
        }

        public LocalDate getLostDate() {
            return lostDate;
        }

        public void setLostDate(LocalDate lostDate) {
            this.lostDate = lostDate;
        }

        public BigDecimal getFine() {
            return fine;
        }

        public void setFine(BigDecimal fine) {
            this.fine = fine;
        }
    }

    /** End-of-day copy counts at one branch (total / available / issued / lost). */
    public static class BranchCollection {
        private int branchId;
        private String branchName;
        private int totalCopies;
        private int availableCopies;
        private int issuedCopies;
        private int lostCopies;

        public BranchCollection() {
        }

        public BranchCollection(int branchId, String branchName, int totalCopies,
                                int availableCopies, int issuedCopies, int lostCopies) {
            this.branchId = branchId;
            this.branchName = branchName;
            this.totalCopies = totalCopies;
            this.availableCopies = availableCopies;
            this.issuedCopies = issuedCopies;
            this.lostCopies = lostCopies;
        }

        public int getBranchId() {
            return branchId;
        }

        public void setBranchId(int branchId) {
            this.branchId = branchId;
        }

        public String getBranchName() {
            return branchName;
        }

        public void setBranchName(String branchName) {
            this.branchName = branchName;
        }

        public int getTotalCopies() {
            return totalCopies;
        }

        public void setTotalCopies(int totalCopies) {
            this.totalCopies = totalCopies;
        }

        public int getAvailableCopies() {
            return availableCopies;
        }

        public void setAvailableCopies(int availableCopies) {
            this.availableCopies = availableCopies;
        }

        public int getIssuedCopies() {
            return issuedCopies;
        }

        public void setIssuedCopies(int issuedCopies) {
            this.issuedCopies = issuedCopies;
        }

        public int getLostCopies() {
            return lostCopies;
        }

        public void setLostCopies(int lostCopies) {
            this.lostCopies = lostCopies;
        }
    }

    /** One member's usage for the day. Every member appears, every day,
     * even with all zeros. */
    public static class MemberUsage {
        private int memberId;
        private String memberName;
        private String memberType;
        private int booksBorrowed;
        private int booksReturned;
        private int readingSeatHours;
        private int computerHours;
        private BigDecimal finesAccrued;

        public MemberUsage() {
        }

        public MemberUsage(int memberId, String memberName, String memberType,
                           int booksBorrowed, int booksReturned, int readingSeatHours,
                           int computerHours, BigDecimal finesAccrued) {
            this.memberId = memberId;
            this.memberName = memberName;
            this.memberType = memberType;
            this.booksBorrowed = booksBorrowed;
            this.booksReturned = booksReturned;
            this.readingSeatHours = readingSeatHours;
            this.computerHours = computerHours;
            this.finesAccrued = finesAccrued;
        }

        public int getMemberId() {
            return memberId;
        }

        public void setMemberId(int memberId) {
            this.memberId = memberId;
        }

        public String getMemberName() {
            return memberName;
        }

        public void setMemberName(String memberName) {
            this.memberName = memberName;
        }

        public String getMemberType() {
            return memberType;
        }

        public void setMemberType(String memberType) {
            this.memberType = memberType;
        }

        public int getBooksBorrowed() {
            return booksBorrowed;
        }

        public void setBooksBorrowed(int booksBorrowed) {
            this.booksBorrowed = booksBorrowed;
        }

        public int getBooksReturned() {
            return booksReturned;
        }

        public void setBooksReturned(int booksReturned) {
            this.booksReturned = booksReturned;
        }

        public int getReadingSeatHours() {
            return readingSeatHours;
        }

        public void setReadingSeatHours(int readingSeatHours) {
            this.readingSeatHours = readingSeatHours;
        }

        public int getComputerHours() {
            return computerHours;
        }

        public void setComputerHours(int computerHours) {
            this.computerHours = computerHours;
        }

        public BigDecimal getFinesAccrued() {
            return finesAccrued;
        }

        public void setFinesAccrued(BigDecimal finesAccrued) {
            this.finesAccrued = finesAccrued;
        }
    }

    /** Day totals (sums of the member usage rows, plus copies lost). */
    public static class Totals {
        private int booksBorrowed;
        private int booksReturned;
        private BigDecimal finesAccrued;
        private int readingSeatHours;
        private int computerHours;
        private int copiesLost;

        public Totals() {
        }

        public Totals(int booksBorrowed, int booksReturned, BigDecimal finesAccrued,
                      int readingSeatHours, int computerHours, int copiesLost) {
            this.booksBorrowed = booksBorrowed;
            this.booksReturned = booksReturned;
            this.finesAccrued = finesAccrued;
            this.readingSeatHours = readingSeatHours;
            this.computerHours = computerHours;
            this.copiesLost = copiesLost;
        }

        public int getBooksBorrowed() {
            return booksBorrowed;
        }

        public void setBooksBorrowed(int booksBorrowed) {
            this.booksBorrowed = booksBorrowed;
        }

        public int getBooksReturned() {
            return booksReturned;
        }

        public void setBooksReturned(int booksReturned) {
            this.booksReturned = booksReturned;
        }

        public BigDecimal getFinesAccrued() {
            return finesAccrued;
        }

        public void setFinesAccrued(BigDecimal finesAccrued) {
            this.finesAccrued = finesAccrued;
        }

        public int getReadingSeatHours() {
            return readingSeatHours;
        }

        public void setReadingSeatHours(int readingSeatHours) {
            this.readingSeatHours = readingSeatHours;
        }

        public int getComputerHours() {
            return computerHours;
        }

        public void setComputerHours(int computerHours) {
            this.computerHours = computerHours;
        }

        public int getCopiesLost() {
            return copiesLost;
        }

        public void setCopiesLost(int copiesLost) {
            this.copiesLost = copiesLost;
        }
    }
}
