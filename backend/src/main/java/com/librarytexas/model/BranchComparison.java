package com.librarytexas.model;

import java.util.List;

/**
 * Super-admin branch comparison (Phase 5): side by side, for EACH lending
 * branch, the most borrowed books and the most active members — all
 * derived from loans.json. Nothing is stored.
 */
public class BranchComparison {

    /** One row per lending branch. */
    private List<ComparisonRow> branches;

    public BranchComparison() {
    }

    public BranchComparison(List<ComparisonRow> branches) {
        this.branches = branches;
    }

    public List<ComparisonRow> getBranches() {
        return branches;
    }

    public void setBranches(List<ComparisonRow> branches) {
        this.branches = branches;
    }

    public static class ComparisonRow {
        private int branchId;
        private String branchName;
        private int totalLoans;
        /** Top 5 books borrowed at this branch, most borrowed first. */
        private List<TopBook> topBooks;
        /** Top 5 members by books borrowed at this branch, most first. */
        private List<TopMember> topMembers;

        public ComparisonRow() {
        }

        public ComparisonRow(int branchId, String branchName, int totalLoans,
                             List<TopBook> topBooks, List<TopMember> topMembers) {
            this.branchId = branchId;
            this.branchName = branchName;
            this.totalLoans = totalLoans;
            this.topBooks = topBooks;
            this.topMembers = topMembers;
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

        public int getTotalLoans() {
            return totalLoans;
        }

        public void setTotalLoans(int totalLoans) {
            this.totalLoans = totalLoans;
        }

        public List<TopBook> getTopBooks() {
            return topBooks;
        }

        public void setTopBooks(List<TopBook> topBooks) {
            this.topBooks = topBooks;
        }

        public List<TopMember> getTopMembers() {
            return topMembers;
        }

        public void setTopMembers(List<TopMember> topMembers) {
            this.topMembers = topMembers;
        }
    }

    public static class TopBook {
        private int bookId;
        private String bookTitle;
        private int loans;

        public TopBook() {
        }

        public TopBook(int bookId, String bookTitle, int loans) {
            this.bookId = bookId;
            this.bookTitle = bookTitle;
            this.loans = loans;
        }

        public int getBookId() {
            return bookId;
        }

        public void setBookId(int bookId) {
            this.bookId = bookId;
        }

        public String getBookTitle() {
            return bookTitle;
        }

        public void setBookTitle(String bookTitle) {
            this.bookTitle = bookTitle;
        }

        public int getLoans() {
            return loans;
        }

        public void setLoans(int loans) {
            this.loans = loans;
        }
    }

    public static class TopMember {
        private int memberId;
        private String memberName;
        private int loans;

        public TopMember() {
        }

        public TopMember(int memberId, String memberName, int loans) {
            this.memberId = memberId;
            this.memberName = memberName;
            this.loans = loans;
        }

        public int getMemberId() {
            return memberId;
        }

        public void setMemberId(int memberId) {
            this.memberId = memberId;
        }

        public String getMemberName() {
            return memberName;
        }

        public void setMemberName(String memberName) {
            this.memberName = memberName;
        }

        public int getLoans() {
            return loans;
        }

        public void setLoans(int loans) {
            this.loans = loans;
        }
    }
}
