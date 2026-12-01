@echo off
rem Starts the WhatsApp daily summary bot and restarts it automatically if it stops
rem (e.g. after a network drop or WhatsApp disconnect). Close this window to stop the bot.
cd /d "%~dp0"
set "PATH=C:\Program Files\nodejs;%PATH%"
if not exist .env copy .env.example .env >nul
:loop
echo [%date% %time%] Starting bot...>> bot.log
echo Bot running - progress is written to bot.log. Keep this window open (minimised is fine).
node src\index.js >> bot.log 2>&1
if %errorlevel%==3 exit /b
echo [%date% %time%] Bot stopped (exit %errorlevel%), restarting in 30s...>> bot.log
echo Bot stopped, restarting in 30 seconds... (close this window to stop it for good)
timeout /t 30 /nobreak >nul
goto loop
