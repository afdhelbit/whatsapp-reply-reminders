# Removes a person and deletes their WhatsApp login and data from your server.
#   .\admin\remove-person.ps1 -Who sara        (their id from list-people, or their phone number)
param(
  [Parameter(Mandatory)][string]$Who,
  [string]$ResourceGroup,
  [string]$Vm
)
. "$PSScriptRoot\_server.ps1"
Test-AzLogin
$before = Start-BotServer
$safe = $Who -replace "[^A-Za-z0-9+ -]", ''
Invoke-OnServer "/opt/whatsapp-bot/deploy/remove-person.sh '$safe'" | Write-Host
if ($before -ne 'PowerState/running') { Stop-BotServer }
Write-Host "Tip: they can also tidy up on their phone: WhatsApp > Linked devices > tap the device > Log out."
