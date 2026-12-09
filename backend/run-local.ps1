# Start the Library System Texas backend (Spring Boot, no database).
# Needs: Java 17+ and Maven 3.9+ on PATH. No password, no Oracle.
# The backend serves http://localhost:8080 and stores data in .\data\*.json.
$ErrorActionPreference = "Stop"
Push-Location $PSScriptRoot
try {
    & mvn spring-boot:run
    exit $LASTEXITCODE
}
finally {
    Pop-Location
}
