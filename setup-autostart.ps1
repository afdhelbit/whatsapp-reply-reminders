# Registers a Windows scheduled task that starts the bot (minimised) every time you log in.
# Remove it with:  Unregister-ScheduledTask -TaskName 'WhatsApp daily summary bot' -Confirm:$false
$bat = Join-Path $PSScriptRoot 'start-bot.bat'
$action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument "/c start `"WhatsApp bot`" /min `"$bat`"" -WorkingDirectory $PSScriptRoot
$trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero)
Register-ScheduledTask -TaskName 'WhatsApp daily summary bot' -Description 'Sends a daily WhatsApp summary to your own chat' -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
Write-Host "Auto-start set up: the bot will start minimised every time you log in to Windows."
