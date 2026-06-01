@echo off
REM Windows double-click launcher. Double-click this file to start the app.
cd /d "%~dp0app"
if not exist node_modules (
  echo First run: installing dependencies (one-time, please wait)...
  call npm install
)
echo.
echo   Starting your Job Hunt cockpit at http://localhost:3737
echo   Your browser will open automatically in a few seconds.
echo   Keep this window OPEN while you use the app. Close it to stop.
echo.
start "" cmd /c "timeout /t 6 >nul & start http://localhost:3737"
call npm run dev
