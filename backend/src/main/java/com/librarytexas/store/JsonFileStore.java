package com.librarytexas.store;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.List;

/**
 * Reads and writes one JSON file per table (authors.json, books.json, ...).
 *
 * This is the ONLY class that touches the files. Everything above it talks
 * to {@link com.librarytexas.repository.LibraryRepository}, so when the data
 * moves to Oracle later, only the repository implementation is replaced —
 * the service and controllers do not change.
 */
@Component
public class JsonFileStore {

    private final ObjectMapper objectMapper;
    private final Path dataDir;

    public JsonFileStore(ObjectMapper objectMapper,
                         @Value("${app.data-dir:data}") String dataDir) {
        this.objectMapper = objectMapper;
        this.dataDir = Path.of(dataDir);
    }

    /** Read every row of a JSON file. A missing file means "no rows yet". */
    public synchronized <T> List<T> readAll(String fileName, Class<T> type) {
        Path file = dataDir.resolve(fileName);
        if (!Files.exists(file)) {
            return new ArrayList<>();
        }
        try {
            return objectMapper.readValue(
                    Files.readAllBytes(file),
                    objectMapper.getTypeFactory().constructCollectionType(List.class, type));
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot read data file: " + file, e);
        }
    }

    /** Write every row back to a JSON file (temp file + move, so a crash cannot half-write it). */
    public synchronized void writeAll(String fileName, List<?> rows) {
        try {
            Files.createDirectories(dataDir);
            Path file = dataDir.resolve(fileName);
            Path temp = dataDir.resolve(fileName + ".tmp");
            byte[] json = objectMapper.writerWithDefaultPrettyPrinter()
                    .writeValueAsBytes(rows);
            Files.write(temp, json);
            Files.move(temp, file, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot write data file: " + fileName, e);
        }
    }
}
