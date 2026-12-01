# Sends everyone their list right now (normally it happens automatically every morning).
#   .\admin\send-now.ps1
param([string]$ResourceGroup, [string]$Vm)
. "$PSScriptRoot\_server.ps1"
Test-AzLogin
Start-BotServer | Out-Null
Invoke-OnServer "FORCE=1 nohup /opt/whatsapp-bot/deploy/run-nightly.sh >/dev/null 2>&1 & echo started" | Out-Null
Write-Host "Sending now. Lists arrive within a few minutes; the server switches itself off when it's done." -ForegroundColor Green
