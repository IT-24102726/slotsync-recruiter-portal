package com.gamagerecruiters.booking.config;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.exc.InvalidFormatException;

import java.io.IOException;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;

/**
 * Accepts both HH:mm and HH:mm:ss time strings in JSON requests.
 */
public class FlexibleLocalTimeDeserializer extends JsonDeserializer<LocalTime> {

    private static final DateTimeFormatter HH_MM = DateTimeFormatter.ofPattern("HH:mm");
    private static final DateTimeFormatter HH_MM_SS = DateTimeFormatter.ofPattern("HH:mm:ss");

    @Override
    public LocalTime deserialize(JsonParser p, DeserializationContext ctxt) throws IOException {
        String value = p.getValueAsString();
        if (value == null || value.isBlank()) {
            return null;
        }
        String trimmed = value.trim();
        try {
            if (trimmed.length() == 5) {
                return LocalTime.parse(trimmed, HH_MM);
            }
            if (trimmed.length() == 8) {
                return LocalTime.parse(trimmed, HH_MM_SS);
            }
            return LocalTime.parse(trimmed);
        } catch (DateTimeParseException ex) {
            throw InvalidFormatException.from(p, "Time must be in HH:mm format (e.g., 10:30).", trimmed, LocalTime.class);
        }
    }
}
