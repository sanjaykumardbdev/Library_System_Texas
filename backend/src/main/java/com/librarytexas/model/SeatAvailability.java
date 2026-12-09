package com.librarytexas.model;

import java.time.LocalDate;
import java.util.List;

/**
 * Seat availability for one branch on one date (Phase 6, continued).
 *
 * Availability rule: a seat counts as available for the chosen date if it
 * has NO ACTIVE booking on that date — the whole day, not one time slot.
 * (A seat booked at 10:00 is still "unavailable" for the day even though
 * it is free again at noon; the seat map below the counts shows the
 * slot-by-slot picture instead.) Everything is derived; nothing is stored.
 */
public class SeatAvailability {

    private int branchId;
    private String branchName;
    private LocalDate date;
    private int readingTotal;
    private int readingAvailable;
    private int computerTotal;
    private int computerAvailable;
    /** Seat ids with an ACTIVE booking on this date (reading seats). */
    private List<Integer> readingBookedSeatIds;
    /** Seat ids with an ACTIVE booking on this date (computer seats). */
    private List<Integer> computerBookedSeatIds;

    public SeatAvailability() {
    }

    public SeatAvailability(int branchId, String branchName, LocalDate date,
                            int readingTotal, int readingAvailable,
                            int computerTotal, int computerAvailable,
                            List<Integer> readingBookedSeatIds,
                            List<Integer> computerBookedSeatIds) {
        this.branchId = branchId;
        this.branchName = branchName;
        this.date = date;
        this.readingTotal = readingTotal;
        this.readingAvailable = readingAvailable;
        this.computerTotal = computerTotal;
        this.computerAvailable = computerAvailable;
        this.readingBookedSeatIds = readingBookedSeatIds;
        this.computerBookedSeatIds = computerBookedSeatIds;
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

    public LocalDate getDate() {
        return date;
    }

    public void setDate(LocalDate date) {
        this.date = date;
    }

    public int getReadingTotal() {
        return readingTotal;
    }

    public void setReadingTotal(int readingTotal) {
        this.readingTotal = readingTotal;
    }

    public int getReadingAvailable() {
        return readingAvailable;
    }

    public void setReadingAvailable(int readingAvailable) {
        this.readingAvailable = readingAvailable;
    }

    public int getComputerTotal() {
        return computerTotal;
    }

    public void setComputerTotal(int computerTotal) {
        this.computerTotal = computerTotal;
    }

    public int getComputerAvailable() {
        return computerAvailable;
    }

    public void setComputerAvailable(int computerAvailable) {
        this.computerAvailable = computerAvailable;
    }

    public List<Integer> getReadingBookedSeatIds() {
        return readingBookedSeatIds;
    }

    public void setReadingBookedSeatIds(List<Integer> readingBookedSeatIds) {
        this.readingBookedSeatIds = readingBookedSeatIds;
    }

    public List<Integer> getComputerBookedSeatIds() {
        return computerBookedSeatIds;
    }

    public void setComputerBookedSeatIds(List<Integer> computerBookedSeatIds) {
        this.computerBookedSeatIds = computerBookedSeatIds;
    }
}
