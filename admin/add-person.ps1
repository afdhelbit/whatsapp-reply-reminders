# Adds a friend or family member to your hosted WhatsApp Reply Reminders.
#   .\admin\add-person.ps1 -Name "Sara" -Phone "+91 98123 45678"
# They get a WhatsApp message FROM YOU with a link code and instructions; you get a ✅ when they're connected.
param(
  [Parameter(Mandatory)][string]$Name,
  [Parameter(Mandatory)][string]$Phone,
  [string]$ResourceGroup,
  [string]$Vm
)
. "$PSScriptRoot\_server.ps1"
Test-AzLogin

$digits = $Phone -replace '\D', ''
if ($digits.Length -eq 10) { $digits = "91$digits" } # no country code given: assume India
if ($digits.Length -lt 11) { Write-Host "That number looks too short: $Phone" -ForegroundColor Red; exit 1 }
$safeName = ($Name -replace "[^\p{L}\p{N} .-]", '').Trim()

Start-BotServer | Out-Null
Write-Host "Starting setup for $safeName (+$digits)..."
Invoke-OnServer "nohup /opt/whatsapp-bot/deploy/add-person.sh '$safeName' '$digits' >/dev/null 2>&1 & echo started" | Out-Null

Write-Host ""
Write-Host "Done. Within about a minute, $safeName gets a WhatsApp message from you with a link code." -ForegroundColor Green
Write-Host "Ask them to follow it. You'll get a 'connected' message in your own chat when they've linked."
Write-Host "The server switches itself off when it's finished (or after 20 minutes if they don't link)."
