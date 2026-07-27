$sketchPath = "C:\Users\EL CHOCO LOCO\.gemini\antigravity\scratch\remix-this-love\hardware\ARD_01"
$buildCache = "C:\Users\EL CHOCO LOCO\.gemini\antigravity\scratch\remix-this-love\hardware\build_cache\arduino"

if (!(Test-Path $buildCache)) {
    New-Item -ItemType Directory -Force -Path $buildCache | Out-Null
}

Write-Host "Compilando e gravando Arduino Uno no COM6 (Cache Ativo)..." -ForegroundColor Cyan
arduino-cli compile --fqbn arduino:avr:uno --build-path $buildCache --upload --port COM6 "$sketchPath"
