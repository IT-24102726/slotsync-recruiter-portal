package com.gamagerecruiters.booking.exception;

import com.gamagerecruiters.booking.dto.TimeSlotDto;

import java.util.List;

public class BookingConflictException extends RuntimeException {

    private final List<TimeSlotDto> suggestedSlots;

    public BookingConflictException(String message, List<TimeSlotDto> suggestedSlots) {
        super(message);
        this.suggestedSlots = suggestedSlots;
    }

    public List<TimeSlotDto> getSuggestedSlots() {
        return suggestedSlots;
    }
}
