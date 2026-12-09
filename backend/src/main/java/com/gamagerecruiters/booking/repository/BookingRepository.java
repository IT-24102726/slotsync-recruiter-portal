package com.gamagerecruiters.booking.repository;

import com.gamagerecruiters.booking.model.Booking;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

public interface BookingRepository extends JpaRepository<Booking, Long> {

    List<Booking> findByBookingDateOrderByStartTimeAscEndTimeAsc(LocalDate bookingDate);

    List<Booking> findAllByOrderByBookingDateDescStartTimeAscEndTimeAsc();

    @Query("""
            SELECT b FROM Booking b
            WHERE b.bookingDate = :bookingDate
              AND b.startTime < :endTime
              AND b.endTime > :startTime
            ORDER BY b.startTime ASC, b.endTime ASC
            """)
    List<Booking> findOverlappingBookings(
            @Param("bookingDate") LocalDate bookingDate,
            @Param("startTime") LocalTime startTime,
            @Param("endTime") LocalTime endTime
    );
}
