package com.librarytexas.model;

import java.time.LocalDate;

/**
 * Mirrors the Oracle BOOK_COPIES table: copy_id, book_id, branch_id,
 * status (AVAILABLE / ISSUED / LOST / STOLEN), lost_date (null unless
 * LOST), stolen_date (null unless STOLEN). LOST and STOLEN are distinct:
 * a lost copy was misplaced, a stolen copy was taken — both can never be
 * borrowed again, but they are counted separately in Super Admin.
 */
public class BookCopy {
    private int copyId;
    private int bookId;
    private int branchId;
    private String status;
    private LocalDate lostDate;
    private LocalDate stolenDate;

    public BookCopy() {
    }

    public BookCopy(int copyId, int bookId, int branchId, String status) {
        this.copyId = copyId;
        this.bookId = bookId;
        this.branchId = branchId;
        this.status = status;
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

    public int getBranchId() {
        return branchId;
    }

    public void setBranchId(int branchId) {
        this.branchId = branchId;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public LocalDate getLostDate() {
        return lostDate;
    }

    public void setLostDate(LocalDate lostDate) {
        this.lostDate = lostDate;
    }

    public LocalDate getStolenDate() {
        return stolenDate;
    }

    public void setStolenDate(LocalDate stolenDate) {
        this.stolenDate = stolenDate;
    }
}
