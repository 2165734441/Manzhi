# 漫纸 Manzhi · Windows x64 便携文件夹打包
# 运行前：npm install；运行：.\打包便携版.ps1
# 生成的整个文件夹需要一起保留。单文件 EXE 可另用 npm run dist 生成。

$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath($PSScriptRoot)
$electronDist = Join-Path $projectRoot 'node_modules\electron\dist'
if (-not (Test-Path -LiteralPath (Join-Path $electronDist 'electron.exe'))) {
  throw '未找到 Electron 运行时，请先在源码目录执行 npm install。'
}
$distRoot = Join-Path $projectRoot 'dist'
$outputDir = Join-Path $distRoot '漫纸Manzhi-win32-x64'
if (Test-Path -LiteralPath $outputDir) {
  # 保留上一次产物，避免覆盖正在运行的程序。
  $outputDir = Join-Path $distRoot ('漫纸Manzhi-win32-x64-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
}
New-Item -ItemType Directory -Path $outputDir -Force | Out-Null
foreach ($entry in Get-ChildItem -LiteralPath $electronDist -Force) {
  Copy-Item -LiteralPath $entry.FullName -Destination $outputDir -Recurse -Force
}
$appRoot = Join-Path $outputDir 'resources\app'
New-Item -ItemType Directory -Path $appRoot -Force | Out-Null
foreach ($name in @('main.js', 'preload.js', 'native-v15.cjs', 'native-v17.cjs', 'native-v18.cjs', 'native-v110.cjs', 'native-v111.cjs', 'agent-v112.cjs', 'mcp', 'pin-preload.cjs', 'native', 'package.json', 'app', 'build', 'vendor')) {
  Copy-Item -LiteralPath (Join-Path $projectRoot $name) -Destination $appRoot -Recurse -Force
}
# 保留完整 app/vendor 和 vendor 文件夹，它们包含离线 PDF、OCR 与备份组件。
Rename-Item -LiteralPath (Join-Path $outputDir 'electron.exe') -NewName '漫纸Manzhi.exe'
& node (Join-Path $projectRoot 'build/update-exe-icon.cjs') (Join-Path $outputDir '漫纸Manzhi.exe')
if ($LASTEXITCODE -ne 0) { throw '写入应用图标失败。' }
Write-Host ('打包完成：' + (Join-Path $outputDir '漫纸Manzhi.exe')) -ForegroundColor Green
