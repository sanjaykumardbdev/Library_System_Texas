package com.librarytexas.model;

import java.math.BigDecimal;
import java.util.List;

/**
 * What the Super Admin tab shows (Phase 4): for EACH lending branch,
 * the wallet balance (total fines collected there), how many copies are
 * reported LOST and how many are reported STOLEN, plus the central hub
 * record (Central Library — admin-only, not a lending branch, so it has
 * no wallet and no copies). Built by LibraryService.superAdminSummary()
 * from wallets.json + book-copies.json.
 */
public class SuperAdminSummary {

    /** One row per lending branch (Irving, Ranchview, MacArthur, Louise Valley, Central Park). */
    private List<BranchRow> branches;

    /** The central hub record, for display only (no wallet, no copies). */
    private Branch centralBranch;

    /** Grand total of all branch wallets. */
    private BigDecimal grandTotal;

    private int totalLost;
    private int totalStolen;

    public SuperAdminSummary() {
    }

    public SuperAdminSummary(List<BranchRow> branches, Branch centralBranch,
                             BigDecimal grandTotal, int totalLost, int totalStolen) {
        this.branches = branches;
        this.centralBranch = centralBranch;
        this.grandTotal = grandTotal;
        this.totalLost = totalLost;
        this.totalStolen = totalStolen;
    }

    public List<BranchRow> getBranches() {
        return branches;
    }

    public void setBranches(List<BranchRow> branches) {
        this.branches = branches;
    }

    public Branch getCentralBranch() {
        return centralBranch;
    }

    public void setCentralBranch(Branch centralBranch) {
        this.centralBranch = centralBranch;
    }

    public BigDecimal getGrandTotal() {
        return grandTotal;
    }

    public void setGrandTotal(BigDecimal grandTotal) {
        this.grandTotal = grandTotal;
    }

    public int getTotalLost() {
        return totalLost;
    }

    public void setTotalLost(int totalLost) {
        this.totalLost = totalLost;
    }

    public int getTotalStolen() {
        return totalStolen;
    }

    public void setTotalStolen(int totalStolen) {
        this.totalStolen = totalStolen;
    }

    public static class BranchRow {
        private int branchId;
        private String branchName;
        /** Wallet balance = sum of fines collected at this branch. */
        private BigDecimal walletBalance;
        /** Copies currently marked LOST at this branch. */
        private int lostCopies;
        /** Copies currently marked STOLEN at this branch. */
        private int stolenCopies;
        private int totalCopies;

        public BranchRow() {
        }

        public BranchRow(int branchId, String branchName, BigDecimal walletBalance,
                         int lostCopies, int stolenCopies, int totalCopies) {
            this.branchId = branchId;
            this.branchName = branchName;
            this.walletBalance = walletBalance;
            this.lostCopies = lostCopies;
            this.stolenCopies = stolenCopies;
            this.totalCopies = totalCopies;
        }

        public int getBranchId() { return branchId; }
        public void setBranchId(int branchId) { this.branchId = branchId; }
        public String getBranchName() { return branchName; }
        public void setBranchName(String branchName) { this.branchName = branchName; }
        public BigDecimal getWalletBalance() { return walletBalance; }
        public void setWalletBalance(BigDecimal walletBalance) { this.walletBalance = walletBalance; }
        public int getLostCopies() { return lostCopies; }
        public void setLostCopies(int lostCopies) { this.lostCopies = lostCopies; }
        public int getStolenCopies() { return stolenCopies; }
        public void setStolenCopies(int stolenCopies) { this.stolenCopies = stolenCopies; }
        public int getTotalCopies() { return totalCopies; }
        public void setTotalCopies(int totalCopies) { this.totalCopies = totalCopies; }
    }
}
