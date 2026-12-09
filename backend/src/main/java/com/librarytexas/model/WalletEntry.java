package com.librarytexas.model;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * One row of the fines ledger ({@code backend/data/wallets.json}, Phase 4).
 * A wallet entry is a fine actually COLLECTED when a book was returned:
 * the branch that grows is the branch the book was returned to, not the
 * branch it was borrowed from. Only RETURNED loans with a fine above $0
 * get an entry — an on-time return has no entry, and a LOST loan's fine
 * (if any) is accrued on the loan but is not a collected fine, so it is
 * not in the wallet. The file is the source of truth: the live backend
 * appends to it in LibraryService.returnBook, and the test-data generator
 * rebuilds it from loans.json (tools/build-wallet.mjs).
 *
 * Mirrors the Oracle FINE_DEPOSITS idea in the Library_System repo
 * (see docs/data-model.md).
 */
public class WalletEntry {
    private int walletEntryId;
    private int loanId;
    private int copyId;
    private int bookId;
    private int memberId;
    private int branchId; // branch where the book was RETURNED
    private BigDecimal fineAmount;
    private LocalDate date; // return date = the day the fine was collected

    public WalletEntry() {
    }

    public WalletEntry(int walletEntryId, int loanId, int copyId, int bookId,
                       int memberId, int branchId, BigDecimal fineAmount, LocalDate date) {
        this.walletEntryId = walletEntryId;
        this.loanId = loanId;
        this.copyId = copyId;
        this.bookId = bookId;
        this.memberId = memberId;
        this.branchId = branchId;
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

    public int getCopyId() {
        return copyId;
    }

    public void setCopyId(int copyId) {
        this.copyId = copyId;
    }

    public int getBookId() {
        return bookId;
    }

    public void setBookId(int bookId) {
        this.bookId = bookId;
    }

    public int getMemberId() {
        return memberId;
    }

    public void setMemberId(int memberId) {
        this.memberId = memberId;
    }

    public int getBranchId() {
        return branchId;
    }

    public void setBranchId(int branchId) {
        this.branchId = branchId;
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
