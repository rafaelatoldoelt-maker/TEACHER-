param (
    [string]$Target = "esp32", # "esp32" ou "arduino"
    [string]$Port = "COM5",     # COM5 para ESP32, COM6 para Arduino
    [string]$ProjectDir = ""    # Opcional, substitui o padrão
)

$projectRoot = "C:\Users\EL CHOCO LOCO\.gemini\antigravity\scratch\remix-this-love"
$hardwareDir = "$projectRoot\hardware"

if ($Target -eq "esp32") {
    $sketchPath = if ($ProjectDir) { $ProjectDir } else { "$hardwareDir\ESP2_Core_Master" }
    $buildCache = "$hardwareDir\build_cache\esp32"
    $fqbn = "esp32:esp32:esp32"
} else {
    $sketchPath = if ($ProjectDir) { $ProjectDir } else { "$hardwareDir\ARD_01" }
    $buildCache = "$hardwareDir\build_cache\arduino"
    $fqbn = "arduino:avr:nano"
}

if (!(Test-Path $buildCache)) {
    New-Item -ItemType Directory -Force -Path $buildCache | Out-Null
}

# --- LIBERAÇÃO DE PORTA SERIAL ---
# Se a porta desejada for COM5 (onde a bridge roda por padrão), vamos encerrar a bridge temporariamente
$bridgeKilled = $false
if ($Port -eq "COM5" -or $Target -eq "esp32") {
    Write-Host "[BRIDGE] Procurando instâncias da bridge na porta $Port..." -ForegroundColor Yellow
    $processes = Get-CimInstance Win32_Process -Filter "name = 'node.exe'" 
    foreach ($proc in $processes) {
        if ($proc.CommandLine -match "bridge.mjs" -or $proc.CommandLine -match "run bridge") {
            Write-Host "[BRIDGE] Encerrando processo da bridge (PID $($proc.ProcessId)) para liberar $Port..." -ForegroundColor Yellow
            Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue
            $bridgeKilled = $true
        }
    }
    # Pequena pausa física para o sistema operacional liberar a porta serial
    Start-Sleep -Seconds 2
}

Write-Host "[BUILD] Compilando $Target na porta $Port..." -ForegroundColor Cyan

# Executa compilando e capturando saídas
$stdoutFile = [System.IO.Path]::GetTempFileName()
$stderrFile = [System.IO.Path]::GetTempFileName()

# Compila e grava
& arduino-cli compile --fqbn $fqbn --build-path $buildCache --upload --port $Port "$sketchPath" > $stdoutFile 2> $stderrFile
$exitCode = $LASTEXITCODE

$stdout = Get-Content $stdoutFile -Raw
$stderr = Get-Content $stderrFile -Raw

Remove-Item $stdoutFile -ErrorAction SilentlyContinue
Remove-Item $stderrFile -ErrorAction SilentlyContinue

if ($exitCode -eq 0) {
    Write-Host "[SUCCESS] $Target compilado e gravado com sucesso na porta $Port!" -ForegroundColor Green
    
    # --- RECONEXÃO DA BRIDGE ---
    if ($bridgeKilled) {
        Write-Host "[BRIDGE] Reiniciando a bridge em segundo plano..." -ForegroundColor Green
        # Inicia a bridge em um novo processo em segundo plano
        Start-Process "node" -ArgumentList "bridge.mjs" -WorkingDirectory $projectRoot -WindowStyle Hidden
        Write-Host "[BRIDGE] Bridge ativa e escutando na porta 8765 / $Port." -ForegroundColor Green
    }
} else {
    Write-Host "[ERROR] Falha na compilação/gravação de $Target!" -ForegroundColor Red
    Write-Host "=== Linhas de Erro Relevantes ===" -ForegroundColor Yellow
    
    $errLines = ($stderr -split "`r?`n") + ($stdout -split "`r?`n")
    foreach ($line in $errLines) {
        if ($line -match "error:" -or $line -match "Fatal" -or $line -match "failed" -or $line -match "Erro" -or $line -match "FAILED") {
            Write-Host $line -ForegroundColor Red
        }
    }
    
    if ($stderr.Length -gt 0) {
        Write-Host "--- Últimas linhas do erro padrão ---" -ForegroundColor DarkGray
        $lines = $stderr -split "`r?`n"
        $lastLines = $lines | Select-Object -Last 15
        foreach ($l in $lastLines) {
            Write-Host $l -ForegroundColor Red
        }
    }
    
    # Se a gravação falhou mas a bridge estava rodando, reinicia ela para não deixar o sistema quebrado
    if ($bridgeKilled) {
        Write-Host "[BRIDGE] Reiniciando a bridge após erro de build..." -ForegroundColor Yellow
        Start-Process "node" -ArgumentList "bridge.mjs" -WorkingDirectory $projectRoot -WindowStyle Hidden
    }
}
