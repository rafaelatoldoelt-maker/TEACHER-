import serial
import time
import socket

IP_ADDRESS = None

print("Abrindo COM5 para pegar o IP do ESP32...")
try:
    with serial.Serial('COM5', 115200, timeout=2) as ser:
        # Reset the ESP32 para acompanhar o boot
        ser.dtr = False
        ser.rts = True
        time.sleep(0.1)
        ser.dtr = True
        ser.rts = False
        time.sleep(0.1)
        ser.dtr = False
        ser.rts = False
        
        start = time.time()
        while time.time() - start < 15:
            line = ser.readline().decode('utf-8', errors='ignore').strip()
            if line:
                print("[ESP32]", line)
                if "IP do JUNIOR:" in line:
                    IP_ADDRESS = line.split(":")[-1].strip()
                    break
        
        if IP_ADDRESS:
            print(f"\n[+] IP Encontrado: {IP_ADDRESS}")
            
            # Enviando UDP
            sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            sock.settimeout(5.0)
            
            print("Enviando comando 'SWEEP 4' via UDP...\n")
            sock.sendto(b"SWEEP 4", (IP_ADDRESS, 8888))
            
            # Lendo os logs do ESP32 no Serial e do UDP
            start = time.time()
            while time.time() - start < 5:
                # Checa socket
                try:
                    sock.settimeout(0.5)
                    data, addr = sock.recvfrom(1024)
                    print(f"\n[UDP RX] Resposta do ESP32: {data.decode('utf-8')}")
                except socket.timeout:
                    pass
                
                # Checa serial
                line = ser.readline().decode('utf-8', errors='ignore').strip()
                if line:
                    print("[ESP32]", line)
        else:
            print("Nao foi possivel pegar o IP do ESP32 a tempo.")

except Exception as e:
    print(f"Erro ao testar: {e}")
