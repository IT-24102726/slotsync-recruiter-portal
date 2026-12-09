package com.gamagerecruiters.booking.repository;

import com.gamagerecruiters.booking.model.BookingDateLock;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Optional;

public interface BookingDateLockRepository extends JpaRepository<BookingDateLock, LocalDate> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT l FROM BookingDateLock l WHERE l.bookingDate = :bookingDate")
    Optional<BookingDateLock> findByBookingDateForUpdate(@Param("bookingDate") LocalDate bookingDate);

    @Modifying
    @Query(value = "MERGE INTO booking_date_locks (booking_date) KEY (booking_date) VALUES (:bookingDate)", nativeQuery = true)
    void ensureDateLockRow(@Param("bookingDate") LocalDate bookingDate);
}
