package com.librarytexas.controller;

import com.librarytexas.model.Branch;
import com.librarytexas.service.LibraryService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Branches (Phase 2): the five nearby branches members log in at. */
@RestController
@RequestMapping("/api/branches")
public class BranchController {

    private final LibraryService service;

    public BranchController(LibraryService service) {
        this.service = service;
    }

    @GetMapping
    public List<Branch> listBranches() {
        return service.listBranches();
    }
}
