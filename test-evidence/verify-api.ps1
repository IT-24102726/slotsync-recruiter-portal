param(
    [string]$BaseUrl = $(if ($env:API_BASE_URL) { $env:API_BASE_URL } else { "http://localhost:8080" }),
    [string]$TestDate = $(if ($env:TEST_DATE) { $env:TEST_DATE } else { "2026-12-20" })
)

$ErrorActionPreference = "Stop"
$passCount = 0
$failCount = 0
$createdIds = @()

Write-Host "============================================================"
Write-Host " Gamage Recruiters (Team 405) - API Verification Script (PS)"
Write-Host " Base URL: $BaseUrl | Target Date: $TestDate (Asia/Colombo)"
Write-Host "============================================================"

function Invoke-ApiRequest {
    param(
        [string]$Method,
        [string]$Url,
        [string]$Body = $null
    )
    try {
        if ($Body) {
            $resp = Invoke-WebRequest -Uri $Url -Method $Method -ContentType "application/json" -Body $Body -UseBasicParsing
        } else {
            $resp = Invoke-WebRequest -Uri $Url -Method $Method -UseBasicParsing
        }
        return @{
            StatusCode = [int]$resp.StatusCode
            Content    = $resp.Content
        }
    } catch [System.Net.WebException] {
        $httpResp = $_.Exception.Response
        if ($null -eq $httpResp) { throw }
        $reader = New-Object System.IO.StreamReader($httpResp.GetResponseStream())
        $errBody = $reader.ReadToEnd()
        $reader.Close()
        return @{
            StatusCode = [int]$httpResp.StatusCode
            Content    = $errBody
        }
    }
}

function Assert-Status {
    param(
        [string]$Label,
        [int]$Expected,
        [hashtable]$Result
    )
    if ($Result.StatusCode -eq $Expected) {
        Write-Host "[PASS] $Label -> HTTP $($Result.StatusCode)" -ForegroundColor Green
        $script:passCount++
    } else {
        Write-Host "[FAIL] $Label -> Expected HTTP $Expected, got HTTP $($Result.StatusCode)" -ForegroundColor Red
        $script:failCount++
    }
    Write-Host "Response Body:"
    Write-Host $Result.Content
    Write-Host "------------------------------------------------------------"
}

# Case 1: Successful Booking (201 Created)
Write-Host "Case 1: Successful Booking (10:00 - 10:30)"
$case1Body = @{
    title           = "Backend Engineer Technical Interview"
    type            = "INTERVIEW"
    bookingDate     = $TestDate
    startTime       = "10:00"
    endTime         = "10:30"
    meetingPlatform = "ZOOM"
    meetingUrl      = "https://zoom.us/j/912345678"
    attendeeName    = "Kavinda Perera"
    notes           = "System design and Spring Boot concurrency round"
} | ConvertTo-Json
$res1 = Invoke-ApiRequest -Method "POST" -Url "$BaseUrl/api/bookings" -Body $case1Body
Assert-Status -Label "Case 1: Successful Booking" -Expected 201 -Result $res1
if ($res1.StatusCode -eq 201) {
    $createdIds += (($res1.Content | ConvertFrom-Json).id)
}

# Case 2: Overlapping Booking Rejected (409 Conflict)
Write-Host "Case 2: Overlapping Booking Rejected (10:15 - 10:45 overlaps 10:00 - 10:30)"
$case2Body = @{
    title        = "Overlapping Sync"
    type         = "MEETING"
    bookingDate  = $TestDate
    startTime    = "10:15"
    endTime      = "10:45"
    attendeeName = "Nimali Silva"
} | ConvertTo-Json
$res2 = Invoke-ApiRequest -Method "POST" -Url "$BaseUrl/api/bookings" -Body $case2Body
Assert-Status -Label "Case 2: Overlapping Booking Rejected" -Expected 409 -Result $res2

# Case 3: Back-to-Back Booking Allowed (201 Created)
Write-Host "Case 3: Back-to-Back Booking Allowed (10:30 - 11:00)"
$case3Body = @{
    title           = "HR Screening Call"
    type            = "INTERVIEW"
    bookingDate     = $TestDate
    startTime       = "10:30"
    endTime         = "11:00"
    meetingPlatform = "GOOGLE_MEET"
    meetingUrl      = "https://meet.google.com/abc-defg-hij"
    attendeeName    = "Dilshan Fernando"
} | ConvertTo-Json
$res3 = Invoke-ApiRequest -Method "POST" -Url "$BaseUrl/api/bookings" -Body $case3Body
Assert-Status -Label "Case 3: Back-to-Back Booking Allowed" -Expected 201 -Result $res3
if ($res3.StatusCode -eq 201) {
    $createdIds += (($res3.Content | ConvertFrom-Json).id)
}

# Case 4: Invalid Time Range Rejected (400 Bad Request)
Write-Host "Case 4: Invalid Time Range Rejected (11:30 - 11:00)"
$case4Body = @{
    title       = "Invalid Backwards Slot"
    type        = "MEETING"
    bookingDate = $TestDate
    startTime   = "11:30"
    endTime     = "11:00"
} | ConvertTo-Json
$res4 = Invoke-ApiRequest -Method "POST" -Url "$BaseUrl/api/bookings" -Body $case4Body
Assert-Status -Label "Case 4: Invalid Time Range Rejected" -Expected 400 -Result $res4

# Verification: GET sorted schedule & next-slot
Write-Host "Verification: GET /api/bookings?date=$TestDate"
$resGet = Invoke-ApiRequest -Method "GET" -Url "$BaseUrl/api/bookings?date=$TestDate"
Assert-Status -Label "Schedule Retrieval (Sorted)" -Expected 200 -Result $resGet

Write-Host "Verification: GET /api/bookings/next-slot?date=$TestDate&durationMinutes=30"
$resNext = Invoke-ApiRequest -Method "GET" -Url "$BaseUrl/api/bookings/next-slot?date=$TestDate&durationMinutes=30"
Assert-Status -Label "Next Free Slot Discovery" -Expected 200 -Result $resNext

# Cleanup created test bookings
foreach ($id in $createdIds) {
    try {
        Invoke-WebRequest -Uri "$BaseUrl/api/bookings/$id" -Method DELETE -UseBasicParsing | Out-Null
    } catch {}
}

Write-Host "============================================================"
Write-Host " Verification Summary: $passCount passed, $failCount failed"
Write-Host "============================================================"

if ($failCount -gt 0) {
    exit 1
}
