package com.librarytexas.model;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Mirrors the Oracle LOAN_TRANSACTIONS table: loan_id, member_id, copy_id,
 * loan_date, due_date, return_date, status (ISSUED / RETURNED / LOST).
 *
 * v2: a loan also records the branch it was borrowed from
 * (borrow_branch_id) and the branch it was returned to
 * (return_branch_id) — a book borrowed at one branch may be returned at
 * any branch, and the copy then belongs to the return branch.
 * {@code fine} is computed by the service, never stored as a rule:
 * $1 per day past the due date (v2 loan period is 7 days).
 *
 * Phase 5: {@code renewed} records whether the loan has already been
 * renewed once (renewal adds 7 days; see LibraryService.renewLoan).
 */
public class Loan {
    private int loanId;
    private int memberId;
    private int copyId;
    private LocalDate loanDate;
    private LocalDate dueDate;
    private LocalDate returnDate;
    private String status;
    private int borrowBranchId;
    private int returnBranchId;
    private BigDecimal fine;
    /** Phase 5: true once the loan has been renewed (one renewal only). */
    private boolean renewed;

    public Loan() {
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

    public int getCopyId() {
        return copyId;
    }

    public void setCopyId(int copyId) {
        this.copyId = copyId;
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

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public int getBorrowBranchId() {
        return borrowBranchId;
    }

    public void setBorrowBranchId(int borrowBranchId) {
        this.borrowBranchId = borrowBranchId;
    }

    public int getReturnBranchId() {
        return returnBranchId;
    }

    public void setReturnBranchId(int returnBranchId) {
        this.returnBranchId = returnBranchId;
    }

    public BigDecimal getFine() {
        return fine;
    }

    public void setFine(BigDecimal fine) {
        this.fine = fine;
    }

    public boolean isRenewed() {
        return renewed;
    }

    public void setRenewed(boolean renewed) {
        this.renewed = renewed;
    }
}
