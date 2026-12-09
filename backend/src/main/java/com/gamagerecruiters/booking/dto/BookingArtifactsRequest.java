package com.gamagerecruiters.booking.dto;

import com.gamagerecruiters.booking.validation.HttpUrl;
import jakarta.validation.constraints.Size;

public record BookingArtifactsRequest(
        @HttpUrl
        @Size(max = 1000, message = "Recording URL must not exceed 1000 characters.")
        String recordingUrl,

        @Size(max = 4000, message = "Document links payload must not exceed 4000 characters.")
        String docLinksJson,

        @Size(max = 4000, message = "Screenshot URLs payload must not exceed 4000 characters.")
        String screenshotUrlsJson,

        @Size(max = 2000, message = "Summary notes must not exceed 2000 characters.")
        String summaryNotes
) {
}
