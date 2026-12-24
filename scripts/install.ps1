$ErrorActionPreference = "Stop"
cmd /c "chcp 65001 >nul"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::InputEncoding = [System.Text.Encoding]::UTF8

$utf8 = New-Object System.Text.UTF8Encoding $false

function Read-JsonFile {
  param([string]$Path)
  return [System.IO.File]::ReadAllText($Path, $utf8) | ConvertFrom-Json
}

function Write-JsonFile {
  param(
    [string]$Path,
    [string]$Text
  )
  [System.IO.File]::WriteAllText($Path, $Text, $utf8)
}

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
    throw "插件目录缺少 manifest.json。 / The plugin folder is missing manifest.json."
  }

  $manifest = Read-JsonFile $manifestPath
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
  $installedManifest = Read-JsonFile $installedManifestPath
  if ($installedManifest.host -is [System.Array]) {
    $installedManifest.host = $installedManifest.host[0]
    Write-JsonFile $installedManifestPath ($installedManifest | ConvertTo-Json -Depth 20)
  }

  New-Item -ItemType Directory -Force -Path $infoDir | Out-Null
  $info = @{ plugins = @() }
  if (Test-Path $infoFile) {
    $info = Read-JsonFile $infoFile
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
  Write-JsonFile $infoFile ($info | ConvertTo-Json -Depth 20)

  return $pluginDir
}

try {
  Write-Host "正在安装 Time-lapse..."
  Write-Host "Installing Time-lapse..."
  Write-Host ""

  if (-not (Test-Path (Join-Path $pluginSource "manifest.json"))) {
    throw "请先解压 zip，再运行 安装 Install.bat。 / Extract the zip, then run 安装 Install.bat."
  }
  if (-not (Test-Path (Join-Path $generatorSource "src\index.js"))) {
    throw "安装包缺少 generator 文件夹。 / The generator folder is missing from this package."
  }
  if (-not (Test-Path $ffmpegSource)) {
    throw "安装包缺少 ffmpeg.exe。 / ffmpeg.exe is missing from this package."
  }

  $photoshopRoots = @(Get-PhotoshopRoots)
  if ($photoshopRoots.Count -eq 0) {
    throw "未找到 Photoshop。请安装 Photoshop 24.2 或更高版本后重新运行 安装 Install.bat。 / Photoshop was not found. Install Photoshop 24.2 or later, then run 安装 Install.bat again."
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
    Write-Host "已安装生成器插件 / Installed generator: $generatorDir"
  }

  Write-Host "已安装面板 / Installed plugin: $pluginDir"
  Write-Host "已安装 ffmpeg / Installed ffmpeg: $ffmpegDestDir"
  Write-Host ""
  Write-Host "安装完成。请重启 Photoshop，然后打开 Plugin > Time-lapse。"
  Write-Host "Install finished. Restart Photoshop, then open Plugin > Time-lapse."
} catch {
  Write-Host ""
  Write-Host $_.Exception.Message
  Write-Host "安装失败。如果 Photoshop 安装在 Program Files 下，请右键 安装 Install.bat 并选择以管理员身份运行。"
  Write-Host "Install failed. If Photoshop is under Program Files, right-click 安装 Install.bat and choose Run as administrator."
  exit 1
}
