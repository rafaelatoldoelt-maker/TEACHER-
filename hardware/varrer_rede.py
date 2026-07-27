import socket
import threading
import time

def check_ip(ip, port, found_ips):
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.settimeout(0.5)
    try:
        s.connect((ip, port))
        print(f"[DISCOVERY] Achou dispositivo ativo em {ip}:{port}!")
        found_ips.append(ip)
    except:
        pass
    finally:
        s.close()

def scan_network():
    print("Escaneando a rede local para encontrar o WebSocket do ESP32 (porta 81)...")
    base_ip = "192.168.2."
    threads = []
    found_ips = []
    
    for i in range(1, 255):
        ip = base_ip + str(i)
        t = threading.Thread(target=check_ip, args=(ip, 81, found_ips))
        threads.append(t)
        t.start()
        
    for t in threads:
        t.join()
        
    print(f"Varredura concluida. IPs encontrados com porta 81 aberta: {found_ips}")

if __name__ == "__main__":
    scan_network()
