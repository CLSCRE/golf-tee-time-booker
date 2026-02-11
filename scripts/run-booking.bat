@echo off
setlocal enabledelayedexpansion

:: Golf Tee Time Booker - Batch wrapper for Windows Task Scheduler
:: Usage: run-booking.bat [saturday|sunday]

set "PROJECT_DIR=C:\Users\tdamy\OneDrive - CLS CRE\CLS CRE\Brokerage\AI - ChatGPT\Claude Code\Golf Tee Time Booker"
set "NODE_EXE=C:\Program Files\nodejs\node.exe"
set "LOG_DIR=%PROJECT_DIR%\logs"

:: Default to saturday if no argument
set "DAY=%~1"
if "%DAY%"=="" set "DAY=saturday"

:: Create log directory if it doesn't exist
if not exist "%LOG_DIR%" mkdir "%LOG_DIR%"

:: Build log filename with date
for /f "tokens=2 delims==" %%i in ('wmic os get LocalDateTime /value 2^>nul') do set "DT=%%i"
set "LOG_DATE=%DT:~0,8%"
set "LOG_FILE=%LOG_DIR%\%DAY%-%LOG_DATE%.log"

:: Log start
echo ============================================ >> "%LOG_FILE%"
echo [%DATE% %TIME%] Starting Golf Tee Time Booker >> "%LOG_FILE%"
echo Target day: %DAY% >> "%LOG_FILE%"
echo ============================================ >> "%LOG_FILE%"

:: Change to project directory and run
cd /d "%PROJECT_DIR%"
"%NODE_EXE%" dist\index.js --day %DAY% >> "%LOG_FILE%" 2>&1
set "EXIT_CODE=%ERRORLEVEL%"

:: Log finish
echo. >> "%LOG_FILE%"
echo [%DATE% %TIME%] Script finished with exit code %EXIT_CODE% >> "%LOG_FILE%"
echo ============================================ >> "%LOG_FILE%"

exit /b %EXIT_CODE%
