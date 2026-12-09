package com.librarytexas.model;

import java.math.BigDecimal;
import java.util.List;

/**
 * Monthly finance summary (Phase 5): fines collected per calendar month
 * (yyyy-MM), broken down by branch, all derived from the fines ledger
 * (wallets.json). Nothing is stored.
 */
public class MonthlyFinance {

    /** One row per month that has any collections, oldest first. */
    private List<MonthRow> months;
    private BigDecimal grandTotal;

    public MonthlyFinance() {
    }

    public MonthlyFinance(List<MonthRow> months, BigDecimal grandTotal) {
        this.months = months;
        this.grandTotal = grandTotal;
    }

    public List<MonthRow> getMonths() {
        return months;
    }

    public void setMonths(List<MonthRow> months) {
        this.months = months;
    }

    public BigDecimal getGrandTotal() {
        return grandTotal;
    }

    public void setGrandTotal(BigDecimal grandTotal) {
        this.grandTotal = grandTotal;
    }

    public static class MonthRow {
        /** "2026-11", "2026-12", ... */
        private String month;
        private BigDecimal total;
        private int entries;
        /** One row per lending branch (0 when a branch collected nothing). */
        private List<BranchMonth> branches;

        public MonthRow() {
        }

        public MonthRow(String month, BigDecimal total, int entries, List<BranchMonth> branches) {
            this.month = month;
            this.total = total;
            this.entries = entries;
            this.branches = branches;
        }

        public String getMonth() {
            return month;
        }

        public void setMonth(String month) {
            this.month = month;
        }

        public BigDecimal getTotal() {
            return total;
        }

        public void setTotal(BigDecimal total) {
            this.total = total;
        }

        public int getEntries() {
            return entries;
        }

        public void setEntries(int entries) {
            this.entries = entries;
        }

        public List<BranchMonth> getBranches() {
            return branches;
        }

        public void setBranches(List<BranchMonth> branches) {
            this.branches = branches;
        }
    }

    public static class BranchMonth {
        private int branchId;
        private String branchName;
        private BigDecimal total;
        private int entries;

        public BranchMonth() {
        }

        public BranchMonth(int branchId, String branchName, BigDecimal total, int entries) {
            this.branchId = branchId;
            this.branchName = branchName;
            this.total = total;
            this.entries = entries;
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

        public BigDecimal getTotal() {
            return total;
        }

        public void setTotal(BigDecimal total) {
            this.total = total;
        }

        public int getEntries() {
            return entries;
        }

        public void setEntries(int entries) {
            this.entries = entries;
        }
    }
}
