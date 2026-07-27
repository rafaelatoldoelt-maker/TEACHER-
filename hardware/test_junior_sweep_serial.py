import serial
import time
import socket

def run_test():
    ip_addr = None
    try:
        ser = serial.Serial('COM5', 115200, timeout=1)
        ser.dtr = False
        ser.rts = False
        print("Acompanhando log da Serial COM5 e aguardando WiFi...")
        
        start = time.time()
        while time.time() - start < 20:
            line = ser.readline().decode('utf-8', errors='ignore').strip()
            if line:
                print(f"[ESP32 COM5] {line}")
                if "IP do JUNIOR:" in line:
                    ip_addr = line.split(":")[-1].strip()
                if "CO-MASTER" in line and ip_addr:
                    break
        
        if not ip_addr:
            print("Não conectou no WiFi a tempo.")
            return

        UDP_PORT = 8888
        MESSAGE = b"SWEEP 4"
        print(f"\n[+] WiFi conectado. Enviando comando '{MESSAGE.decode()}' para {ip_addr}:{UDP_PORT} via UDP...")

        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.settimeout(5.0)
        sock.sendto(MESSAGE, (ip_addr, UDP_PORT))

        print("Aguardando resposta UDP e monitorando Serial...")
        start = time.time()
        while time.time() - start < 15:
            # check UDP
            try:
                sock.settimeout(0.2)
                data, addr = sock.recvfrom(1024)
                print(f"\n[UDP RX] {addr}: {data.decode('utf-8')}")
            except socket.timeout:
                pass
            
            # check Serial
            line = ser.readline().decode('utf-8', errors='ignore').strip()
            if line:
                print(f"[ESP32 COM5] {line}")

        sock.close()
    except Exception as e:
        print(f"Erro serial: {e}")

run_test()
