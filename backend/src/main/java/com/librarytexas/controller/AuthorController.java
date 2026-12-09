package com.librarytexas.controller;

import com.librarytexas.model.Author;
import com.librarytexas.service.LibraryService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/authors")
public class AuthorController {

    private final LibraryService service;

    public AuthorController(LibraryService service) {
        this.service = service;
    }

    @GetMapping
    public List<Author> listAuthors() {
        return service.listAuthors();
    }

    /** Add an author. Body: authorName, country. */
    @PostMapping
    public Author addAuthor(@RequestBody Author author) {
        return service.addAuthor(author);
    }
}
