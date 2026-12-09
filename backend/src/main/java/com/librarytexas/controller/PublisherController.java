package com.librarytexas.controller;

import com.librarytexas.model.Publisher;
import com.librarytexas.service.LibraryService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/publishers")
public class PublisherController {

    private final LibraryService service;

    public PublisherController(LibraryService service) {
        this.service = service;
    }

    @GetMapping
    public List<Publisher> listPublishers() {
        return service.listPublishers();
    }

    /** Add a publisher. Body: name, location. */
    @PostMapping
    public Publisher addPublisher(@RequestBody Publisher publisher) {
        return service.addPublisher(publisher);
    }
}
