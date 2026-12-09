package com.librarytexas.model;

import com.fasterxml.jackson.annotation.JsonIgnore;

/**
 * Mirrors the Oracle LIBRARY_BRANCHES table: branch_id, branch_name,
 * location, capacity. Phase 4: a branch can be the admin-only central
 * hub (Central Library) — it holds no copies, no seats and lends no
 * books. {@code central} / {@code lending} are Booleans because the
 * seeded branches 1–5 do not carry the fields at all: missing means
 * not central and lending.
 */
public class Branch {
    private int branchId;
    private String branchName;
    private String location;
    private int capacity;
    private Boolean central;
    private Boolean lending;

    public Branch() {
    }

    public Branch(int branchId, String branchName, String location, int capacity) {
        this.branchId = branchId;
        this.branchName = branchName;
        this.location = location;
        this.capacity = capacity;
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

    public String getLocation() {
        return location;
    }

    public void setLocation(String location) {
        this.location = location;
    }

    public int getCapacity() {
        return capacity;
    }

    public void setCapacity(int capacity) {
        this.capacity = capacity;
    }

    public Boolean getCentral() {
        return central;
    }

    public void setCentral(Boolean central) {
        this.central = central;
    }

    public Boolean getLending() {
        return lending;
    }

    public void setLending(Boolean lending) {
        this.lending = lending;
    }

    /** True only for the admin-only central hub (Central Library). */
    @JsonIgnore
    public boolean isCentralBranch() {
        return Boolean.TRUE.equals(central);
    }

    /** A branch lends books unless its record says lending: false. */
    @JsonIgnore
    public boolean isLendingBranch() {
        return !Boolean.FALSE.equals(lending);
    }
}
