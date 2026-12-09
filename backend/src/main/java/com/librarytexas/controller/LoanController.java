package com.librarytexas.controller;

import com.librarytexas.model.Loan;
import com.librarytexas.service.LibraryService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/loans")
public class LoanController {

    private final LibraryService service;

    public LoanController(LibraryService service) {
        this.service = service;
    }

    @GetMapping
    public List<Loan> listLoans() {
        return service.listLoans();
    }

    /**
     * Issue a book. Body: { "memberId": 1, "bookId": 2, "branchId": 1 }.
     * Takes the first AVAILABLE copy of the book AT that branch. Due back
     * in 7 days (Phase 2); $1/day fine after that.
     */
    @PostMapping("/issue")
    public Loan issueBook(@RequestBody IssueBookRequest request) {
        return service.issueBook(request.getMemberId(), request.getBookId(),
                request.getBranchId());
    }

    /**
     * Renew a loan once, for 7 extra days (Phase 5): POST /api/loans/{loanId}/renew.
     * The new due date is 7 days after the later of the current due date
     * and today. Fails when the loan was already renewed once, or when
     * another member is waiting for the book (no copy free).
     */
    @PostMapping("/{loanId}/renew")
    public Loan renewLoan(@PathVariable int loanId) {
        return service.renewLoan(loanId);
    }

    /**
     * Return a loan: POST /api/loans/{loanId}/return.
     * Body (optional): { "returnBranchId": 2 }. The copy goes back to
     * AVAILABLE AT the return branch — a book borrowed at one branch may
     * be returned at any branch. Defaults to the branch it was borrowed
     * from when no body is given.
     */
    @PostMapping("/{loanId}/return")
    public Loan returnBook(@PathVariable int loanId,
                           @RequestBody(required = false) ReturnBookRequest request) {
        // No return branch given: return it where it was borrowed from.
        int returnBranchId = request != null && request.getReturnBranchId() != 0
                ? request.getReturnBranchId()
                : service.getLoan(loanId).getBorrowBranchId();
        return service.returnBook(loanId, returnBranchId);
    }

    public static class IssueBookRequest {
        private int memberId;
        private int bookId;
        private int branchId;

        public int getMemberId() {
            return memberId;
        }

        public void setMemberId(int memberId) {
            this.memberId = memberId;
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
    }

    public static class ReturnBookRequest {
        private int returnBranchId;

        public int getReturnBranchId() {
            return returnBranchId;
        }

        public void setReturnBranchId(int returnBranchId) {
            this.returnBranchId = returnBranchId;
        }
    }
}
