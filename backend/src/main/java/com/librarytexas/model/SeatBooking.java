package com.librarytexas.model;

import java.time.LocalDate;

/**
 * One seat booking (Phase 2). Mirrors the Oracle SEAT_BOOKINGS table.
 *
 * durationHours comes from the seat type, not from the member: a reading
 * seat is always booked for 2 hours, a computer seat for 1 hour.
 * status is ACTIVE or CANCELLED.
 */
public class SeatBooking {
    private int bookingId;
    private int memberId;
    private int seatId;
    private int branchId;
    private LocalDate date;
    private String startTime; // "HH:mm", 24-hour clock
    private int durationHours;
    private String status;

    public SeatBooking() {
    }

    public int getBookingId() {
        return bookingId;
    }

    public void setBookingId(int bookingId) {
        this.bookingId = bookingId;
    }

    public int getMemberId() {
        return memberId;
    }

    public void setMemberId(int memberId) {
        this.memberId = memberId;
    }

    public int getSeatId() {
        return seatId;
    }

    public void setSeatId(int seatId) {
        this.seatId = seatId;
    }

    public int getBranchId() {
        return branchId;
    }

    public void setBranchId(int branchId) {
        this.branchId = branchId;
    }

    public LocalDate getDate() {
        return date;
    }

    public void setDate(LocalDate date) {
        this.date = date;
    }

    public String getStartTime() {
        return startTime;
    }

    public void setStartTime(String startTime) {
        this.startTime = startTime;
    }

    public int getDurationHours() {
        return durationHours;
    }

    public void setDurationHours(int durationHours) {
        this.durationHours = durationHours;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }
}
