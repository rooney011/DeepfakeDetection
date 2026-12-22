$ErrorActionPreference = "Stop"
$VendorDir = Join-Path $PSScriptRoot "vendor"
New-Item -ItemType Directory -Force -Path $VendorDir | Out-Null

$VoiceDir = Join-Path $VendorDir "voice"
if (-not (Test-Path $VoiceDir)) {
    git clone --depth 1 https://github.com/thehimanshhu/Group-3-DS-and-AI-Lab-Project.git $VoiceDir
    Remove-Item -Recurse -Force (Join-Path $VoiceDir ".git") -ErrorAction SilentlyContinue
}

$GendDir = Join-Path $VendorDir "gend"
if (-not (Test-Path $GendDir)) {
    git clone --depth 1 https://github.com/yermandy/GenD.git $GendDir
    Remove-Item -Recurse -Force (Join-Path $GendDir ".git") -ErrorAction SilentlyContinue
}

Write-Host "Vendor repos ready in $VendorDir"
