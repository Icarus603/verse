# 用剛打包好的 zip 跑一遍 install.ps1，再確認 verse 能用
$ErrorActionPreference = 'Stop'
$server = Start-Process python -ArgumentList '-m', 'http.server', '8931', '--bind', '127.0.0.1', '--directory', 'dist' -PassThru -WindowStyle Hidden
try {
  Start-Sleep 3
  $env:VERSE_URL = 'http://127.0.0.1:8931'
  # 裝兩次：第二次要能蓋掉舊的，Path 也不能重複
  foreach ($i in 1, 2) { Get-Content install.ps1 -Raw -Encoding UTF8 | Invoke-Expression }

  $dir = Join-Path $HOME '.local\bin'
  $n = @([Environment]::GetEnvironmentVariable('Path', 'User') -split ';' | Where-Object { $_ -eq $dir }).Count
  if ($n -ne 1) { throw "使用者 Path 裡有 $n 個 $dir" }
  if ((Get-Command verse).Source -ne "$dir\verse.exe") { throw '找不到 verse' }

  [Console]::OutputEncoding = [Text.Encoding]::UTF8
  $version = (Get-Content package.json -Raw | ConvertFrom-Json).version
  if ((verse --version) -ne $version) { throw '版本不對' }
  $poem = (verse 晚霞 -t 0) -join "`n"
  if ($LASTEXITCODE -ne 0 -or -not $poem.StartsWith('晚霞') -or $poem.Length -lt 20) { throw "寫得不對：$poem" }
  Write-Host $poem
} finally { Stop-Process $server.Id }
