package com.gamagerecruiters.booking.service;

import com.gamagerecruiters.booking.BookingApplication;
import com.gamagerecruiters.booking.dto.BookingRequest;
import com.gamagerecruiters.booking.dto.TimeSlotDto;
import com.gamagerecruiters.booking.exception.BookingConflictException;
import com.gamagerecruiters.booking.model.Booking;
import com.gamagerecruiters.booking.repository.BookingDateLockRepository;
import com.gamagerecruiters.booking.repository.BookingRepository;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;

@Service
public class BookingLockHelper {

    public static final LocalTime WORK_START = LocalTime.of(8, 0);
    public static final LocalTime WORK_END = LocalTime.of(18, 0);
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm");

    private final BookingRepository bookingRepository;
    private final BookingDateLockRepository bookingDateLockRepository;

    public BookingLockHelper(
            BookingRepository bookingRepository,
            BookingDateLockRepository bookingDateLockRepository
    ) {
        this.bookingRepository = bookingRepository;
        this.bookingDateLockRepository = bookingDateLockRepository;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void ensureDateLockRow(LocalDate bookingDate) {
        try {
            bookingDateLockRepository.ensureDateLockRow(bookingDate);
        } catch (DataIntegrityViolationException ignored) {
            // Another concurrent transaction is inserting or has inserted the lock row.
        }
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Booking createBookingAtomically(BookingRequest request) {
        LocalDate date = request.bookingDate();
        LocalTime startTime = request.startTime();
        LocalTime endTime = request.endTime();

        // Acquire exclusive pessimistic write lock on the date anchor row.
        // If another transaction is still committing the initial lock row, retry via CannotAcquireLockException.
        bookingDateLockRepository.findByBookingDateForUpdate(date)
                .orElseThrow(() -> new CannotAcquireLockException("Date lock row not yet visible for " + date));

        List<Booking> overlapping = bookingRepository.findOverlappingBookings(date, startTime, endTime);
        if (!overlapping.isEmpty()) {
            Booking firstConflict = overlapping.get(0);
            String conflictMessage = String.format(
                    "Time slot conflicts with an existing booking (%s - %s).",
                    firstConflict.getStartTime().format(TIME_FMT),
                    firstConflict.getEndTime().format(TIME_FMT)
            );
            List<Booking> dayBookings = bookingRepository.findByBookingDateOrderByStartTimeAscEndTimeAsc(date);
            int durationMinutes = (int) Duration.between(startTime, endTime).toMinutes();
            LocalTime earliestAllowed = computeEarliestStartForDate(date);
            List<TimeSlotDto> suggestedSlots = findSuggestedSlots(dayBookings, startTime, durationMinutes, 3, earliestAllowed);
            throw new BookingConflictException(conflictMessage, suggestedSlots);
        }

        Booking booking = new Booking();
        booking.setTitle(request.title().trim());
        booking.setType(request.type());
        booking.setBookingDate(date);
        booking.setStartTime(startTime);
        booking.setEndTime(endTime);
        booking.setMeetingPlatform(request.meetingPlatform());
        booking.setMeetingUrl(normalizeBlank(request.meetingUrl()));
        booking.setAttendeeName(normalizeBlank(request.attendeeName()));
        booking.setNotes(normalizeBlank(request.notes()));
        booking.setCreatedAt(OffsetDateTime.now(BookingApplication.COLOMBO_ZONE));

        return bookingRepository.save(booking);
    }

    public LocalTime computeEarliestStartForDate(LocalDate targetDate) {
        LocalDate todayColombo = LocalDate.now(BookingApplication.COLOMBO_ZONE);
        if (!targetDate.isEqual(todayColombo)) {
            return WORK_START;
        }
        LocalTime nowColombo = LocalTime.now(BookingApplication.COLOMBO_ZONE);
        int totalMins = nowColombo.getHour() * 60 + nowColombo.getMinute() + (nowColombo.getSecond() > 0 ? 1 : 0);
        int roundedMins = ((totalMins + 14) / 15) * 15;
        if (roundedMins >= 24 * 60) {
            return null;
        }
        LocalTime roundedToday = LocalTime.of(roundedMins / 60, roundedMins % 60);
        return roundedToday.isAfter(WORK_START) ? roundedToday : WORK_START;
    }

    public List<TimeSlotDto> findSuggestedSlots(
            List<Booking> dayBookings,
            LocalTime preferredStart,
            int durationMinutes,
            int maxSuggestions,
            LocalTime earliestAllowed
    ) {
        if (durationMinutes <= 0 || earliestAllowed == null) {
            return List.of();
        }
        int workStartMin = Math.max(toMinutes(WORK_START), toMinutes(earliestAllowed));
        int workEndMin = toMinutes(WORK_END);
        int prefStartMin = toMinutes(preferredStart);

        List<TimeSlotDto> suggestions = new ArrayList<>();

        int forwardStart = Math.max(workStartMin, prefStartMin);
        if (forwardStart < workEndMin) {
            collectFreeSlots(dayBookings, forwardStart, workEndMin, durationMinutes, maxSuggestions, suggestions);
        }

        if (suggestions.size() < maxSuggestions && prefStartMin > workStartMin) {
            int earlierEnd = Math.min(workEndMin, prefStartMin);
            collectFreeSlots(dayBookings, workStartMin, earlierEnd, durationMinutes, maxSuggestions, suggestions);
        }

        if (suggestions.isEmpty() && prefStartMin >= workEndMin) {
            int eveningStart = Math.max(workStartMin, prefStartMin);
            collectFreeSlots(dayBookings, eveningStart, 23 * 60 + 59, durationMinutes, maxSuggestions, suggestions);
        }

        return suggestions;
    }

    public TimeSlotDto findEarliestSlotInWorkingHours(
            List<Booking> dayBookings,
            int durationMinutes,
            LocalTime earliestStart
    ) {
        if (earliestStart == null) {
            return null;
        }
        int startMin = Math.max(toMinutes(WORK_START), toEndMinutes(earliestStart));
        int endMin = toMinutes(WORK_END);
        if (startMin + durationMinutes > endMin) {
            return null;
        }
        List<TimeSlotDto> slots = new ArrayList<>();
        collectFreeSlots(dayBookings, startMin, endMin, durationMinutes, 1, slots);
        return slots.isEmpty() ? null : slots.get(0);
    }

    private void collectFreeSlots(
            List<Booking> dayBookings,
            int windowStartMin,
            int windowEndMin,
            int durationMinutes,
            int limit,
            List<TimeSlotDto> out
    ) {
        int cursor = windowStartMin;
        while (cursor + durationMinutes <= windowEndMin && out.size() < limit) {
            int candidateEnd = cursor + durationMinutes;
            int conflictEnd = -1;
            for (Booking booking : dayBookings) {
                int bStart = toMinutes(booking.getStartTime());
                int bEnd = toEndMinutes(booking.getEndTime());
                if (bStart < candidateEnd && bEnd > cursor) {
                    conflictEnd = Math.max(conflictEnd, bEnd);
                }
            }
            if (conflictEnd > cursor) {
                cursor = conflictEnd;
            } else {
                TimeSlotDto slot = new TimeSlotDto(fromMinutes(cursor), fromMinutes(candidateEnd));
                if (!out.contains(slot)) {
                    out.add(slot);
                }
                cursor = candidateEnd;
            }
        }
    }

    private int toMinutes(LocalTime time) {
        return time.getHour() * 60 + time.getMinute();
    }

    private int toEndMinutes(LocalTime time) {
        int base = toMinutes(time);
        return time.getSecond() > 0 || time.getNano() > 0 ? base + 1 : base;
    }

    private LocalTime fromMinutes(int totalMinutes) {
        return LocalTime.of(totalMinutes / 60, totalMinutes % 60);
    }

    private String normalizeBlank(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }
}
