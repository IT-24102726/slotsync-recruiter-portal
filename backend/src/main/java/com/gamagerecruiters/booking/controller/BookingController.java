package com.gamagerecruiters.booking.controller;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.gamagerecruiters.booking.dto.ApiErrorResponse;
import com.gamagerecruiters.booking.dto.BookingArtifactsRequest;
import com.gamagerecruiters.booking.dto.BookingRequest;
import com.gamagerecruiters.booking.dto.TimeSlotDto;
import com.gamagerecruiters.booking.model.Booking;
import com.gamagerecruiters.booking.service.BookingService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/bookings")
@Tag(name = "Bookings", description = "Shared Asia/Colombo interview & meeting slot scheduling endpoints")
public class BookingController {

    private final BookingService bookingService;
    private final ObjectMapper objectMapper;

    public BookingController(BookingService bookingService, ObjectMapper objectMapper) {
        this.bookingService = bookingService;
        this.objectMapper = objectMapper;
    }

    @GetMapping
    @Operation(
            summary = "List bookings for a date",
            description = "Returns all bookings for the given date (defaults to today in Asia/Colombo) sorted ascending by startTime."
    )
    @ApiResponse(responseCode = "200", description = "Sorted bookings returned")
    public ResponseEntity<List<Booking>> getBookings(
            @Parameter(description = "Target date in YYYY-MM-DD format (defaults to today in Asia/Colombo)")
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate date
    ) {
        return ResponseEntity.ok(bookingService.getBookingsByDate(date));
    }

    @GetMapping("/all")
    @Operation(
            summary = "List all bookings across dates",
            description = "Returns all bookings across dates sorted by bookingDate descending, then startTime ascending."
    )
    @ApiResponse(responseCode = "200", description = "All bookings returned")
    public ResponseEntity<List<Booking>> getAllBookings() {
        return ResponseEntity.ok(bookingService.getAllBookings());
    }

    @PostMapping
    @Operation(
            summary = "Create a new booking",
            description = "Atomically checks for overlapping bookings on the target date in Asia/Colombo and saves if free."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "201", description = "Booking created"),
            @ApiResponse(
                    responseCode = "400",
                    description = "Validation error",
                    content = @Content(schema = @Schema(implementation = ApiErrorResponse.class))
            ),
            @ApiResponse(
                    responseCode = "409",
                    description = "Time slot conflict with suggested alternatives",
                    content = @Content(schema = @Schema(implementation = ApiErrorResponse.class))
            )
    })
    public ResponseEntity<Booking> createBooking(@Valid @RequestBody BookingRequest request) {
        Booking created = bookingService.createBooking(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PutMapping("/{id}/artifacts")
    @Operation(summary = "Update post-meeting workspace artifacts")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Workspace artifacts saved"),
            @ApiResponse(
                    responseCode = "400",
                    description = "Validation error",
                    content = @Content(schema = @Schema(implementation = ApiErrorResponse.class))
            ),
            @ApiResponse(
                    responseCode = "404",
                    description = "Booking not found",
                    content = @Content(schema = @Schema(implementation = ApiErrorResponse.class))
            )
    })
    public ResponseEntity<Booking> updateBookingArtifacts(
            @PathVariable Long id,
            @Valid @RequestBody BookingArtifactsRequest request
    ) {
        return ResponseEntity.ok(bookingService.updateBookingArtifacts(id, request));
    }

    @PostMapping(value = "/{id}/documents", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Upload a document or PDF to a booking workspace")
    public ResponseEntity<Booking> uploadDocument(
            @PathVariable Long id,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "title", required = false) String title
    ) {
        return ResponseEntity.ok(bookingService.addDocumentUpload(id, file, title));
    }

    @DeleteMapping("/{id}/documents/{itemId}")
    @Operation(summary = "Remove a document from a booking workspace")
    public ResponseEntity<Booking> deleteDocument(
            @PathVariable Long id,
            @PathVariable String itemId
    ) {
        return ResponseEntity.ok(bookingService.deleteDocumentArtifact(id, itemId));
    }

    @PostMapping(value = "/{id}/screenshots", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Upload a screenshot image to a booking workspace")
    public ResponseEntity<Booking> uploadScreenshot(
            @PathVariable Long id,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "caption", required = false) String caption
    ) {
        return ResponseEntity.ok(bookingService.addScreenshotUpload(id, file, caption));
    }

    @DeleteMapping("/{id}/screenshots/{itemId}")
    @Operation(summary = "Remove a screenshot from a booking workspace")
    public ResponseEntity<Booking> deleteScreenshot(
            @PathVariable Long id,
            @PathVariable String itemId
    ) {
        return ResponseEntity.ok(bookingService.deleteScreenshotArtifact(id, itemId));
    }

    @PatchMapping("/{id}/complete")
    @Operation(summary = "Toggle booking completion status")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Booking completion toggled"),
            @ApiResponse(
                    responseCode = "404",
                    description = "Booking not found",
                    content = @Content(schema = @Schema(implementation = ApiErrorResponse.class))
            )
    })
    public ResponseEntity<Booking> toggleBookingCompletion(@PathVariable Long id) {
        return ResponseEntity.ok(bookingService.toggleBookingCompletion(id));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Cancel a booking by ID")
    @ApiResponses({
            @ApiResponse(responseCode = "204", description = "Booking deleted"),
            @ApiResponse(
                    responseCode = "404",
                    description = "Booking not found",
                    content = @Content(schema = @Schema(implementation = ApiErrorResponse.class))
            )
    })
    public ResponseEntity<Void> deleteBooking(@PathVariable Long id) {
        bookingService.deleteBooking(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping(value = "/next-slot", produces = MediaType.APPLICATION_JSON_VALUE)
    @Operation(
            summary = "Find next available slot",
            description = "Scans working hours (08:00 to 18:00 Asia/Colombo) on the requested date and returns the earliest free slot of durationMinutes (or null if fully booked)."
    )
    @ApiResponse(responseCode = "200", description = "Earliest available TimeSlotDto or null if fully booked")
    public ResponseEntity<String> getNextAvailableSlot(
            @Parameter(description = "Target date in YYYY-MM-DD format (defaults to today in Asia/Colombo)")
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate date,
            @Parameter(description = "Desired slot length in minutes (default 30)")
            @RequestParam(defaultValue = "30")
            int durationMinutes
    ) throws JsonProcessingException {
        TimeSlotDto nextSlot = bookingService.getNextAvailableSlot(date, durationMinutes);
        String json = nextSlot == null ? "null" : objectMapper.writeValueAsString(nextSlot);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_JSON)
                .body(json);
    }
}
