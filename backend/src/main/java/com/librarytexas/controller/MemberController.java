package com.librarytexas.controller;

import com.librarytexas.model.Loan;
import com.librarytexas.model.Member;
import com.librarytexas.model.MemberWallet;
import com.librarytexas.model.SeatBooking;
import com.librarytexas.service.LibraryService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/members")
public class MemberController {

    private final LibraryService service;

    public MemberController(LibraryService service) {
        this.service = service;
    }

    @GetMapping
    public List<Member> listMembers() {
        return service.listMembers();
    }

    @GetMapping("/{memberId}")
    public Member getMember(@PathVariable int memberId) {
        return service.getMember(memberId);
    }

    /** One member's loans (newest first), each with its fine computed. */
    @GetMapping("/{memberId}/loans")
    public List<Loan> listMemberLoans(@PathVariable int memberId) {
        return service.listMemberLoans(memberId);
    }

    /**
     * One member's wallet (Phase 5): fines paid (from the fines ledger)
     * and fines currently due (accruing on loans still out, plus
     * lost/stolen loans).
     */
    @GetMapping("/{memberId}/wallet")
    public MemberWallet memberWallet(@PathVariable int memberId) {
        return service.memberWallet(memberId);
    }

    /**
     * One member's seat bookings (Phase 6, continued): oldest first by
     * date/time, every status — the admin member-details view splits
     * them into present (active, today or later) and past history.
     */
    @GetMapping("/{memberId}/seat-bookings")
    public List<SeatBooking> listMemberSeatBookings(@PathVariable int memberId) {
        return service.listMemberSeatBookings(memberId);
    }

    /** Add a member. Body: fullName, memberType (STUDENT/PROFESSIONAL), email, phone. */
    @PostMapping
    public Member addMember(@RequestBody Member member) {
        return service.addMember(member);
    }
}
