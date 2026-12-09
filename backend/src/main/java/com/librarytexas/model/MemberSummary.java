package com.librarytexas.model;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * One row of the admin overview (Phase 2): a member, how many books they
 * currently have taken, and each of those loans with its due date and
 * fine ($1 per day past the due date). Returned loans are not listed —
 * only books still out.
 */
public class MemberSummary {
    private int memberId;
    private String fullName;
    private int booksTaken;
    private BigDecimal totalFine;
    private List<SummaryLoan> loans;

    public MemberSummary() {
    }

    public MemberSummary(int memberId, String fullName, int booksTaken,
                         BigDecimal totalFine, List<SummaryLoan> loans) {
        this.memberId = memberId;
        this.fullName = fullName;
        this.booksTaken = booksTaken;
        this.totalFine = totalFine;
        this.loans = loans;
    }

    public int getMemberId() {
        return memberId;
    }

    public void setMemberId(int memberId) {
        this.memberId = memberId;
    }

    public String getFullName() {
        return fullName;
    }

    public void setFullName(String fullName) {
        this.fullName = fullName;
    }

    public int getBooksTaken() {
        return booksTaken;
    }

    public void setBooksTaken(int booksTaken) {
        this.booksTaken = booksTaken;
    }

    public BigDecimal getTotalFine() {
        return totalFine;
    }

    public void setTotalFine(BigDecimal totalFine) {
        this.totalFine = totalFine;
    }

    public List<SummaryLoan> getLoans() {
        return loans;
    }

    public void setLoans(List<SummaryLoan> loans) {
        this.loans = loans;
    }

    /** One currently-issued loan, with the book title for display. */
    public static class SummaryLoan {
        private int loanId;
        private int copyId;
        private String bookTitle;
        private LocalDate loanDate;
        private LocalDate dueDate;
        private int borrowBranchId;
        private BigDecimal fine;

        public SummaryLoan() {
        }

        public SummaryLoan(int loanId, int copyId, String bookTitle,
                           LocalDate loanDate, LocalDate dueDate,
                           int borrowBranchId, BigDecimal fine) {
            this.loanId = loanId;
            this.copyId = copyId;
            this.bookTitle = bookTitle;
            this.loanDate = loanDate;
            this.dueDate = dueDate;
            this.borrowBranchId = borrowBranchId;
            this.fine = fine;
        }

        public int getLoanId() {
            return loanId;
        }

        public void setLoanId(int loanId) {
            this.loanId = loanId;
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

        public int getBorrowBranchId() {
            return borrowBranchId;
        }

        public void setBorrowBranchId(int borrowBranchId) {
            this.borrowBranchId = borrowBranchId;
        }

        public BigDecimal getFine() {
            return fine;
        }

        public void setFine(BigDecimal fine) {
            this.fine = fine;
        }
    }
}
