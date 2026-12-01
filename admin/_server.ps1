# Shared helpers for the admin commands (dot-sourced). Talks to the VM through Azure (no SSH needed).
$ErrorActionPreference = 'Stop'
if (-not $ResourceGroup) { $ResourceGroup = 'rg-whatsapp-bot' }
if (-not $Vm) { $Vm = 'vm-whatsapp-bot' }

function Test-AzLogin {
  az account show -o none 2>$null
  if ($LASTEXITCODE -ne 0) { Write-Host 'Please sign in to Azure first: az login' -ForegroundColor Yellow; exit 1 }
}

function Get-VmState {
  az vm get-instance-view -g $ResourceGroup -n $Vm --query "instanceView.statuses[1].code" -o tsv
}

function Start-BotServer {
  $state = Get-VmState
  if ($state -ne 'PowerState/running') {
    Write-Host 'Waking up the server (about 1 minute)...'
    az vm start -g $ResourceGroup -n $Vm -o none
  }
  return $state
}

function Stop-BotServer {
  Write-Host 'Switching the server off again...'
  az vm deallocate -g $ResourceGroup -n $Vm --no-wait -o none
}

# Runs a bash script on the VM as the bot user and returns its output.
# The script is passed as a file: az is a .cmd on Windows, which would mangle quotes and > redirects.
function Invoke-OnServer([string]$Bash) {
  $file = Join-Path $env:TEMP "wa-bot-cmd-$PID.sh"
  $body = "sudo -u azureuser bash <<'EOS'`n$Bash`nEOS`n"
  [IO.File]::WriteAllText($file, $body.Replace("`r", ''))
  try {
    $out = az vm run-command invoke -g $ResourceGroup -n $Vm --command-id RunShellScript --scripts "@$file" --query "value[0].message" -o tsv
  } finally { Remove-Item $file -ErrorAction SilentlyContinue }
  return ($out -split "`n" | Where-Object { $_ -and $_ -notmatch '^\[(stdout|stderr)\]$' -and $_ -notmatch '^Enable succeeded' }) -join "`n"
}
