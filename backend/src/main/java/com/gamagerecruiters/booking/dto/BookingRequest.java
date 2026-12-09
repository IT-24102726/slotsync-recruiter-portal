package com.gamagerecruiters.booking.dto;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import com.gamagerecruiters.booking.config.FlexibleLocalTimeDeserializer;
import com.gamagerecruiters.booking.model.BookingType;
import com.gamagerecruiters.booking.model.MeetingPlatform;
import com.gamagerecruiters.booking.validation.HttpUrl;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.time.LocalTime;

public record BookingRequest(
        @NotBlank(message = "Title is required.")
        @Size(max = 150, message = "Title must not exceed 150 characters.")
        String title,

        @NotNull(message = "Booking type is required.")
        BookingType type,

        @NotNull(message = "Booking date is required.")
        @JsonFormat(pattern = "yyyy-MM-dd")
        LocalDate bookingDate,

        @NotNull(message = "Start time is required.")
        @JsonDeserialize(using = FlexibleLocalTimeDeserializer.class)
        @JsonFormat(pattern = "HH:mm")
        LocalTime startTime,

        @NotNull(message = "End time is required.")
        @JsonDeserialize(using = FlexibleLocalTimeDeserializer.class)
        @JsonFormat(pattern = "HH:mm")
        LocalTime endTime,

        MeetingPlatform meetingPlatform,

        @HttpUrl
        @Size(max = 500, message = "Meeting URL must not exceed 500 characters.")
        String meetingUrl,

        @Size(max = 100, message = "Attendee name must not exceed 100 characters.")
        String attendeeName,

        @Size(max = 500, message = "Notes must not exceed 500 characters.")
        String notes
) {
}
