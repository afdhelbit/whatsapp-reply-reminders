@echo off
rem Asks the running bot to send a summary right now (the bot must be running).
cd /d "%~dp0"
if not exist data mkdir data
type nul > data\send-now
echo Requested. The summary should arrive in your own WhatsApp chat within a minute.
timeout /t 5 >nul
