package com.librarytexas.model;

/** Mirrors the Oracle PUBLISHERS table: publisher_id, name, location. */
public class Publisher {
    private int publisherId;
    private String name;
    private String location;

    public Publisher() {
    }

    public Publisher(int publisherId, String name, String location) {
        this.publisherId = publisherId;
        this.name = name;
        this.location = location;
    }

    public int getPublisherId() {
        return publisherId;
    }

    public void setPublisherId(int publisherId) {
        this.publisherId = publisherId;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getLocation() {
        return location;
    }

    public void setLocation(String location) {
        this.location = location;
    }
}
