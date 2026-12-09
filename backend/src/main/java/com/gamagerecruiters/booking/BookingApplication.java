package com.gamagerecruiters.booking;

import jakarta.annotation.PostConstruct;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

import java.time.ZoneId;
import java.util.TimeZone;

@SpringBootApplication
public class BookingApplication {

    public static final ZoneId COLOMBO_ZONE = ZoneId.of("Asia/Colombo");

    public static void main(String[] args) {
        TimeZone.setDefault(TimeZone.getTimeZone(COLOMBO_ZONE));
        SpringApplication.run(BookingApplication.class, args);
    }

    @PostConstruct
    public void initTimezone() {
        TimeZone.setDefault(TimeZone.getTimeZone(COLOMBO_ZONE));
    }
}
