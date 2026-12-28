# irm https://raw.githubusercontent.com/Icarus603/verse/main/install.ps1 | iex
& {
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue'

  if ($PSVersionTable.PSVersion.Major -ge 6 -and -not $IsWindows) { throw '這是 Windows 用的，macOS 和 Linux 請用 install.sh' }
  $cpu = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
  $arch = switch ($cpu) { 'AMD64' { 'x64' } 'ARM64' { 'arm64' } default { throw "沒有 $cpu 的版本" } }

  $base = if ($env:VERSE_URL) { $env:VERSE_URL } else { 'https://github.com/Icarus603/verse/releases/latest/download' }
  $dir = Join-Path $HOME '.local\bin'
  $tmp = Join-Path ([IO.Path]::GetTempPath()) ([IO.Path]::GetRandomFileName())
  New-Item -ItemType Directory -Force $tmp, $dir | Out-Null
  try {
    Write-Host "下載 verse（windows-$arch）"
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest "$base/verse-windows-$arch.zip" -OutFile "$tmp\verse.zip" -UseBasicParsing
    Expand-Archive "$tmp\verse.zip" $tmp
    try { Copy-Item "$tmp\verse.exe" "$dir\verse.exe" -Force } catch { throw '換不掉舊的 verse，先把開著的關掉再裝一次' }
  } finally { Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue }

  # 直接改登錄檔，使用者 Path 裡的 %變數% 才會照原樣留著
  $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true)
  $path = [string]$key.GetValue('Path', '', 'DoNotExpandEnvironmentNames')
  $has = $path -split ';' | Where-Object { [Environment]::ExpandEnvironmentVariables($_).TrimEnd('\') -eq $dir }
  if (-not $has) {
    $key.SetValue('Path', (@($path.TrimEnd(';'), $dir) | Where-Object { $_ }) -join ';', 'ExpandString')
    # 設一個不存在的變數，Windows 會通知其他程式環境變數改過了
    [Environment]::SetEnvironmentVariable('VERSE_INSTALL', $null, 'User')
  }
  $key.Close()
  if (($env:Path -split ';').TrimEnd('\') -notcontains $dir) { $env:Path = "$env:Path;$dir" }
  Write-Host '裝好了，打 verse 就能開始'
}
