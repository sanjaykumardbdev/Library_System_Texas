@echo off
REM Start the Library System Texas backend (Spring Boot, no database).
REM Needs: Java 17+ and Maven 3.9+ on PATH. No password, no Oracle.
REM The backend serves http://localhost:8080 and stores data in .\data\*.json.
cd /d %~dp0
mvn spring-boot:run
