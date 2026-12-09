package com.librarytexas.model;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * What the Finance tab shows (Phase 4), built from the fines ledger
 * ({@code wallets.json}) by LibraryService.financeSummary(). Everything
 * is derived from the wallet entries — no separate totals are stored.
 */
public class FinanceSummary {

    /** One fined return, with book title / member name / branch name resolved. */
    private List<WalletEntryRow> entries;

    /** Fines collected per day, per branch (one row per day × branch that collected). */
    private List<DailyCollection> dailyCollections;

    /** Total fines collected per branch, and how many fined returns made it up. */
    private List<BranchTotal> branchTotals;

    /** Total fines collected across all branches, per book title. */
    private List<BookTotal> bookTotals;

    /** Grand total: all fines collected to date. */
    private BigDecimal grandTotal;

    public FinanceSummary() {
    }

    public FinanceSummary(List<WalletEntryRow> entries, List<DailyCollection> dailyCollections,
                          List<BranchTotal> branchTotals, List<BookTotal> bookTotals,
                          BigDecimal grandTotal) {
        this.entries = entries;
        this.dailyCollections = dailyCollections;
        this.branchTotals = branchTotals;
        this.bookTotals = bookTotals;
        this.grandTotal = grandTotal;
    }

    public List<WalletEntryRow> getEntries() {
        return entries;
    }

    public void setEntries(List<WalletEntryRow> entries) {
        this.entries = entries;
    }

    public List<DailyCollection> getDailyCollections() {
        return dailyCollections;
    }

    public void setDailyCollections(List<DailyCollection> dailyCollections) {
        this.dailyCollections = dailyCollections;
    }

    public List<BranchTotal> getBranchTotals() {
        return branchTotals;
    }

    public void setBranchTotals(List<BranchTotal> branchTotals) {
        this.branchTotals = branchTotals;
    }

    public List<BookTotal> getBookTotals() {
        return bookTotals;
    }

    public void setBookTotals(List<BookTotal> bookTotals) {
        this.bookTotals = bookTotals;
    }

    public BigDecimal getGrandTotal() {
        return grandTotal;
    }

    public void setGrandTotal(BigDecimal grandTotal) {
        this.grandTotal = grandTotal;
    }

    public static class WalletEntryRow {
        private int walletEntryId;
        private int loanId;
        private int copyId;
        private int bookId;
        private String bookTitle;
        private int memberId;
        private String memberName;
        private int branchId;
        private String branchName;
        private BigDecimal fineAmount;
        private LocalDate date;

        public WalletEntryRow() {
        }

        public WalletEntryRow(int walletEntryId, int loanId, int copyId, int bookId, String bookTitle,
                              int memberId, String memberName, int branchId, String branchName,
                              BigDecimal fineAmount, LocalDate date) {
            this.walletEntryId = walletEntryId;
            this.loanId = loanId;
            this.copyId = copyId;
            this.bookId = bookId;
            this.bookTitle = bookTitle;
            this.memberId = memberId;
            this.memberName = memberName;
            this.branchId = branchId;
            this.branchName = branchName;
            this.fineAmount = fineAmount;
            this.date = date;
        }

        public int getWalletEntryId() { return walletEntryId; }
        public void setWalletEntryId(int walletEntryId) { this.walletEntryId = walletEntryId; }
        public int getLoanId() { return loanId; }
        public void setLoanId(int loanId) { this.loanId = loanId; }
        public int getCopyId() { return copyId; }
        public void setCopyId(int copyId) { this.copyId = copyId; }
        public int getBookId() { return bookId; }
        public void setBookId(int bookId) { this.bookId = bookId; }
        public String getBookTitle() { return bookTitle; }
        public void setBookTitle(String bookTitle) { this.bookTitle = bookTitle; }
        public int getMemberId() { return memberId; }
        public void setMemberId(int memberId) { this.memberId = memberId; }
        public String getMemberName() { return memberName; }
        public void setMemberName(String memberName) { this.memberName = memberName; }
        public int getBranchId() { return branchId; }
        public void setBranchId(int branchId) { this.branchId = branchId; }
        public String getBranchName() { return branchName; }
        public void setBranchName(String branchName) { this.branchName = branchName; }
        public BigDecimal getFineAmount() { return fineAmount; }
        public void setFineAmount(BigDecimal fineAmount) { this.fineAmount = fineAmount; }
        public LocalDate getDate() { return date; }
        public void setDate(LocalDate date) { this.date = date; }
    }

    public static class DailyCollection {
        private LocalDate date;
        private int branchId;
        private String branchName;
        private BigDecimal amount;
        private int entries;

        public DailyCollection() {
        }

        public DailyCollection(LocalDate date, int branchId, String branchName,
                               BigDecimal amount, int entries) {
            this.date = date;
            this.branchId = branchId;
            this.branchName = branchName;
            this.amount = amount;
            this.entries = entries;
        }

        public LocalDate getDate() { return date; }
        public void setDate(LocalDate date) { this.date = date; }
        public int getBranchId() { return branchId; }
        public void setBranchId(int branchId) { this.branchId = branchId; }
        public String getBranchName() { return branchName; }
        public void setBranchName(String branchName) { this.branchName = branchName; }
        public BigDecimal getAmount() { return amount; }
        public void setAmount(BigDecimal amount) { this.amount = amount; }
        public int getEntries() { return entries; }
        public void setEntries(int entries) { this.entries = entries; }
    }

    public static class BranchTotal {
        private int branchId;
        private String branchName;
        private BigDecimal total;
        private int entries;

        public BranchTotal() {
        }

        public BranchTotal(int branchId, String branchName, BigDecimal total, int entries) {
            this.branchId = branchId;
            this.branchName = branchName;
            this.total = total;
            this.entries = entries;
        }

        public int getBranchId() { return branchId; }
        public void setBranchId(int branchId) { this.branchId = branchId; }
        public String getBranchName() { return branchName; }
        public void setBranchName(String branchName) { this.branchName = branchName; }
        public BigDecimal getTotal() { return total; }
        public void setTotal(BigDecimal total) { this.total = total; }
        public int getEntries() { return entries; }
        public void setEntries(int entries) { this.entries = entries; }
    }

    public static class BookTotal {
        private int bookId;
        private String bookTitle;
        /** How many fined returns this book had (across all its copies). */
        private int returns;
        /** Total fine paid for this book across those returns. */
        private BigDecimal totalFine;

        public BookTotal() {
        }

        public BookTotal(int bookId, String bookTitle, int returns, BigDecimal totalFine) {
            this.bookId = bookId;
            this.bookTitle = bookTitle;
            this.returns = returns;
            this.totalFine = totalFine;
        }

        public int getBookId() { return bookId; }
        public void setBookId(int bookId) { this.bookId = bookId; }
        public String getBookTitle() { return bookTitle; }
        public void setBookTitle(String bookTitle) { this.bookTitle = bookTitle; }
        public int getReturns() { return returns; }
        public void setReturns(int returns) { this.returns = returns; }
        public BigDecimal getTotalFine() { return totalFine; }
        public void setTotalFine(BigDecimal totalFine) { this.totalFine = totalFine; }
    }
}
