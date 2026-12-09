package com.librarytexas.model;

/**
 * Free-copy counts for one book (Phase 5), derived from book-copies.json —
 * nothing is stored. {@code availableCopies} is the count used on the book
 * list ("Free" column). When a branch is given, the counts are for that
 * branch only; otherwise they cover all five lending branches.
 */
public class BookAvailability {
    private int bookId;
    private int totalCopies;
    private int availableCopies;

    public BookAvailability() {
    }

    public BookAvailability(int bookId, int totalCopies, int availableCopies) {
        this.bookId = bookId;
        this.totalCopies = totalCopies;
        this.availableCopies = availableCopies;
    }

    public int getBookId() {
        return bookId;
    }

    public void setBookId(int bookId) {
        this.bookId = bookId;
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
}
