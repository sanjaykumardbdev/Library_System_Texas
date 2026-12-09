package com.librarytexas.controller;

import com.librarytexas.model.Seat;
import com.librarytexas.model.SeatBooking;
import com.librarytexas.service.LibraryService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

/** Seats and seat bookings (Phase 2). */
@RestController
@RequestMapping("/api")
public class SeatController {

    private final LibraryService service;

    public SeatController(LibraryService service) {
        this.service = service;
    }

    /** Seats; ?branchId= and ?type=READING|COMPUTER filter. */
    @GetMapping("/seats")
    public List<Seat> listSeats(@RequestParam(required = false) Integer branchId,
                                @RequestParam(required = false) String type) {
        return service.listSeats(branchId, type);
    }

    /** Seat bookings; ?memberId= and ?branchId= filter. */
    @GetMapping("/seat-bookings")
    public List<SeatBooking> listSeatBookings(
            @RequestParam(required = false) Integer memberId,
            @RequestParam(required = false) Integer branchId) {
        return service.listSeatBookings(memberId, branchId);
    }

    /**
     * Book a seat. Body: { "memberId": 1, "seatId": 5, "date": "2026-12-09",
     * "startTime": "10:00" }. Reading seats book for 2 hours, computer
     * seats for 1 hour; computer use is capped at 3 hours per member per
     * week (Mon-Sun).
     */
    @PostMapping("/seat-bookings")
    public SeatBooking bookSeat(@RequestBody BookSeatRequest request) {
        return service.bookSeat(request.getMemberId(), request.getSeatId(),
                request.getDate(), request.getStartTime());
    }

    /** Cancel a seat booking: POST /api/seat-bookings/{bookingId}/cancel. */
    @PostMapping("/seat-bookings/{bookingId}/cancel")
    public SeatBooking cancelSeatBooking(@PathVariable int bookingId) {
        return service.cancelSeatBooking(bookingId);
    }

    public static class BookSeatRequest {
        private int memberId;
        private int seatId;
        private LocalDate date;
        private String startTime;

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
    }
}
