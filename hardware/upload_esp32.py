#!/usr/bin/env python3
"""
upload_esp32.py - Upload forçado para ESP32 via esptool
Estratégia: tenta múltiplos modos de reset e velocidades.
"""
import sys, os, subprocess, time, glob

PORT    = sys.argv[1] if len(sys.argv) > 1 else "COM6"
BINDIR  = r"C:\Users\EL CHOCO LOCO\.gemini\antigravity\scratch\remix-this-love\hardware\ESP_Master\build"

def find_bin(pattern):
    files = glob.glob(os.path.join(BINDIR, pattern))
    return files[0] if files else None

def try_upload(before, baud):
    bin_file = find_bin("*.ino.bin")
    boot_file = find_bin("*.ino.bootloader.bin")
    part_file = find_bin("*.ino.partitions.bin")

    if not bin_file:
        print(f"[ERRO] Binário não encontrado em {BINDIR}")
        return False

    print(f"\n[UPLOAD] Tentando: before={before}, baud={baud}")
    print(f"  APP: {os.path.basename(bin_file)}")

    cmd = [
        sys.executable, "-m", "esptool",
        "--chip", "esp32",
        "--port", PORT,
        "--baud", str(baud),
        "--before", before,
        "--after", "hard_reset",
        "write_flash",
        "-z",
        "--flash_mode", "dio",
        "--flash_freq", "80m",
        "--flash_size", "detect",
    ]

    # Add bootloader + partition if available
    if boot_file:
        cmd += ["0x1000", boot_file]
    if part_file:
        cmd += ["0x8000", part_file]

    # Boot app offset
    cmd += ["0x10000", bin_file]

    result = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
    output = result.stdout + result.stderr

    if result.returncode == 0 and "Hash of data verified" in output:
        print("[OK] Upload bem-sucedido!")
        print(output[-500:])
        return True
    else:
        print(f"[FALHOU] código={result.returncode}")
        print(output[-300:])
        return False

# Estratégias em ordem crescente de "invasividade"
strategies = [
    ("default_reset",  921600),
    ("default_reset",  460800),
    ("default_reset",  115200),
    ("no_reset",       115200),
    ("no_reset_no_sync", 115200),
]

print(f"[INFO] Tentando upload para {PORT}...")
print(f"[INFO] Diretório de binários: {BINDIR}")

success = False
for before, baud in strategies:
    try:
        if try_upload(before, baud):
            success = True
            break
        time.sleep(2)
    except subprocess.TimeoutExpired:
        print("[TIMEOUT] Tentativa expirou")
    except Exception as e:
        print(f"[EXCECAO] {e}")
        time.sleep(1)

if not success:
    print("""
[MANUAL] Nenhuma estratégia automática funcionou.
O ESP32 precisa ser colocado em modo bootloader manualmente:

  1. Mantenha o botão BOOT/FLASH pressionado
  2. Pressione e solte o botão RESET/EN
  3. Solte o botão BOOT
  4. Execute: python upload_esp32.py COM6
  
  Ou simplesmente rode o script e pressione BOOT no ESP32
  quando aparecer 'Connecting...'.
""")
    sys.exit(1)
else:
    print("\n[SUCESSO] ESP32 atualizado. Aguarde 3s para reiniciar.")
    sys.exit(0)
