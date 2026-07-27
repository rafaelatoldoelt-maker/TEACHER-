import socket
import time

UDP_PORT = 8888
MESSAGE = b"SWEEP 4"

print(f"Enviando comando '{MESSAGE.decode()}' para 255.255.255.255 na porta {UDP_PORT}...")

sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
sock.settimeout(5.0)

sock.sendto(MESSAGE, ("255.255.255.255", UDP_PORT))

print("Aguardando resposta...")
try:
    while True:
        sock.settimeout(5.0)
        data, addr = sock.recvfrom(1024)
        print(f"[RESPOSTA] {addr}: {data.decode('utf-8')}")
except socket.timeout:
    print("Tempo limite atingido.")
except KeyboardInterrupt:
    print("Interrompido.")
finally:
    sock.close()
