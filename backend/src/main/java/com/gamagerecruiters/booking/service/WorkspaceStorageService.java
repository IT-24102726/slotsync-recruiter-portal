package com.gamagerecruiters.booking.service;

import com.gamagerecruiters.booking.exception.InvalidBookingException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@Service
public class WorkspaceStorageService {

    private static final Set<String> ALLOWED_DOC_EXTENSIONS = Set.of(
            "pdf", "doc", "docx", "txt", "png", "jpg", "jpeg"
    );
    private static final Set<String> ALLOWED_IMAGE_EXTENSIONS = Set.of(
            "png", "jpg", "jpeg", "webp"
    );

    private final Path uploadRoot;

    public WorkspaceStorageService(@Value("${app.upload.dir:./uploads}") String uploadDir) {
        this.uploadRoot = Paths.get(uploadDir).toAbsolutePath().normalize();
    }

    public StoredFileResult storeDocument(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new InvalidBookingException("Document file is required and must not be empty.");
        }
        String rawName = extractFileName(file.getOriginalFilename(), "document.pdf");
        String ext = extractExtension(rawName);
        if (!ALLOWED_DOC_EXTENSIONS.contains(ext)) {
            throw new InvalidBookingException(
                    "Unsupported document type. Allowed formats: .pdf, .doc, .docx, .txt, .png, .jpg, .jpeg."
            );
        }

        String id = UUID.randomUUID().toString();
        String safeFilename = sanitizeFilename(rawName);
        String storedFilename = id + "_" + safeFilename;

        Path docsDir = uploadRoot.resolve("docs").normalize();
        saveFile(file, docsDir, storedFilename);

        String fileUrl = ServletUriComponentsBuilder.fromCurrentContextPath()
                .path("/uploads/docs/")
                .path(storedFilename)
                .toUriString();

        return new StoredFileResult(id, rawName, fileUrl);
    }

    public StoredFileResult storeScreenshot(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new InvalidBookingException("Screenshot image file is required and must not be empty.");
        }
        String rawName = extractFileName(file.getOriginalFilename(), "screenshot.png");
        String ext = resolveImageExtension(file.getContentType(), rawName);
        if (!ALLOWED_IMAGE_EXTENSIONS.contains(ext)) {
            throw new InvalidBookingException(
                    "Unsupported screenshot image type. Allowed formats: PNG, JPG, JPEG, WEBP."
            );
        }

        String id = UUID.randomUUID().toString();
        String storedFilename = id + "." + ext;

        Path screenshotsDir = uploadRoot.resolve("screenshots").normalize();
        saveFile(file, screenshotsDir, storedFilename);

        String fileUrl = ServletUriComponentsBuilder.fromCurrentContextPath()
                .path("/uploads/screenshots/")
                .path(storedFilename)
                .toUriString();

        return new StoredFileResult(id, rawName, fileUrl);
    }

    public void deleteUploadedFileByUrl(String subDir, String url) {
        if (url == null || url.isBlank()) {
            return;
        }
        String marker = "/uploads/" + subDir + "/";
        int idx = url.indexOf(marker);
        if (idx < 0) {
            return;
        }
        String filename = url.substring(idx + marker.length());
        if (filename.isBlank() || filename.contains("/") || filename.contains("\\") || filename.contains("..")) {
            return;
        }
        Path targetDir = uploadRoot.resolve(subDir).normalize();
        Path targetFile = targetDir.resolve(filename).normalize();
        if (targetFile.startsWith(targetDir)) {
            try {
                Files.deleteIfExists(targetFile);
            } catch (IOException ignored) {
                // Best-effort local cleanup
            }
        }
    }

    private void saveFile(MultipartFile file, Path targetDir, String storedFilename) {
        try {
            Files.createDirectories(targetDir);
            Path targetFile = targetDir.resolve(storedFilename).normalize();
            if (!targetFile.startsWith(targetDir)) {
                throw new InvalidBookingException("Invalid target filename.");
            }
            try (InputStream in = file.getInputStream()) {
                Files.copy(in, targetFile, StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to store uploaded file.", ex);
        }
    }

    private String extractFileName(String originalFilename, String fallback) {
        if (originalFilename == null || originalFilename.isBlank()) {
            return fallback;
        }
        String clean = Paths.get(originalFilename).getFileName().toString().trim();
        return clean.isEmpty() ? fallback : clean;
    }

    private String sanitizeFilename(String name) {
        String sanitized = name.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (sanitized.length() > 80) {
            String ext = extractExtension(sanitized);
            String base = sanitized.substring(0, Math.max(1, 70 - ext.length()));
            return ext.isEmpty() ? base : base + "." + ext;
        }
        return sanitized;
    }

    private String extractExtension(String filename) {
        int dot = filename.lastIndexOf('.');
        if (dot < 0 || dot == filename.length() - 1) {
            return "";
        }
        return filename.substring(dot + 1).toLowerCase(Locale.ROOT);
    }

    private String resolveImageExtension(String contentType, String filename) {
        if (contentType != null) {
            String lower = contentType.toLowerCase(Locale.ROOT);
            if (lower.startsWith("image/png")) return "png";
            if (lower.startsWith("image/jpeg") || lower.startsWith("image/jpg")) return "jpg";
            if (lower.startsWith("image/webp")) return "webp";
        }
        return extractExtension(filename);
    }

    public record StoredFileResult(String id, String originalFilename, String url) {
    }
}
