$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$pluginSource = Join-Path $root "plugin"
$generatorSource = Join-Path $root "generator"
$ffmpegSource = Join-Path $root "ffmpeg\ffmpeg.exe"
$pluginId = "com.fknow.uxptoolkitdemo"
$generatorFolder = "com.fknow.uxptoolkitdemo.generator"

function Get-PhotoshopRoots {
  $roots = New-Object System.Collections.Generic.List[string]

  $appPath = Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\Photoshop.exe" -ErrorAction SilentlyContinue
  if ($appPath.Path) {
    $roots.Add($appPath.Path.TrimEnd("\"))
  }
  if ($appPath.'(default)') {
    $exe = [string]$appPath.'(default)'
    if ($exe.ToLower().EndsWith("photoshop.exe")) {
      $roots.Add((Split-Path -Parent $exe))
    }
  }

  foreach ($hive in @(
      "HKLM:\SOFTWARE\Adobe\Photoshop",
      "HKLM:\SOFTWARE\WOW6432Node\Adobe\Photoshop"
    )) {
    if (-not (Test-Path $hive)) {
      continue
    }
    Get-ChildItem $hive -ErrorAction SilentlyContinue | ForEach-Object {
      $installPath = (Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue).ApplicationPath
      if ($installPath) {
        $roots.Add($installPath.TrimEnd("\"))
      }
    }
  }

  $searchRoots = @(
    ${env:ProgramFiles},
    ${env:ProgramFiles(x86)},
    "C:\Program Files\Adobe",
    "D:\Adobe",
    "D:\Photoshop"
  ) | Where-Object { $_ -and (Test-Path $_) }

  foreach ($searchRoot in $searchRoots) {
    Get-ChildItem $searchRoot -Filter "Photoshop.exe" -Recurse -Depth 3 -ErrorAction SilentlyContinue |
      ForEach-Object { $roots.Add($_.Directory.FullName) }
  }

  $roots |
    Where-Object { $_ -and (Test-Path (Join-Path $_ "Photoshop.exe")) } |
    Select-Object -Unique
}

function Install-UxpPlugin {
  param(
    [string]$Source,
    [string]$PluginId
  )

  $manifestPath = Join-Path $Source "manifest.json"
  if (-not (Test-Path $manifestPath)) {
    throw "The plugin folder is missing manifest.json."
  }

  $manifest = Get-Content $manifestPath -Raw | ConvertFrom-Json
  $version = [string]$manifest.version
  $folderName = "${PluginId}_$version"
  $pluginsRoot = Join-Path $env:APPDATA "Adobe\UXP\Plugins\External"
  $pluginDir = Join-Path $pluginsRoot $folderName
  $infoDir = Join-Path $env:APPDATA "Adobe\UXP\PluginsInfo\v1"
  $infoFile = Join-Path $infoDir "PS.json"

  New-Item -ItemType Directory -Force -Path $pluginsRoot | Out-Null
  if (Test-Path $pluginDir) {
    Remove-Item $pluginDir -Recurse -Force
  }
  Copy-Item $Source $pluginDir -Recurse

  $installedManifestPath = Join-Path $pluginDir "manifest.json"
  $installedManifest = Get-Content $installedManifestPath -Raw | ConvertFrom-Json
  if ($installedManifest.host -is [System.Array]) {
    $installedManifest.host = $installedManifest.host[0]
    [System.IO.File]::WriteAllText(
      $installedManifestPath,
      ($installedManifest | ConvertTo-Json -Depth 20)
    )
  }

  New-Item -ItemType Directory -Force -Path $infoDir | Out-Null
  $info = @{ plugins = @() }
  if (Test-Path $infoFile) {
    $info = Get-Content $infoFile -Raw | ConvertFrom-Json
    if (-not $info.plugins) {
      $info | Add-Member -NotePropertyName plugins -NotePropertyValue @() -Force
    }
  }

  $kept = @()
  foreach ($plugin in @($info.plugins)) {
    if ($plugin.pluginId -ne $PluginId) {
      $kept += $plugin
    }
  }
  $kept += [pscustomobject]@{
    hostMinVersion = "24.2.0"
    name           = [string]$manifest.name
    path           = "`$localPlugins\External\$folderName"
    pluginId       = $PluginId
    status         = "enabled"
    type           = "uxp"
    versionString  = $version
  }
  $info.plugins = $kept
  [System.IO.File]::WriteAllText($infoFile, ($info | ConvertTo-Json -Depth 20))

  return $pluginDir
}

if (-not (Test-Path (Join-Path $pluginSource "manifest.json"))) {
  throw "Extract the zip, then run Install.bat from the extracted folder."
}
if (-not (Test-Path (Join-Path $generatorSource "src\index.js"))) {
  throw "The generator folder is missing from this package."
}
if (-not (Test-Path $ffmpegSource)) {
  throw "ffmpeg.exe is missing from this package."
}

$photoshopRoots = @(Get-PhotoshopRoots)
if ($photoshopRoots.Count -eq 0) {
  throw "Photoshop was not found. Install Photoshop 24.2 or later, then run Install.bat again."
}

$pluginDir = Install-UxpPlugin -Source $pluginSource -PluginId $pluginId

$ffmpegDestDir = Join-Path $env:APPDATA "UXPToolkitDemo\ffmpeg"
New-Item -ItemType Directory -Force -Path $ffmpegDestDir | Out-Null
Copy-Item $ffmpegSource (Join-Path $ffmpegDestDir "ffmpeg.exe") -Force

foreach ($photoshopRoot in $photoshopRoots) {
  $generatorRoot = Join-Path $photoshopRoot "Plug-ins\Generator"
  $generatorDir = Join-Path $generatorRoot $generatorFolder
  New-Item -ItemType Directory -Force -Path $generatorRoot | Out-Null
  if (Test-Path $generatorDir) {
    Remove-Item $generatorDir -Recurse -Force
  }
  Copy-Item $generatorSource $generatorDir -Recurse
  Write-Host "Installed generator to $generatorDir"
}

Write-Host "Installed plugin to $pluginDir"
Write-Host "Installed ffmpeg to $ffmpegDestDir"
Write-Host "Enable Generator in Edit > Preferences > Plugins, then restart Photoshop."
