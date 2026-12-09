package com.librarytexas;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * Library System Texas — entry point.
 *
 * Single local user, no login, no database. The backend serves REST APIs on
 * http://localhost:8080 and stores all data in JSON files under
 * {@code backend/data/} (see {@code app.data-dir} in application.properties).
 *
 * Scheduling is enabled for the 8:00 PM end-of-day batch (EndOfDayBatch).
 * There is deliberately NO 4:00 AM scheduled job in this backend: the
 * daily test-data run is a scheduled task on Muse's side that calls
 * {@code tools/generate-test-transactions.mjs --date=YYYY-MM-DD}. Having
 * both would double-generate each day.
 */
@SpringBootApplication
@EnableScheduling
public class LibraryTexasApplication {

    public static void main(String[] args) {
        SpringApplication.run(LibraryTexasApplication.class, args);
    }
}
