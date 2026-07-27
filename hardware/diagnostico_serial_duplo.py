import serial
import threading
import time
import sys

# Portas dos dispositivos
ESP32_PORT = "COM5"
ARDUINO_PORT = "COM3"
BAUD_RATE = 115200

# Cores ANSI
RESET = "\033[0m"
CYAN = "\033[36m"
YELLOW = "\033[33m"
GREEN = "\033[32m"
RED = "\033[31m"
BOLD = "\033[1m"

print(f"{BOLD}=== MONITOR SERIAL DUPLO (Diagnóstico RS485) ==={RESET}")
print(f"Monitorando {ESP32_PORT} (ESP32 Master) e {ARDUINO_PORT} (Arduino Slave) a {BAUD_RATE} baud...")
print("Pressione Ctrl+C para encerrar o monitoramento.\n")

running = True

def monitor_port(port_name, color, label):
    global running
    try:
        ser = serial.Serial(port_name, BAUD_RATE, timeout=0.1)
        ser.reset_input_buffer()
        
        while running:
            if ser.in_waiting > 0:
                try:
                    line = ser.readline().decode('utf-8', errors='replace').strip()
                    if line:
                        line_safe = "".join(c if ord(c) < 128 else '?' for c in line)
                        timestamp = time.strftime("%H:%M:%S")
                        print(f"{color}[{timestamp}][{label}]{RESET} {line_safe}")
                except Exception as e:
                    print(f"{RED}[ERRO LEITURA {label}]{RESET} {e}")
            time.sleep(0.01)
            
        ser.close()
    except Exception as e:
        print(f"{RED}[ERRO CONEXÃO {label} - {port_name}]{RESET} {e}")

# Inicia as threads de leitura para ambas as portas
thread_esp = threading.Thread(target=monitor_port, args=(ESP32_PORT, CYAN, "ESP32 MASTER"), daemon=True)
thread_ard = threading.Thread(target=monitor_port, args=(ARDUINO_PORT, YELLOW, "ARDUINO SLAVE"), daemon=True)

thread_esp.start()
thread_ard.start()

try:
    # Mantém o script rodando por 50 segundos ou até Ctrl+C
    for _ in range(500):
        time.sleep(0.1)
except KeyboardInterrupt:
    print("\nMonitoramento cancelado pelo usuário.")

running = False
time.sleep(0.5)
print(f"\n{BOLD}=== FIM DO MONITORAMENTO ==={RESET}")
