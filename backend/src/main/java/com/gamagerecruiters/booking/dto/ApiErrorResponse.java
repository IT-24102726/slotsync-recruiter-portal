package com.gamagerecruiters.booking.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;
import java.util.Map;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiErrorResponse(
        int status,
        String error,
        String message,
        Map<String, String> fieldErrors,
        List<TimeSlotDto> suggestedSlots
) {
    public static ApiErrorResponse validationError(String message) {
        return new ApiErrorResponse(400, "Validation Error", message, null, null);
    }

    public static ApiErrorResponse validationError(String message, Map<String, String> fieldErrors) {
        return new ApiErrorResponse(400, "Validation Error", message, fieldErrors, null);
    }

    public static ApiErrorResponse conflict(String message, List<TimeSlotDto> suggestedSlots) {
        return new ApiErrorResponse(409, "Conflict", message, null, suggestedSlots);
    }

    public static ApiErrorResponse notFound(String message) {
        return new ApiErrorResponse(404, "Not Found", message, null, null);
    }

    public static ApiErrorResponse payloadTooLarge(String message) {
        return new ApiErrorResponse(413, "Payload Too Large", message, null, null);
    }
}
