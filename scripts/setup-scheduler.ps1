# Golf Tee Time Booker - Windows Task Scheduler Setup
#
# Schedule:
#   Thursday 5:58 AM Pacific -> book Saturday (Thu + 9 = Sat)
#   Friday   5:58 AM Pacific -> book Sunday   (Fri + 9 = Sun)
#
# NOTE: Tasks run only when user is logged in (browser needs desktop).
# If the PC was off at 5:58 AM, StartWhenAvailable will run it ASAP after login.

$ErrorActionPreference = "Stop"

$projectDir = "C:\Users\tdamy\OneDrive - CLS CRE\CLS CRE\Brokerage\AI - ChatGPT\Claude Code\Golf Tee Time Booker"
$batFile = Join-Path $projectDir "scripts\run-booking.bat"

# Common task settings
$settings = New-ScheduledTaskSettingsSet `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -StartWhenAvailable `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 10) `
    -RestartCount 1 `
    -RestartInterval (New-TimeSpan -Minutes 1)

# --- Saturday Booking (runs Thursday 5:58 AM) ---
$satAction  = New-ScheduledTaskAction -Execute $batFile -Argument "saturday" -WorkingDirectory $projectDir
$satTrigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Thursday -At "5:58 AM"

Register-ScheduledTask `
    -TaskName "GolfBooker-Saturday" `
    -Action $satAction `
    -Trigger $satTrigger `
    -Settings $settings `
    -Description "Book Saturday tee time at Rancho Park Golf Course (runs Thu 5:58 AM, waits for 6:00 AM, then books 9 days out)" `
    -Force

Write-Host "Registered: GolfBooker-Saturday (Thursday 5:58 AM)" -ForegroundColor Green

# --- Sunday Booking (runs Friday 5:58 AM) ---
$sunAction  = New-ScheduledTaskAction -Execute $batFile -Argument "sunday" -WorkingDirectory $projectDir
$sunTrigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Friday -At "5:58 AM"

Register-ScheduledTask `
    -TaskName "GolfBooker-Sunday" `
    -Action $sunAction `
    -Trigger $sunTrigger `
    -Settings $settings `
    -Description "Book Sunday tee time at Rancho Park Golf Course (runs Fri 5:58 AM, waits for 6:00 AM, then books 9 days out)" `
    -Force

Write-Host "Registered: GolfBooker-Sunday (Friday 5:58 AM)" -ForegroundColor Green

# --- Verify ---
Write-Host ""
Write-Host "Scheduled tasks:" -ForegroundColor Cyan
Get-ScheduledTask -TaskName "GolfBooker-*" | Format-Table TaskName, State, @{
    Label = "NextRun"
    Expression = { (Get-ScheduledTaskInfo -TaskName $_.TaskName).NextRunTime }
}

Write-Host "How it works:" -ForegroundColor Yellow
Write-Host "  1. Task starts at 5:58 AM (2 min before booking window opens)"
Write-Host "  2. Browser launches, bypasses Cloudflare, logs in (~90 sec)"
Write-Host "  3. Precision timer waits for exactly 6:00:00 AM"
Write-Host "  4. Immediately searches and books best morning tee time"
Write-Host "  5. Push notification sent to ntfy.sh"
Write-Host ""
Write-Host "Logs:        $projectDir\logs\" -ForegroundColor Gray
Write-Host "Results:     $projectDir\results\" -ForegroundColor Gray
Write-Host "Screenshots: $projectDir\screenshots\" -ForegroundColor Gray
Write-Host ""
Write-Host "IMPORTANT: Your PC must be ON and logged in at 5:58 AM for the browser to work." -ForegroundColor Red
Write-Host "If missed, StartWhenAvailable will attempt it after login (times may be taken)." -ForegroundColor Red
