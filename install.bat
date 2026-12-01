@echo off
rem One-click install for Windows: installs Node.js if needed, sets up the bot,
rem makes it start automatically when you log in, and starts it now.
cd /d "%~dp0"
echo === WhatsApp Reply Reminders: setup ===
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo Installing Node.js (needed to run the bot^)...
  winget install --id OpenJS.NodeJS.LTS -e --silent --accept-package-agreements --accept-source-agreements
)
set "PATH=C:\Program Files\nodejs;%PATH%"

echo Installing the bot's components...
set PUPPETEER_SKIP_DOWNLOAD=1
call npm install --no-audit --no-fund
if errorlevel 1 (
  echo.
  echo Something went wrong installing. Check your internet connection and run install.bat again.
  pause
  exit /b 1
)

if not exist .env copy .env.example .env >nul
echo.
echo Opening your settings file. Optional: paste your Anthropic API key after ANTHROPIC_API_KEY=
echo (for smart ranking), change SUMMARY_TIME if you like, then SAVE and CLOSE Notepad.
notepad .env

echo Setting the bot to start automatically when you log in...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup-autostart.ps1"

echo Starting the bot. A page with a QR code will open in your browser:
echo scan it with WhatsApp ^> Settings ^> Linked devices ^> Link a device.
start "WhatsApp bot" /min "%~dp0start-bot.bat"
echo.
echo Done! You can close this window.
pause
