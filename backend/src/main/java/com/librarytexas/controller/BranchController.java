package com.librarytexas.controller;

import com.librarytexas.model.Branch;
import com.librarytexas.model.SeatAvailability;
import com.librarytexas.service.LibraryService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

/** Branches (Phase 2): the five nearby branches members log in at. */
@RestController
@RequestMapping("/api/branches")
public class BranchController {

    private final LibraryService service;

    public BranchController(LibraryService service) {
        this.service = service;
    }

    @GetMapping
    public List<Branch> listBranches() {
        return service.listBranches();
    }

    /**
     * Seat availability for one branch on one date (Phase 6, continued):
     * how many reading seats (of 50) and computer seats (of 20) have no
     * ACTIVE booking on that date. ?date=YYYY-MM-DD, default today.
     */
    @GetMapping("/{branchId}/seat-availability")
    public SeatAvailability seatAvailability(@PathVariable int branchId,
                                             @RequestParam(required = false) LocalDate date) {
        return service.seatAvailability(branchId, date);
    }
}
