$ErrorActionPreference = 'Stop'
$psExe = 'D:\Photoshop\Adobe Photoshop 2026\Photoshop.exe'

$procs = Get-Process Photoshop -ErrorAction SilentlyContinue
if ($procs) {
  foreach ($p in $procs) {
    if ($p.MainWindowHandle -ne [IntPtr]::Zero) {
      [void]$p.CloseMainWindow()
    }
  }
  $deadline = (Get-Date).AddSeconds(20)
  while ((Get-Date) -lt $deadline -and (Get-Process Photoshop -ErrorAction SilentlyContinue)) {
    Start-Sleep -Milliseconds 500
  }
  if (Get-Process Photoshop -ErrorAction SilentlyContinue) {
    Write-Output 'Photoshop did not exit after CloseMainWindow; leaving it running.'
    exit 2
  }
}

Start-Process -FilePath $psExe
$deadline = (Get-Date).AddSeconds(60)
do {
  Start-Sleep -Seconds 1
  $started = Get-Process Photoshop -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero }
} while (-not $started -and (Get-Date) -lt $deadline)

if (-not $started) {
  Write-Output 'Photoshop did not show a main window in time.'
  exit 3
}

Write-Output ('Photoshop started pid ' + $started.Id)
