package com.librarytexas.model;

/** Mirrors the Oracle AUTHORS table: author_id, author_name, country. */
public class Author {
    private int authorId;
    private String authorName;
    private String country;

    public Author() {
    }

    public Author(int authorId, String authorName, String country) {
        this.authorId = authorId;
        this.authorName = authorName;
        this.country = country;
    }

    public int getAuthorId() {
        return authorId;
    }

    public void setAuthorId(int authorId) {
        this.authorId = authorId;
    }

    public String getAuthorName() {
        return authorName;
    }

    public void setAuthorName(String authorName) {
        this.authorName = authorName;
    }

    public String getCountry() {
        return country;
    }

    public void setCountry(String country) {
        this.country = country;
    }
}
