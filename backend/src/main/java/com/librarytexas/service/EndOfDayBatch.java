package com.librarytexas.service;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDate;

/**
 * End-of-day batch: every day at 8:00 PM (library closing time) it builds
 * the daily report — today's returns, total collections per branch, member
 * usage, copies lost — and saves it to {@code daily-reports.json}.
 *
 * Report-only: this job never changes a loan, a copy or a booking. It
 * only calls {@link DailyReportService#generateAndSave(LocalDate)}.
 *
 * There is deliberately NO 4:00 AM job in this backend. The daily
 * test-data run (5 users per branch borrowing, returning and booking
 * seats) is a scheduled task on Muse's side that calls
 * {@code tools/generate-test-transactions.mjs --date=YYYY-MM-DD}. Having
 * both would double-generate each day.
 */
@Component
public class EndOfDayBatch {

    private final DailyReportService reports;

    public EndOfDayBatch(DailyReportService reports) {
        this.reports = reports;
    }

    @Scheduled(cron = "0 0 20 * * *")
    public void runEndOfDayReport() {
        reports.generateAndSave(LocalDate.now());
    }
}
