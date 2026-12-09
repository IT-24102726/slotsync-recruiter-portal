package com.gamagerecruiters.booking;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.gamagerecruiters.booking.dto.BookingArtifactsRequest;
import com.gamagerecruiters.booking.dto.BookingRequest;
import com.gamagerecruiters.booking.model.BookingType;
import com.gamagerecruiters.booking.model.MeetingPlatform;
import com.gamagerecruiters.booking.repository.BookingDateLockRepository;
import com.gamagerecruiters.booking.repository.BookingRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class BookingIntegrationTest {

    private static final ZoneId COLOMBO_ZONE = ZoneId.of("Asia/Colombo");
    private static final LocalDate TEST_DATE = LocalDate.now(COLOMBO_ZONE).plusDays(1);

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private BookingRepository bookingRepository;

    @Autowired
    private BookingDateLockRepository bookingDateLockRepository;

    @BeforeEach
    void cleanDatabase() {
        bookingRepository.deleteAll();
        bookingDateLockRepository.deleteAll();
    }

    @Test
    @DisplayName("1. Successful booking creation & chronological sorting by startTime")
    void shouldCreateBookingsAndReturnSortedChronologically() throws Exception {
        BookingRequest afternoon = request("Afternoon Sync", BookingType.MEETING, "15:00", "15:30", null, null);
        BookingRequest morning = request("Morning Interview", BookingType.INTERVIEW, "09:00", "09:45", MeetingPlatform.ZOOM, "https://zoom.us/j/123456");
        BookingRequest midday = request("Midday Debrief", BookingType.MEETING, "12:00", "12:30", null, null);

        mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(afternoon)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.title", is("Afternoon Sync")))
                .andExpect(jsonPath("$.createdAt").exists());

        mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(morning)))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(midday)))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/bookings").param("date", TEST_DATE.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(3)))
                .andExpect(jsonPath("$[0].startTime", is("09:00")))
                .andExpect(jsonPath("$[1].startTime", is("12:00")))
                .andExpect(jsonPath("$[2].startTime", is("15:00")));

        System.out.println("[PASS] Test 1: Successful booking & chronological sorting verified.");
    }

    @Test
    @DisplayName("2. Overlap rejection returns 409 Conflict with suggestedSlots")
    void shouldRejectOverlappingBookingsWithSuggestedSlots() throws Exception {
        BookingRequest base = request("Base Interview", BookingType.INTERVIEW, "10:00", "10:30", null, null);
        mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(base)))
                .andExpect(status().isCreated());

        // Partial end overlap: 10:15 - 10:45
        BookingRequest overlapEnd = request("Overlap End", BookingType.INTERVIEW, "10:15", "10:45", null, null);
        mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(overlapEnd)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status", is(409)))
                .andExpect(jsonPath("$.message", containsString("10:00 - 10:30")))
                .andExpect(jsonPath("$.suggestedSlots", hasSize(greaterThanOrEqualTo(1))))
                .andExpect(jsonPath("$.suggestedSlots[0].startTime", is("10:30")))
                .andExpect(jsonPath("$.suggestedSlots[0].endTime", is("11:00")));

        // Partial start overlap: 09:45 - 10:15
        BookingRequest overlapStart = request("Overlap Start", BookingType.MEETING, "09:45", "10:15", null, null);
        mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(overlapStart)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.suggestedSlots", hasSize(greaterThanOrEqualTo(1))));

        // Contained overlap: 10:05 - 10:25
        BookingRequest overlapInside = request("Overlap Inside", BookingType.MEETING, "10:05", "10:25", null, null);
        mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(overlapInside)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.suggestedSlots", hasSize(greaterThanOrEqualTo(1))));

        System.out.println("[PASS] Test 2: Overlap rejection (409 Conflict) and suggestedSlots verified.");
    }

    @Test
    @DisplayName("3. Back-to-back bookings are allowed with 201 Created")
    void shouldAllowBackToBackBookings() throws Exception {
        BookingRequest base = request("Core Slot", BookingType.INTERVIEW, "10:00", "10:30", null, null);
        mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(base)))
                .andExpect(status().isCreated());

        BookingRequest after = request("Immediately After", BookingType.INTERVIEW, "10:30", "11:00", null, null);
        mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(after)))
                .andExpect(status().isCreated());

        BookingRequest before = request("Immediately Before", BookingType.MEETING, "09:30", "10:00", null, null);
        mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(before)))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/bookings").param("date", TEST_DATE.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(3)));

        System.out.println("[PASS] Test 3: Back-to-back bookings (09:30-10:00, 10:00-10:30, 10:30-11:00) verified.");
    }

    @Test
    @DisplayName("4. Invalid time ranges and missing fields return 400 Bad Request")
    void shouldRejectInvalidTimeRangeAndMissingFields() throws Exception {
        // End before start: 10:30 - 10:00
        BookingRequest endBeforeStart = request("Backwards Slot", BookingType.INTERVIEW, "10:30", "10:00", null, null);
        mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(endBeforeStart)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status", is(400)))
                .andExpect(jsonPath("$.error", is("Validation Error")))
                .andExpect(jsonPath("$.message", is("End time must be strictly after start time on the same date.")));

        // Zero duration: 10:00 - 10:00
        BookingRequest zeroDuration = request("Zero Duration", BookingType.MEETING, "10:00", "10:00", null, null);
        mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(zeroDuration)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status", is(400)))
                .andExpect(jsonPath("$.message", is("End time must be strictly after start time on the same date.")));

        // Blank title
        BookingRequest blankTitle = request("   ", BookingType.INTERVIEW, "10:00", "10:30", null, null);
        mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(blankTitle)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status", is(400)));

        System.out.println("[PASS] Test 4: Invalid time range and blank field rejections (400 Bad Request) verified.");
    }

    @Test
    @DisplayName("5. Simultaneous concurrency race test: 5 threads for 14:00-14:30 -> 1 Created, 4 Conflict")
    void shouldAllowOnlyOneBookingUnderConcurrentRace() throws Exception {
        int threads = 5;
        ExecutorService executor = Executors.newFixedThreadPool(threads);
        CountDownLatch readyLatch = new CountDownLatch(threads);
        CountDownLatch startLatch = new CountDownLatch(1);
        List<Future<Integer>> futures = new ArrayList<>();

        String payload = objectMapper.writeValueAsString(
                request("Concurrent Race Slot", BookingType.INTERVIEW, "14:00", "14:30", MeetingPlatform.GOOGLE_MEET, "https://meet.google.com/abc-defg-hij")
        );

        for (int i = 0; i < threads; i++) {
            futures.add(executor.submit(() -> {
                readyLatch.countDown();
                startLatch.await();
                MvcResult result = mockMvc.perform(post("/api/bookings")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(payload))
                        .andReturn();
                return result.getResponse().getStatus();
            }));
        }

        assertThat(readyLatch.await(5, TimeUnit.SECONDS)).isTrue();
        startLatch.countDown();

        List<Integer> statuses = Collections.synchronizedList(new ArrayList<>());
        for (Future<Integer> future : futures) {
            statuses.add(future.get(15, TimeUnit.SECONDS));
        }
        executor.shutdown();

        long createdCount = statuses.stream().filter(code -> code == 201).count();
        long conflictCount = statuses.stream().filter(code -> code == 409).count();

        assertThat(createdCount).isEqualTo(1);
        assertThat(conflictCount).isEqualTo(4);
        assertThat(bookingRepository.findByBookingDateOrderByStartTimeAscEndTimeAsc(TEST_DATE)).hasSize(1);

        System.out.println("[PASS] Test 5: Concurrency race test (5 simultaneous requests -> 1x 201, 4x 409) verified.");
    }

    @Test
    @DisplayName("6. Optional video link validation & next-slot/delete endpoints")
    void shouldValidateOptionalMeetingUrlsAndSupportNextSlotAndDelete() throws Exception {
        // Without meetingUrl -> 201
        BookingRequest noUrl = request("In-Person Chat", BookingType.MEETING, "08:00", "08:30", MeetingPlatform.IN_PERSON, null);
        MvcResult createdRes = mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(noUrl)))
                .andExpect(status().isCreated())
                .andReturn();

        Long createdId = objectMapper.readTree(createdRes.getResponse().getContentAsString()).get("id").asLong();

        // Valid Zoom URL -> 201
        BookingRequest zoom = request("Zoom Screening", BookingType.INTERVIEW, "08:30", "09:00", MeetingPlatform.ZOOM, "https://zoom.us/j/987654321");
        mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(zoom)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.meetingUrl", is("https://zoom.us/j/987654321")));

        // Valid Google Meet URL -> 201
        BookingRequest meet = request("Meet Panel", BookingType.INTERVIEW, "09:00", "09:30", MeetingPlatform.GOOGLE_MEET, "https://meet.google.com/xyz-abcd-efg");
        mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(meet)))
                .andExpect(status().isCreated());

        // Valid MS Teams URL -> 201
        BookingRequest teams = request("Teams Sync", BookingType.MEETING, "09:30", "10:00", MeetingPlatform.MS_TEAMS, "https://teams.microsoft.com/l/meetup-join/19%3ameeting");
        mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(teams)))
                .andExpect(status().isCreated());

        // Malformed URL -> 400 Bad Request
        BookingRequest malformedUrl = request("Broken Link", BookingType.INTERVIEW, "11:00", "11:30", MeetingPlatform.ZOOM, "ftp://not-http.example/room");
        mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(malformedUrl)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status", is(400)));

        // Non-URL text -> 400 Bad Request
        BookingRequest invalidTextUrl = request("Invalid Text", BookingType.INTERVIEW, "11:00", "11:30", MeetingPlatform.ZOOM, "not a url");
        mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(invalidTextUrl)))
                .andExpect(status().isBadRequest());

        // Next slot should return 10:00 - 10:30 since 08:00-10:00 are booked
        mockMvc.perform(get("/api/bookings/next-slot")
                        .param("date", TEST_DATE.toString())
                        .param("durationMinutes", "30"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.startTime", is("10:00")))
                .andExpect(jsonPath("$.endTime", is("10:30")));

        // Delete existing booking -> 204, then second delete -> 404
        mockMvc.perform(delete("/api/bookings/{id}", createdId))
                .andExpect(status().isNoContent());

        mockMvc.perform(delete("/api/bookings/{id}", createdId))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status", is(404)));

        // Next slot after deleting 08:00-08:30 should now return 08:00-08:30
        mockMvc.perform(get("/api/bookings/next-slot")
                        .param("date", TEST_DATE.toString())
                        .param("durationMinutes", "30"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.startTime", is("08:00")))
                .andExpect(jsonPath("$.endTime", is("08:30")));

        // Fully booked day returns JSON null
        BookingRequest fullDay = request("All Day Block", BookingType.MEETING, "08:00", "18:00", null, null);
        bookingRepository.deleteAll();
        mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(fullDay)))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/bookings/next-slot")
                        .param("date", TEST_DATE.toString())
                        .param("durationMinutes", "30"))
                .andExpect(status().isOk())
                .andExpect(content().string("null"));

        System.out.println("[PASS] Test 6: Video URL validation, next-slot discovery, and DELETE verified.");
    }

    @Test
    @DisplayName("7. Past bookingDate (before today in Asia/Colombo) returns 400 Bad Request while GET remains viewable")
    void shouldRejectPastBookingDateWithBadRequest() throws Exception {
        LocalDate yesterdayColombo = LocalDate.now(COLOMBO_ZONE).minusDays(1);
        BookingRequest pastRequest = new BookingRequest(
                "Past Date Slot",
                BookingType.INTERVIEW,
                yesterdayColombo,
                LocalTime.parse("10:00"),
                LocalTime.parse("10:30"),
                null,
                null,
                "Candidate Past",
                "Should be rejected"
        );

        mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(pastRequest)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status", is(400)))
                .andExpect(jsonPath("$.error", is("Validation Error")))
                .andExpect(jsonPath("$.message", is("Cannot book a slot on a past date (Asia/Colombo).")));

        // Past dates remain viewable for historical reference on GET /api/bookings
        mockMvc.perform(get("/api/bookings").param("date", yesterdayColombo.toString()))
                .andExpect(status().isOk());

        System.out.println("[PASS] Test 7: Past date rejection (400 Bad Request) & historical GET verified.");
    }

    @Test
    @DisplayName("8. PATCH /api/bookings/{id}/complete toggles completion status and returns 404 when missing")
    void shouldToggleBookingCompletionStatus() throws Exception {
        BookingRequest req = request("Completion Test Slot", BookingType.INTERVIEW, "16:00", "16:30", null, null);
        MvcResult createdRes = mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.completed", is(false)))
                .andReturn();

        Long id = objectMapper.readTree(createdRes.getResponse().getContentAsString()).get("id").asLong();

        // Toggle false -> true
        mockMvc.perform(patch("/api/bookings/{id}/complete", id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id", is(id.intValue())))
                .andExpect(jsonPath("$.completed", is(true)));

        // Toggle true -> false
        mockMvc.perform(patch("/api/bookings/{id}/complete", id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completed", is(false)));

        // Missing booking -> 404 Not Found
        mockMvc.perform(patch("/api/bookings/{id}/complete", 999999L))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status", is(404)));

        System.out.println("[PASS] Test 8: PATCH /api/bookings/{id}/complete toggle & 404 verified.");
    }

    @Test
    @DisplayName("9. Same-day past startTime (before current Asia/Colombo time) returns 400 Bad Request")
    void shouldRejectPastStartTimeOnTodayColombo() throws Exception {
        LocalDate todayColombo = LocalDate.now(COLOMBO_ZONE);
        LocalTime nowColombo = LocalTime.now(COLOMBO_ZONE).truncatedTo(ChronoUnit.MINUTES);
        org.junit.jupiter.api.Assumptions.assumeTrue(nowColombo.isAfter(LocalTime.of(0, 5)));

        LocalTime pastStart = nowColombo.minusMinutes(5);
        LocalTime pastEnd = pastStart.isAfter(LocalTime.of(23, 28))
                ? LocalTime.of(23, 59)
                : pastStart.plusMinutes(30);

        BookingRequest pastTimeToday = new BookingRequest(
                "Elapsed Same-Day Slot",
                BookingType.INTERVIEW,
                todayColombo,
                pastStart,
                pastEnd,
                null,
                null,
                "Candidate Today",
                "Should be rejected"
        );

        mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(pastTimeToday)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status", is(400)))
                .andExpect(jsonPath("$.error", is("Validation Error")))
                .andExpect(jsonPath("$.message", is("Cannot book a start time that has already passed today (Asia/Colombo).")));

        // Verify /next-slot on today never suggests an elapsed time earlier than nowColombo
        MvcResult nextTodayRes = mockMvc.perform(get("/api/bookings/next-slot")
                        .param("date", todayColombo.toString())
                        .param("durationMinutes", "30"))
                .andExpect(status().isOk())
                .andReturn();
        String nextTodayBody = nextTodayRes.getResponse().getContentAsString();
        if (!"null".equals(nextTodayBody)) {
            LocalTime nextStart = LocalTime.parse(objectMapper.readTree(nextTodayBody).get("startTime").asText());
            assertThat(nextStart).isAfterOrEqualTo(nowColombo);
        }

        System.out.println("[PASS] Test 9: Same-day past startTime rejection (400 Bad Request) & next-slot lower bound verified.");
    }

    @Test
    @DisplayName("10. PUT /api/bookings/{id}/artifacts and GET /api/bookings/all persist and return workspace artifacts")
    void shouldSaveAndRetrieveWorkspaceArtifacts() throws Exception {
        BookingRequest req = request("System Design Panel", BookingType.INTERVIEW, "15:00", "16:00", MeetingPlatform.ZOOM, "https://zoom.us/j/555444");
        MvcResult createdRes = mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andReturn();

        Long id = objectMapper.readTree(createdRes.getResponse().getContentAsString()).get("id").asLong();

        BookingArtifactsRequest artifacts = new BookingArtifactsRequest(
                "https://zoom.us/rec/share/sample-recording",
                "[{\"title\":\"Candidate Resume\",\"url\":\"https://docs.example.com/resume.pdf\"}]",
                "[{\"caption\":\"Architecture Board\",\"url\":\"https://images.example.com/board.png\"}]",
                "Strong distributed systems fundamentals; recommended for final round."
        );

        mockMvc.perform(put("/api/bookings/{id}/artifacts", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(artifacts)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recordingUrl", is("https://zoom.us/rec/share/sample-recording")))
                .andExpect(jsonPath("$.docLinksJson", containsString("Candidate Resume")))
                .andExpect(jsonPath("$.screenshotUrlsJson", containsString("Architecture Board")))
                .andExpect(jsonPath("$.summaryNotes", containsString("distributed systems")));

        mockMvc.perform(get("/api/bookings/all"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].recordingUrl", is("https://zoom.us/rec/share/sample-recording")));

        // Malformed recordingUrl -> 400 Bad Request
        BookingArtifactsRequest badUrl = new BookingArtifactsRequest("ftp://invalid-scheme/rec", null, null, null);
        mockMvc.perform(put("/api/bookings/{id}/artifacts", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(badUrl)))
                .andExpect(status().isBadRequest());

        // Missing booking -> 404 Not Found
        mockMvc.perform(put("/api/bookings/{id}/artifacts", 999999L)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(artifacts)))
                .andExpect(status().isNotFound());

        System.out.println("[PASS] Test 10: Workspace artifacts PUT & GET /api/bookings/all verified.");
    }

    @Test
    @DisplayName("11. Multipart document & screenshot uploads, static /uploads/** access, and item deletion")
    void shouldUploadAndDeleteWorkspaceDocumentsAndScreenshots() throws Exception {
        BookingRequest req = request("Upload Session", BookingType.INTERVIEW, "16:30", "17:00", null, null);
        MvcResult createdRes = mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andReturn();

        Long id = objectMapper.readTree(createdRes.getResponse().getContentAsString()).get("id").asLong();

        // Save summary notes with empty URLs -> 200 OK
        BookingArtifactsRequest emptyUrls = new BookingArtifactsRequest("", null, null, "Notes without any URLs");
        mockMvc.perform(put("/api/bookings/{id}/artifacts", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(emptyUrls)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.summaryNotes", is("Notes without any URLs")));

        // Upload PDF document
        MockMultipartFile pdfFile = new MockMultipartFile(
                "file",
                "candidate-resume.pdf",
                "application/pdf",
                "%PDF-1.4 sample".getBytes()
        );
        MvcResult docRes = mockMvc.perform(multipart("/api/bookings/{id}/documents", id)
                        .file(pdfFile)
                        .param("title", "Candidate Resume PDF"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.docLinksJson", containsString("Candidate Resume PDF")))
                .andReturn();

        String docJson = objectMapper.readTree(docRes.getResponse().getContentAsString()).get("docLinksJson").asText();
        String docId = objectMapper.readTree(docJson).get(0).get("id").asText();
        String docUrl = objectMapper.readTree(docJson).get(0).get("url").asText();
        String docPath = docUrl.substring(docUrl.indexOf("/uploads/"));

        mockMvc.perform(get(docPath)).andExpect(status().isOk());

        // Upload PNG screenshot
        MockMultipartFile pngFile = new MockMultipartFile(
                "file",
                "board.png",
                "image/png",
                new byte[]{(byte) 137, 80, 78, 71}
        );
        MvcResult shotRes = mockMvc.perform(multipart("/api/bookings/{id}/screenshots", id)
                        .file(pngFile)
                        .param("caption", "System Whiteboard"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.screenshotUrlsJson", containsString("System Whiteboard")))
                .andReturn();

        String shotJson = objectMapper.readTree(shotRes.getResponse().getContentAsString()).get("screenshotUrlsJson").asText();
        String shotId = objectMapper.readTree(shotJson).get(0).get("id").asText();
        String shotUrl = objectMapper.readTree(shotJson).get(0).get("url").asText();
        String shotPath = shotUrl.substring(shotUrl.indexOf("/uploads/"));

        mockMvc.perform(get(shotPath)).andExpect(status().isOk());

        // Delete document and screenshot
        mockMvc.perform(delete("/api/bookings/{id}/documents/{itemId}", id, docId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.docLinksJson").doesNotExist());

        mockMvc.perform(delete("/api/bookings/{id}/screenshots/{itemId}", id, shotId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.screenshotUrlsJson").doesNotExist());

        System.out.println("[PASS] Test 11: Multipart PDF & screenshot upload, /uploads/** static serving, and delete verified.");
    }

    private BookingRequest request(
            String title,
            BookingType type,
            String start,
            String end,
            MeetingPlatform platform,
            String meetingUrl
    ) {
        return new BookingRequest(
                title,
                type,
                TEST_DATE,
                LocalTime.parse(start),
                LocalTime.parse(end),
                platform,
                meetingUrl,
                "Candidate One",
                "Technical screening round"
        );
    }
}
