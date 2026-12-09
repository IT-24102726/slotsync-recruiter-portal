package com.gamagerecruiters.booking.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.gamagerecruiters.booking.BookingApplication;
import com.gamagerecruiters.booking.dto.BookingArtifactsRequest;
import com.gamagerecruiters.booking.dto.BookingRequest;
import com.gamagerecruiters.booking.dto.TimeSlotDto;
import com.gamagerecruiters.booking.exception.BookingNotFoundException;
import com.gamagerecruiters.booking.exception.InvalidBookingException;
import com.gamagerecruiters.booking.model.Booking;
import com.gamagerecruiters.booking.repository.BookingRepository;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.dao.ConcurrencyFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

@Service
public class BookingService {

    private static final int MAX_LOCK_RETRIES = 5;

    private final BookingRepository bookingRepository;
    private final BookingLockHelper bookingLockHelper;
    private final WorkspaceStorageService workspaceStorageService;
    private final ObjectMapper objectMapper;

    public BookingService(
            BookingRepository bookingRepository,
            BookingLockHelper bookingLockHelper,
            WorkspaceStorageService workspaceStorageService,
            ObjectMapper objectMapper
    ) {
        this.bookingRepository = bookingRepository;
        this.bookingLockHelper = bookingLockHelper;
        this.workspaceStorageService = workspaceStorageService;
        this.objectMapper = objectMapper;
    }

    @Transactional(readOnly = true)
    public List<Booking> getBookingsByDate(LocalDate date) {
        LocalDate targetDate = date != null ? date : LocalDate.now(BookingApplication.COLOMBO_ZONE);
        return bookingRepository.findByBookingDateOrderByStartTimeAscEndTimeAsc(targetDate);
    }

    @Transactional(readOnly = true)
    public List<Booking> getAllBookings() {
        return bookingRepository.findAllByOrderByBookingDateDescStartTimeAscEndTimeAsc();
    }

    public Booking createBooking(BookingRequest request) {
        LocalDate todayColombo = LocalDate.now(BookingApplication.COLOMBO_ZONE);
        if (request.bookingDate().isBefore(todayColombo)) {
            throw new InvalidBookingException("Cannot book a slot on a past date (Asia/Colombo).");
        }
        LocalTime nowColomboMinute = LocalTime.now(BookingApplication.COLOMBO_ZONE).truncatedTo(ChronoUnit.MINUTES);
        if (request.bookingDate().isEqual(todayColombo) && request.startTime().isBefore(nowColomboMinute)) {
            throw new InvalidBookingException("Cannot book a start time that has already passed today (Asia/Colombo).");
        }
        if (!request.endTime().isAfter(request.startTime())) {
            throw new InvalidBookingException("End time must be strictly after start time on the same date.");
        }

        for (int attempt = 1; attempt <= MAX_LOCK_RETRIES; attempt++) {
            try {
                bookingLockHelper.ensureDateLockRow(request.bookingDate());
                return bookingLockHelper.createBookingAtomically(request);
            } catch (ConcurrencyFailureException ex) {
                if (attempt == MAX_LOCK_RETRIES) {
                    throw ex;
                }
                sleepBriefly(attempt);
            }
        }
        throw new CannotAcquireLockException("Unable to acquire booking lock after retries.");
    }

    @Transactional
    public Booking toggleBookingCompletion(Long id) {
        Booking booking = bookingRepository.findById(id)
                .orElseThrow(() -> new BookingNotFoundException(id));
        booking.setCompleted(!booking.isCompleted());
        return bookingRepository.save(booking);
    }

    @Transactional
    public Booking updateBookingArtifacts(Long id, BookingArtifactsRequest request) {
        Booking booking = bookingRepository.findById(id)
                .orElseThrow(() -> new BookingNotFoundException(id));
        booking.setRecordingUrl(normalizeBlank(request.recordingUrl()));
        booking.setDocLinksJson(normalizeBlank(request.docLinksJson()));
        booking.setScreenshotUrlsJson(normalizeBlank(request.screenshotUrlsJson()));
        booking.setSummaryNotes(normalizeBlank(request.summaryNotes()));
        return bookingRepository.save(booking);
    }

    @Transactional
    public Booking addDocumentUpload(Long id, MultipartFile file, String title) {
        Booking booking = bookingRepository.findById(id)
                .orElseThrow(() -> new BookingNotFoundException(id));

        WorkspaceStorageService.StoredFileResult stored = workspaceStorageService.storeDocument(file);
        String effectiveTitle = (title == null || title.isBlank())
                ? stored.originalFilename()
                : title.trim();

        List<Map<String, Object>> docs = readArtifactList(booking.getDocLinksJson());
        Map<String, Object> item = new LinkedHashMap<>();
        item.put("id", stored.id());
        item.put("title", effectiveTitle);
        item.put("url", stored.url());
        item.put("isFile", true);
        docs.add(item);

        booking.setDocLinksJson(writeArtifactList(docs));
        return bookingRepository.save(booking);
    }

    @Transactional
    public Booking deleteDocumentArtifact(Long id, String itemId) {
        Booking booking = bookingRepository.findById(id)
                .orElseThrow(() -> new BookingNotFoundException(id));

        List<Map<String, Object>> docs = readArtifactList(booking.getDocLinksJson());
        List<Map<String, Object>> remaining = new ArrayList<>();
        for (Map<String, Object> doc : docs) {
            if (Objects.equals(String.valueOf(doc.get("id")), itemId)) {
                Object urlObj = doc.get("url");
                if (urlObj instanceof String urlStr) {
                    workspaceStorageService.deleteUploadedFileByUrl("docs", urlStr);
                }
            } else {
                remaining.add(doc);
            }
        }

        booking.setDocLinksJson(remaining.isEmpty() ? null : writeArtifactList(remaining));
        return bookingRepository.save(booking);
    }

    @Transactional
    public Booking addScreenshotUpload(Long id, MultipartFile file, String caption) {
        Booking booking = bookingRepository.findById(id)
                .orElseThrow(() -> new BookingNotFoundException(id));

        WorkspaceStorageService.StoredFileResult stored = workspaceStorageService.storeScreenshot(file);
        String effectiveCaption = (caption == null || caption.isBlank())
                ? stored.originalFilename()
                : caption.trim();

        List<Map<String, Object>> shots = readArtifactList(booking.getScreenshotUrlsJson());
        Map<String, Object> item = new LinkedHashMap<>();
        item.put("id", stored.id());
        item.put("caption", effectiveCaption);
        item.put("url", stored.url());
        shots.add(item);

        booking.setScreenshotUrlsJson(writeArtifactList(shots));
        return bookingRepository.save(booking);
    }

    @Transactional
    public Booking deleteScreenshotArtifact(Long id, String itemId) {
        Booking booking = bookingRepository.findById(id)
                .orElseThrow(() -> new BookingNotFoundException(id));

        List<Map<String, Object>> shots = readArtifactList(booking.getScreenshotUrlsJson());
        List<Map<String, Object>> remaining = new ArrayList<>();
        for (Map<String, Object> shot : shots) {
            if (Objects.equals(String.valueOf(shot.get("id")), itemId)) {
                Object urlObj = shot.get("url");
                if (urlObj instanceof String urlStr) {
                    workspaceStorageService.deleteUploadedFileByUrl("screenshots", urlStr);
                }
            } else {
                remaining.add(shot);
            }
        }

        booking.setScreenshotUrlsJson(remaining.isEmpty() ? null : writeArtifactList(remaining));
        return bookingRepository.save(booking);
    }

    private List<Map<String, Object>> readArtifactList(String rawJson) {
        if (rawJson == null || rawJson.isBlank()) {
            return new ArrayList<>();
        }
        try {
            return objectMapper.readValue(rawJson, new TypeReference<>() {});
        } catch (IOException ex) {
            return new ArrayList<>();
        }
    }

    private String writeArtifactList(List<Map<String, Object>> items) {
        try {
            return objectMapper.writeValueAsString(items);
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to serialize workspace artifacts.", ex);
        }
    }

    private String normalizeBlank(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }

    @Transactional
    public void deleteBooking(Long id) {
        if (!bookingRepository.existsById(id)) {
            throw new BookingNotFoundException(id);
        }
        bookingRepository.deleteById(id);
    }

    @Transactional(readOnly = true)
    public TimeSlotDto getNextAvailableSlot(LocalDate date, int durationMinutes) {
        if (durationMinutes <= 0 || durationMinutes > 600) {
            throw new InvalidBookingException("durationMinutes must be between 1 and 600.");
        }
        LocalDate todayColombo = LocalDate.now(BookingApplication.COLOMBO_ZONE);
        LocalDate targetDate = date != null ? date : todayColombo;
        if (targetDate.isBefore(todayColombo)) {
            return null;
        }
        List<Booking> dayBookings = bookingRepository.findByBookingDateOrderByStartTimeAscEndTimeAsc(targetDate);
        LocalTime earliestStart = bookingLockHelper.computeEarliestStartForDate(targetDate);
        return bookingLockHelper.findEarliestSlotInWorkingHours(dayBookings, durationMinutes, earliestStart);
    }

    private void sleepBriefly(int attempt) {
        try {
            Thread.sleep(15L * attempt);
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
        }
    }
}
