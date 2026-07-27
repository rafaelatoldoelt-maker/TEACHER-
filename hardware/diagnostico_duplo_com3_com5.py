import serial
import threading
import time
import socket
import sys

ESP32_PORT = "COM5"
ARDUINO_PORT = "COM3"
BAUD_RATE = 115200

running = True
ip_addr = None

print("=== INICIANDO DIAGNÓSTICO DUPLO COM5 E COM3 ===")

def monitor_esp():
    global running, ip_addr
    try:
        ser = serial.Serial(ESP32_PORT, BAUD_RATE, timeout=0.1)
        ser.reset_input_buffer()
        print(f"[SYSTEM] Monitorando ESP32 na {ESP32_PORT}...")
        while running:
            if ser.in_waiting > 0:
                line = ser.readline().decode('utf-8', errors='replace').strip()
                if line:
                    # Remove caracteres nao-ASCII que travam o console Windows
                    line_safe = "".join(c if ord(c) < 128 else '?' for c in line)
                    print(f"[ESP32] {line_safe}")
                    if "IP do JUNIOR:" in line_safe:
                        ip_addr = line_safe.split(":")[-1].strip()
            time.sleep(0.01)
        ser.close()
    except Exception as e:
        print(f"[SYSTEM ERRO ESP32] {e}")

def monitor_arduino():
    global running
    try:
        ser = serial.Serial(ARDUINO_PORT, BAUD_RATE, timeout=0.1)
        ser.reset_input_buffer()
        print(f"[SYSTEM] Monitorando Arduino 4 na {ARDUINO_PORT}...")
        while running:
            if ser.in_waiting > 0:
                line = ser.readline().decode('utf-8', errors='replace').strip()
                if line:
                    line_safe = "".join(c if ord(c) < 128 else '?' for c in line)
                    print(f"[ARDUINO 4] {line_safe}")
            time.sleep(0.01)
        ser.close()
    except Exception as e:
        print(f"[SYSTEM ERRO ARDUINO] {e}")

thread_esp = threading.Thread(target=monitor_esp, daemon=True)
thread_ard = threading.Thread(target=monitor_arduino, daemon=True)

thread_esp.start()
thread_ard.start()

# Espera 10 segundos para ver se o WiFi conecta e pega o IP
time.sleep(5)

# Se o IP não foi pego automaticamente, usamos o último IP conhecido como fallback
if not ip_addr:
    ip_addr = "192.168.2.105"
    print(f"[SYSTEM] IP não detectado automaticamente. Usando fallback: {ip_addr}")

print(f"\n[SYSTEM] Enviando comando 'SWEEP 4' via UDP para {ip_addr}:8888...")
try:
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.settimeout(2.0)
    sock.sendto(b"SWEEP 4", (ip_addr, 8888))
    
    # Tenta ler resposta UDP
    try:
        data, addr = sock.recvfrom(1024)
        print(f"\033[32m[UDP RESPONSE]\033[0m {addr}: {data.decode('utf-8', errors='replace')}")
    except socket.timeout:
        print("\033[31m[UDP RESPONSE]\033[0m Timeout aguardando resposta UDP.")
    sock.close()
except Exception as e:
    print(f"[SYSTEM ERRO UDP] {e}")

# Mantém o monitoramento rodando por mais 15 segundos para ver o tráfego serial
print("[SYSTEM] Monitorando tráfego serial por mais 15 segundos...")
time.sleep(15)

running = False
time.sleep(0.5)
print("=== FIM DO DIAGNÓSTICO ===")
