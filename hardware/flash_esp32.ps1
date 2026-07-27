$sketchPath = "C:\Users\EL CHOCO LOCO\.gemini\antigravity\scratch\remix-this-love\hardware\ESP_Master"
$buildCache = "C:\Users\EL CHOCO LOCO\.gemini\antigravity\scratch\remix-this-love\hardware\build_cache\esp32"

if (!(Test-Path $buildCache)) {
    New-Item -ItemType Directory -Force -Path $buildCache | Out-Null
}

Write-Host "Compilando e gravando ESP32 no COM5 (Cache Ativo)..." -ForegroundColor Cyan
arduino-cli compile --fqbn esp32:esp32:esp32 --build-path $buildCache --upload --port COM5 "$sketchPath"
