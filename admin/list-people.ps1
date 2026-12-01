# Lists everyone on your hosted WhatsApp Reply Reminders.
#   .\admin\list-people.ps1
param([string]$ResourceGroup, [string]$Vm)
. "$PSScriptRoot\_server.ps1"
Test-AzLogin
$before = Start-BotServer
Invoke-OnServer "/opt/whatsapp-bot/deploy/list-people.sh" | Write-Host
if ($before -ne 'PowerState/running') { Stop-BotServer }
