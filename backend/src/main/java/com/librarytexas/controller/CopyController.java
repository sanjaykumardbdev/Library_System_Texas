package com.librarytexas.controller;

import com.librarytexas.model.BookCopy;
import com.librarytexas.service.LibraryService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Copy actions (Phase 3: lost; Phase 4: stolen). */
@RestController
@RequestMapping("/api/copies")
public class CopyController {

    private final LibraryService service;

    public CopyController(LibraryService service) {
        this.service = service;
    }

    /**
     * All physical copies (Phase 6, continued): the admin member-details
     * view resolves each loan's copy to its book title from this list.
     */
    @GetMapping
    public List<BookCopy> listCopies() {
        return service.listAllCopies();
    }

    /**
     * Mark a copy LOST: POST /api/copies/{copyId}/lost. A LOST copy cannot
     * be borrowed and does not count as available. If it is out on loan,
     * that loan closes as LOST and the fine clock stops at today.
     */
    @PostMapping("/{copyId}/lost")
    public BookCopy markCopyLost(@PathVariable int copyId) {
        return service.markCopyLost(copyId);
    }

    /**
     * Mark a copy STOLEN: POST /api/copies/{copyId}/stolen. STOLEN is
     * distinct from LOST — a stolen copy was taken, a lost copy was
     * misplaced — but the mechanics match: it cannot be borrowed, and if
     * it is out on loan that loan closes as STOLEN with the fine clock
     * stopped at today. Counted separately in Super Admin.
     */
    @PostMapping("/{copyId}/stolen")
    public BookCopy markCopyStolen(@PathVariable int copyId) {
        return service.markCopyStolen(copyId);
    }
}
