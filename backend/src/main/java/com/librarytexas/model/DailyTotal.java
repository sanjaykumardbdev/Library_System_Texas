package com.librarytexas.model;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * One day's totals from a saved end-of-day report (Phase 5) — the numbers
 * the borrowed-vs-returned chart on the End of Day page draws from.
 * Derived from daily-reports.json; nothing is stored.
 */
public class DailyTotal {
    private LocalDate date;
    private int booksBorrowed;
    private int booksReturned;
    private BigDecimal finesAccrued;
    private int readingSeatHours;
    private int computerHours;
    private int copiesLost;

    public DailyTotal() {
    }

    public DailyTotal(LocalDate date, int booksBorrowed, int booksReturned, BigDecimal finesAccrued,
                      int readingSeatHours, int computerHours, int copiesLost) {
        this.date = date;
        this.booksBorrowed = booksBorrowed;
        this.booksReturned = booksReturned;
        this.finesAccrued = finesAccrued;
        this.readingSeatHours = readingSeatHours;
        this.computerHours = computerHours;
        this.copiesLost = copiesLost;
    }

    public LocalDate getDate() {
        return date;
    }

    public void setDate(LocalDate date) {
        this.date = date;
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
