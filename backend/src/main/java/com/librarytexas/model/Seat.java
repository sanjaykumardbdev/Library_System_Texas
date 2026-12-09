package com.librarytexas.model;

/**
 * One physical seat in a branch (Phase 2). Mirrors the Oracle SEATING_MASTER
 * table. Every branch has 50 reading seats (labels R-1..R-50) and 20
 * computer seats (labels C-1..C-20).
 */
public class Seat {
    private int seatId;
    private int branchId;
    private String type; // READING / COMPUTER
    private String label;

    public Seat() {
    }

    public Seat(int seatId, int branchId, String type, String label) {
        this.seatId = seatId;
        this.branchId = branchId;
        this.type = type;
        this.label = label;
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

    public String getType() {
        return type;
    }

    public void setType(String type) {
        this.type = type;
    }

    public String getLabel() {
        return label;
    }

    public void setLabel(String label) {
        this.label = label;
    }
}
