package com.librarytexas.controller;

import com.librarytexas.exception.NotFoundException;
import com.librarytexas.model.BranchComparison;
import com.librarytexas.model.DailyReport;
import com.librarytexas.model.DailyTotal;
import com.librarytexas.model.FinanceSummary;
import com.librarytexas.model.MemberSummary;
import com.librarytexas.model.MonthlyFinance;
import com.librarytexas.model.SuperAdminSummary;
import com.librarytexas.service.DailyReportService;
import com.librarytexas.service.LibraryService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/** Admin overview (Phase 2), end-of-day reports (Phase 3), finance + super admin (Phase 4). */
@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final LibraryService service;
    private final DailyReportService reports;

    // Admin login (Phase 6): the one admin username + password, from
    // application.properties (app.admin-username / app.admin-password).
    // Defaults are admin / admin123 — a learning-app login, not real
    // security. The password is checked here on the server, never in JS.
    @Value("${app.admin-username:admin}")
    private String adminUsername;

    @Value("${app.admin-password:admin123}")
    private String adminPassword;

    public AdminController(LibraryService service, DailyReportService reports) {
        this.service = service;
        this.reports = reports;
    }

    /**
     * Admin login: POST /api/admin/login, body { "username": "admin",
     * "password": "admin123" }. Returns 200 { username, role: "ADMIN" }
     * on a match, 401 { message } on a wrong username or password — and
     * grants nothing on failure. The frontend only shows the Admin
     * Overview tab after a successful login.
     */
    @PostMapping("/login")
    public ResponseEntity<Map<String, String>> adminLogin(@RequestBody AdminLoginRequest request) {
        String username = request != null ? request.getUsername() : null;
        String password = request != null ? request.getPassword() : null;
        if (adminUsername.equals(username) && adminPassword.equals(password)) {
            return ResponseEntity.ok(Map.of("username", adminUsername, "role", "ADMIN"));
        }
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(Map.of("message", "Wrong admin username or password."));
    }

    /**
     * Every member with the number of books they currently have taken and
     * each loan's due date and fine ($1/day past the due date).
     */
    @GetMapping("/member-summary")
    public List<MemberSummary> memberSummary() {
        return service.memberSummary();
    }

    /** Dates with a saved end-of-day report, oldest first. */
    @GetMapping("/daily-reports")
    public List<LocalDate> dailyReportDates() {
        return reports.listDates();
    }

    /**
     * One day's totals per saved end-of-day report, oldest first
     * (Phase 5) — the borrowed-vs-returned chart on the End of Day page.
     */
    @GetMapping("/daily-reports/totals")
    public List<DailyTotal> dailyReportTotals() {
        return reports.listTotals();
    }

    /**
     * The saved end-of-day report for one date, e.g.
     * GET /api/admin/daily-report?date=2026-12-09. 404 when no report was
     * saved for that date yet.
     */
    @GetMapping("/daily-report")
    public DailyReport dailyReport(
            @RequestParam("date") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return reports.findByDate(date)
                .orElseThrow(() -> new NotFoundException("No daily report for date: " + date));
    }

    /**
     * Run the end-of-day report now: POST /api/admin/daily-report/run.
     * Body (optional): { "date": "2026-12-09" }. Defaults to today.
     * The report is generated from the current data and saved (upsert by
     * date), and the saved report is returned. Same report the 8:00 PM
     * batch produces.
     */
    @PostMapping("/daily-report/run")
    public DailyReport runDailyReport(@RequestBody(required = false) RunReportRequest request) {
        LocalDate date = request != null && request.getDate() != null
                ? request.getDate()
                : LocalDate.now();
        return reports.generateAndSave(date);
    }

    /**
     * Finance summary: GET /api/admin/finance. Daily collections (per
     * day, per branch), per-branch totals, per-book totals and the grand
     * total — all derived from the fines ledger (wallets.json).
     */
    @GetMapping("/finance")
    public FinanceSummary finance() {
        return service.financeSummary();
    }

    /**
     * Super Admin summary: GET /api/admin/super-admin. For EACH lending
     * branch: wallet balance, copies reported LOST, copies reported
     * STOLEN — plus the Central Library hub record.
     */
    @GetMapping("/super-admin")
    public SuperAdminSummary superAdmin() {
        return service.superAdminSummary();
    }

    /**
     * Monthly finance summary (Phase 5): GET /api/admin/finance/monthly.
     * Fines collected per calendar month, broken down by branch.
     */
    @GetMapping("/finance/monthly")
    public MonthlyFinance monthlyFinance() {
        return service.monthlyFinance();
    }

    /**
     * Super-admin branch comparison (Phase 5):
     * GET /api/admin/super-admin/comparison. For EACH lending branch, the
     * 5 most borrowed books and the 5 most active members.
     */
    @GetMapping("/super-admin/comparison")
    public BranchComparison branchComparison() {
        return service.branchComparison();
    }

    public static class RunReportRequest {
        private LocalDate date;

        public LocalDate getDate() {
            return date;
        }

        public void setDate(LocalDate date) {
            this.date = date;
        }
    }

    public static class AdminLoginRequest {
        private String username;
        private String password;

        public String getUsername() {
            return username;
        }

        public void setUsername(String username) {
            this.username = username;
        }

        public String getPassword() {
            return password;
        }

        public void setPassword(String password) {
            this.password = password;
        }
    }
}
