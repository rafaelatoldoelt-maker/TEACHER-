#!/usr/bin/env python3
import socket
import base64
import hashlib
import struct
import json
import time

ESP_IP = "192.168.2.101"
ESP_PORT = 81

def ws_key():
    import os
    return base64.b64encode(os.urandom(16)).decode()

def ws_frame(payload: bytes, opcode=0x1, mask=True):
    import os
    length = len(payload)
    frame = bytearray()
    frame.append(0x80 | opcode)
    if length < 126:
        frame.append((0x80 if mask else 0) | length)
    elif length < 65536:
        frame.append((0x80 if mask else 0) | 126)
        frame += struct.pack(">H", length)
    else:
        frame.append((0x80 if mask else 0) | 127)
        frame += struct.pack(">Q", length)
    if mask:
        mk = os.urandom(4)
        frame += mk
        frame += bytes([b ^ mk[i % 4] for i, b in enumerate(payload)])
    else:
        frame += payload
    return bytes(frame)

def ws_recv(sock):
    header = b""
    while len(header) < 2:
        header += sock.recv(2 - len(header))
    fin  = (header[0] & 0x80) != 0
    op   = header[0] & 0x0F
    msk  = (header[1] & 0x80) != 0
    ln   = header[1] & 0x7F
    if ln == 126:
        ln = struct.unpack(">H", sock.recv(2))[0]
    elif ln == 127:
        ln = struct.unpack(">Q", sock.recv(8))[0]
    data = b""
    while len(data) < ln:
        data += sock.recv(ln - len(data))
    if op == 0x8:
        return None
    if op in (0x1, 0x2):
        return data.decode("utf-8", errors="replace")
    return ""

def testar_ws_gateway():
    print(f"[WS_TEST] Conectando ao ESP32 WebSocket em {ESP_IP}:{ESP_PORT}...")
    try:
        sock = socket.create_connection((ESP_IP, ESP_PORT), timeout=5)
        sock.settimeout(5)
    except Exception as e:
        print(f"[WS_TEST] Erro ao conectar: {e}")
        return

    key = ws_key()
    http_req = (
        f"GET / HTTP/1.1\r\n"
        f"Host: {ESP_IP}:{ESP_PORT}\r\n"
        f"Upgrade: websocket\r\n"
        f"Connection: Upgrade\r\n"
        f"Sec-WebSocket-Key: {key}\r\n"
        f"Sec-WebSocket-Version: 13\r\n"
        f"\r\n"
    )
    sock.sendall(http_req.encode())

    resp = b""
    while b"\r\n\r\n" not in resp:
        resp += sock.recv(1024)

    print("[WS_TEST] Conectado com sucesso via WebSockets!")
    print("\n" + "="*75)
    print("   TESTE SCADA SEM FIO - ENVIANDO ORDEM DE TESTE (RUN)")
    print("   Fluxo: Enviar RUN => Rele Liga => CW 3s => Freio 0.5s => CCW 3s => Parar")
    print("="*75 + "\n")

    run_cmd = json.dumps({"type": "CMD", "cmd": "RUN", "target": "ARD_05", "req_id": "test-run-automatico"})
    print(f"[{time.strftime('%H:%M:%S')}] Enviando JSON: {run_cmd}")
    sock.sendall(ws_frame(run_cmd.encode()))
    
    print("\nOuvindo relatorios e telemetrias do ESP32 por 15 segundos...")
    start_time = time.time()
    sock.settimeout(1.0)
    while time.time() - start_time < 15.0:
        try:
            r = ws_recv(sock)
            if r:
                print(f"[{time.strftime('%H:%M:%S')}] [WS RX] {r}")
                if '"device":"ARD_05"' in r and '"cmd":"RUN"' in r:
                    print("\n" + "="*75)
                    print("   SUCESSO TOTAL! RELATORIO RECEBIDO COM SUCESSO VIA WEBSOCKETS!")
                    print("="*75 + "\n")
                    break
        except socket.timeout:
            continue
        except Exception as e:
            print(f"Erro na conexao: {e}")
            break

    sock.close()
    print("[WS_TEST] Fim do teste.")

if __name__ == "__main__":
    testar_ws_gateway()
