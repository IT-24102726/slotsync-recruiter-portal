package com.gamagerecruiters.booking.model;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.gamagerecruiters.booking.BookingApplication;
import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;

@Entity
@Table(
    name = "bookings",
    indexes = {
        @Index(name = "idx_bookings_date_start", columnList = "booking_date, start_time, end_time")
    }
)
public class Booking {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank(message = "Title is required.")
    @Size(max = 150, message = "Title must not exceed 150 characters.")
    @Column(nullable = false, length = 150)
    private String title;

    @NotNull(message = "Booking type is required.")
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private BookingType type;

    @NotNull(message = "Booking date is required.")
    @Column(name = "booking_date", nullable = false)
    @JsonFormat(pattern = "yyyy-MM-dd")
    private LocalDate bookingDate;

    @NotNull(message = "Start time is required.")
    @Column(name = "start_time", nullable = false)
    @JsonFormat(pattern = "HH:mm")
    private LocalTime startTime;

    @NotNull(message = "End time is required.")
    @Column(name = "end_time", nullable = false)
    @JsonFormat(pattern = "HH:mm")
    private LocalTime endTime;

    @Enumerated(EnumType.STRING)
    @Column(name = "meeting_platform", length = 30)
    private MeetingPlatform meetingPlatform;

    @Size(max = 500, message = "Meeting URL must not exceed 500 characters.")
    @Column(name = "meeting_url", length = 500)
    private String meetingUrl;

    @Size(max = 100, message = "Attendee name must not exceed 100 characters.")
    @Column(name = "attendee_name", length = 100)
    private String attendeeName;

    @Size(max = 500, message = "Notes must not exceed 500 characters.")
    @Column(length = 500)
    private String notes;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    @Column(nullable = false, columnDefinition = "boolean default false")
    private boolean completed = false;

    @Size(max = 1000, message = "Recording URL must not exceed 1000 characters.")
    @Column(name = "recording_url", length = 1000)
    private String recordingUrl;

    @Column(name = "doc_links_json", length = 4000)
    private String docLinksJson;

    @Column(name = "screenshot_urls_json", length = 4000)
    private String screenshotUrlsJson;

    @Size(max = 2000, message = "Summary notes must not exceed 2000 characters.")
    @Column(name = "summary_notes", length = 2000)
    private String summaryNotes;

    @PrePersist
    protected void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = OffsetDateTime.now(BookingApplication.COLOMBO_ZONE);
        }
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public BookingType getType() {
        return type;
    }

    public void setType(BookingType type) {
        this.type = type;
    }

    public LocalDate getBookingDate() {
        return bookingDate;
    }

    public void setBookingDate(LocalDate bookingDate) {
        this.bookingDate = bookingDate;
    }

    public LocalTime getStartTime() {
        return startTime;
    }

    public void setStartTime(LocalTime startTime) {
        this.startTime = startTime;
    }

    public LocalTime getEndTime() {
        return endTime;
    }

    public void setEndTime(LocalTime endTime) {
        this.endTime = endTime;
    }

    public MeetingPlatform getMeetingPlatform() {
        return meetingPlatform;
    }

    public void setMeetingPlatform(MeetingPlatform meetingPlatform) {
        this.meetingPlatform = meetingPlatform;
    }

    public String getMeetingUrl() {
        return meetingUrl;
    }

    public void setMeetingUrl(String meetingUrl) {
        this.meetingUrl = meetingUrl;
    }

    public String getAttendeeName() {
        return attendeeName;
    }

    public void setAttendeeName(String attendeeName) {
        this.attendeeName = attendeeName;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(OffsetDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public boolean isCompleted() {
        return completed;
    }

    public void setCompleted(boolean completed) {
        this.completed = completed;
    }

    public String getRecordingUrl() {
        return recordingUrl;
    }

    public void setRecordingUrl(String recordingUrl) {
        this.recordingUrl = recordingUrl;
    }

    public String getDocLinksJson() {
        return docLinksJson;
    }

    public void setDocLinksJson(String docLinksJson) {
        this.docLinksJson = docLinksJson;
    }

    public String getScreenshotUrlsJson() {
        return screenshotUrlsJson;
    }

    public void setScreenshotUrlsJson(String screenshotUrlsJson) {
        this.screenshotUrlsJson = screenshotUrlsJson;
    }

    public String getSummaryNotes() {
        return summaryNotes;
    }

    public void setSummaryNotes(String summaryNotes) {
        this.summaryNotes = summaryNotes;
    }
}
