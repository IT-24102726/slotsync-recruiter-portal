#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${API_BASE_URL:-http://localhost:8080}"
TEST_DATE="${TEST_DATE:-2026-12-20}"
PASS_COUNT=0
FAIL_COUNT=0

echo "============================================================"
echo " Gamage Recruiters (Team 405) — API Verification Script"
echo " Base URL: $BASE_URL | Target Date: $TEST_DATE (Asia/Colombo)"
echo "============================================================"

# Helper to make HTTP request and capture body + status code
request_json() {
  local method="$1"
  local url="$2"
  local data="${3:-}"
  local tmpfile
  tmpfile=$(mktemp)

  if [[ -n "$data" ]]; then
    HTTP_CODE=$(curl -sS -o "$tmpfile" -w "%{http_code}" -X "$method" "$url" \
      -H "Content-Type: application/json" \
      -d "$data")
  else
    HTTP_CODE=$(curl -sS -o "$tmpfile" -w "%{http_code}" -X "$method" "$url")
  fi
  HTTP_BODY=$(cat "$tmpfile")
  rm -f "$tmpfile"
}

assert_status() {
  local label="$1"
  local expected="$2"
  if [[ "$HTTP_CODE" == "$expected" ]]; then
    echo "[PASS] $label -> HTTP $HTTP_CODE"
    PASS_COUNT=$((PASS_COUNT + 1))
  else
    echo "[FAIL] $label -> Expected HTTP $expected, got HTTP $HTTP_CODE"
    FAIL_COUNT=$((FAIL_COUNT + 1))
  fi
  echo "Response Body:"
  echo "$HTTP_BODY"
  echo "------------------------------------------------------------"
}

CREATED_IDS=()

# Case 1: Successful Booking (201 Created)
echo "Case 1: Successful Booking (10:00 - 10:30)"
request_json "POST" "$BASE_URL/api/bookings" "{
  \"title\": \"Backend Engineer Technical Interview\",
  \"type\": \"INTERVIEW\",
  \"bookingDate\": \"$TEST_DATE\",
  \"startTime\": \"10:00\",
  \"endTime\": \"10:30\",
  \"meetingPlatform\": \"ZOOM\",
  \"meetingUrl\": \"https://zoom.us/j/912345678\",
  \"attendeeName\": \"Kavinda Perera\",
  \"notes\": \"System design and Spring Boot concurrency round\"
}"
assert_status "Case 1: Successful Booking" "201"
ID1=$(echo "$HTTP_BODY" | sed -n 's/.*"id":\([0-9]*\).*/\1/p' | head -n 1)
[[ -n "$ID1" ]] && CREATED_IDS+=("$ID1")

# Case 2: Overlapping Booking Rejected (409 Conflict)
echo "Case 2: Overlapping Booking Rejected (10:15 - 10:45 overlaps 10:00 - 10:30)"
request_json "POST" "$BASE_URL/api/bookings" "{
  \"title\": \"Overlapping Sync\",
  \"type\": \"MEETING\",
  \"bookingDate\": \"$TEST_DATE\",
  \"startTime\": \"10:15\",
  \"endTime\": \"10:45\",
  \"attendeeName\": \"Nimali Silva\"
}"
assert_status "Case 2: Overlapping Booking Rejected" "409"

# Case 3: Back-to-Back Booking Allowed (201 Created)
echo "Case 3: Back-to-Back Booking Allowed (10:30 - 11:00)"
request_json "POST" "$BASE_URL/api/bookings" "{
  \"title\": \"HR Screening Call\",
  \"type\": \"INTERVIEW\",
  \"bookingDate\": \"$TEST_DATE\",
  \"startTime\": \"10:30\",
  \"endTime\": \"11:00\",
  \"meetingPlatform\": \"GOOGLE_MEET\",
  \"meetingUrl\": \"https://meet.google.com/abc-defg-hij\",
  \"attendeeName\": \"Dilshan Fernando\"
}"
assert_status "Case 3: Back-to-Back Booking Allowed" "201"
ID2=$(echo "$HTTP_BODY" | sed -n 's/.*"id":\([0-9]*\).*/\1/p' | head -n 1)
[[ -n "$ID2" ]] && CREATED_IDS+=("$ID2")

# Case 4: Invalid Time Range Rejected (400 Bad Request)
echo "Case 4: Invalid Time Range Rejected (11:30 - 11:00)"
request_json "POST" "$BASE_URL/api/bookings" "{
  \"title\": \"Invalid Backwards Slot\",
  \"type\": \"MEETING\",
  \"bookingDate\": \"$TEST_DATE\",
  \"startTime\": \"11:30\",
  \"endTime\": \"11:00\"
}"
assert_status "Case 4: Invalid Time Range Rejected" "400"

# Bonus Check: GET sorted schedule & next-slot
echo "Verification: GET /api/bookings?date=$TEST_DATE"
request_json "GET" "$BASE_URL/api/bookings?date=$TEST_DATE"
assert_status "Schedule Retrieval (Sorted)" "200"

echo "Verification: GET /api/bookings/next-slot?date=$TEST_DATE&durationMinutes=30"
request_json "GET" "$BASE_URL/api/bookings/next-slot?date=$TEST_DATE&durationMinutes=30"
assert_status "Next Free Slot Discovery" "200"

# Cleanup test records so script is idempotent
for id in "${CREATED_IDS[@]}"; do
  curl -sS -X DELETE "$BASE_URL/api/bookings/$id" >/dev/null || true
done

echo "============================================================"
echo " Verification Summary: $PASS_COUNT passed, $FAIL_COUNT failed"
echo "============================================================"

if [[ "$FAIL_COUNT" -gt 0 ]]; then
  exit 1
fi
