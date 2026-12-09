package com.librarytexas.controller;

import com.librarytexas.model.Book;
import com.librarytexas.model.BookAvailability;
import com.librarytexas.model.BookCopy;
import com.librarytexas.service.LibraryService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/books")
public class BookController {

    private final LibraryService service;

    public BookController(LibraryService service) {
        this.service = service;
    }

    /**
     * List books; ?search= filters title / category / ISBN (free text),
     * ?category= filters by exact category (TECH / SCIENCE / FICTION /
     * MATH / HISTORY), ?authorId= filters by author. All combine.
     */
    @GetMapping
    public List<Book> listBooks(@RequestParam(required = false) String search,
                                @RequestParam(required = false) String category,
                                @RequestParam(required = false) Integer authorId) {
        return service.listBooks(search, category, authorId);
    }

    /**
     * Free-copy counts, one row per book (Phase 5). ?branchId= limits the
     * counts to AVAILABLE copies at that branch; without it they cover
     * all lending branches. Used for the "Free" column on the book list.
     */
    @GetMapping("/availability")
    public List<BookAvailability> bookAvailability(
            @RequestParam(required = false) Integer branchId) {
        return service.bookAvailability(branchId);
    }

    @GetMapping("/{bookId}")
    public Book getBook(@PathVariable int bookId) {
        return service.getBook(bookId);
    }

    /** Add a book. Body: title, category, authorId, publisherId, isbn, publishYear, totalCopies. */
    @PostMapping
    public Book addBook(@RequestBody Book book) {
        return service.addBook(book);
    }

    /**
     * Edit a book's details (Phase 5). Body: title, category, authorId,
     * publisherId, isbn, publishYear, totalCopies. Raising totalCopies
     * adds AVAILABLE copies at Irving; lowering it removes AVAILABLE
     * copies only (never one out on loan, lost or stolen).
     */
    @PutMapping("/{bookId}")
    public Book updateBook(@PathVariable int bookId, @RequestBody Book book) {
        return service.updateBook(bookId, book);
    }

    /** Physical copies of one book, with their AVAILABLE / ISSUED status. */
    @GetMapping("/{bookId}/copies")
    public List<BookCopy> listCopies(@PathVariable int bookId) {
        return service.listCopiesForBook(bookId);
    }
}
