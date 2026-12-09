package com.gamagerecruiters.booking.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDate;

/**
 * Per-date pessimistic lock anchor so concurrent booking requests
 * for the same date serialize cleanly before overlap checks and inserts.
 */
@Entity
@Table(name = "booking_date_locks")
public class BookingDateLock {

    @Id
    @Column(name = "booking_date", nullable = false, updatable = false)
    private LocalDate bookingDate;

    public BookingDateLock() {
    }

    public BookingDateLock(LocalDate bookingDate) {
        this.bookingDate = bookingDate;
    }

    public LocalDate getBookingDate() {
        return bookingDate;
    }

    public void setBookingDate(LocalDate bookingDate) {
        this.bookingDate = bookingDate;
    }
}
