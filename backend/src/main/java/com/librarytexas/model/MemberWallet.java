package com.librarytexas.model;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * One member's wallet (Phase 5): what they have PAID in fines (from the
 * fines ledger, wallets.json) and what they currently OWE (fines accrued
 * on loans still out, plus fines on LOST/STOLEN loans — accrued, not
 * collected). Everything is derived; nothing is stored.
 */
public class MemberWallet {

    private int memberId;
    private String memberName;
    /** Fines actually paid (sum of this member's wallet entries). */
    private BigDecimal finesPaid;
    private int finesPaidCount;
    /** Fines accrued but not yet paid (open + lost/stolen loans). */
    private BigDecimal finesDue;
    /** The fines this member paid, newest first. */
    private List<PaidFine> paidFines;
    /** Open loans with a fine accruing, if any. */
    private List<OpenFine> openFines;

    public MemberWallet() {
    }

    public MemberWallet(int memberId, String memberName, BigDecimal finesPaid, int finesPaidCount,
                        BigDecimal finesDue, List<PaidFine> paidFines, List<OpenFine> openFines) {
        this.memberId = memberId;
        this.memberName = memberName;
        this.finesPaid = finesPaid;
        this.finesPaidCount = finesPaidCount;
        this.finesDue = finesDue;
        this.paidFines = paidFines;
        this.openFines = openFines;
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

    public BigDecimal getFinesPaid() {
        return finesPaid;
    }

    public void setFinesPaid(BigDecimal finesPaid) {
        this.finesPaid = finesPaid;
    }

    public int getFinesPaidCount() {
        return finesPaidCount;
    }

    public void setFinesPaidCount(int finesPaidCount) {
        this.finesPaidCount = finesPaidCount;
    }

    public BigDecimal getFinesDue() {
        return finesDue;
    }

    public void setFinesDue(BigDecimal finesDue) {
        this.finesDue = finesDue;
    }

    public List<PaidFine> getPaidFines() {
        return paidFines;
    }

    public void setPaidFines(List<PaidFine> paidFines) {
        this.paidFines = paidFines;
    }

    public List<OpenFine> getOpenFines() {
        return openFines;
    }

    public void setOpenFines(List<OpenFine> openFines) {
        this.openFines = openFines;
    }

    /** One fine this member paid (a wallet entry with names resolved). */
    public static class PaidFine {
        private int walletEntryId;
        private int loanId;
        private String bookTitle;
        private String branchName;
        private BigDecimal fineAmount;
        private LocalDate date;

        public PaidFine() {
        }

        public PaidFine(int walletEntryId, int loanId, String bookTitle, String branchName,
                        BigDecimal fineAmount, LocalDate date) {
            this.walletEntryId = walletEntryId;
            this.loanId = loanId;
            this.bookTitle = bookTitle;
            this.branchName = branchName;
            this.fineAmount = fineAmount;
            this.date = date;
        }

        public int getWalletEntryId() {
            return walletEntryId;
        }

        public void setWalletEntryId(int walletEntryId) {
            this.walletEntryId = walletEntryId;
        }

        public int getLoanId() {
            return loanId;
        }

        public void setLoanId(int loanId) {
            this.loanId = loanId;
        }

        public String getBookTitle() {
            return bookTitle;
        }

        public void setBookTitle(String bookTitle) {
            this.bookTitle = bookTitle;
        }

        public String getBranchName() {
            return branchName;
        }

        public void setBranchName(String branchName) {
            this.branchName = branchName;
        }

        public BigDecimal getFineAmount() {
            return fineAmount;
        }

        public void setFineAmount(BigDecimal fineAmount) {
            this.fineAmount = fineAmount;
        }

        public LocalDate getDate() {
            return date;
        }

        public void setDate(LocalDate date) {
            this.date = date;
        }
    }

    /** A loan still out (or lost/stolen) with a fine accruing on it. */
    public static class OpenFine {
        private int loanId;
        private String bookTitle;
        private LocalDate dueDate;
        private String status;
        private BigDecimal fine;

        public OpenFine() {
        }

        public OpenFine(int loanId, String bookTitle, LocalDate dueDate, String status, BigDecimal fine) {
            this.loanId = loanId;
            this.bookTitle = bookTitle;
            this.dueDate = dueDate;
            this.status = status;
            this.fine = fine;
        }

        public int getLoanId() {
            return loanId;
        }

        public void setLoanId(int loanId) {
            this.loanId = loanId;
        }

        public String getBookTitle() {
            return bookTitle;
        }

        public void setBookTitle(String bookTitle) {
            this.bookTitle = bookTitle;
        }

        public LocalDate getDueDate() {
            return dueDate;
        }

        public void setDueDate(LocalDate dueDate) {
            this.dueDate = dueDate;
        }

        public String getStatus() {
            return status;
        }

        public void setStatus(String status) {
            this.status = status;
        }

        public BigDecimal getFine() {
            return fine;
        }

        public void setFine(BigDecimal fine) {
            this.fine = fine;
        }
    }
}
