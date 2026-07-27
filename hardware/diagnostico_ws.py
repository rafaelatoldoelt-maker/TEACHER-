#!/usr/bin/env python3
"""
diagnostico_ws.py — Teste direto de WebSocket com o ESP32 Master
Uso: python diagnostico_ws.py [ip] [porta]
"""
import sys, json, time, socket

ESP_IP   = sys.argv[1] if len(sys.argv) > 1 else "192.168.2.100"
ESP_PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 81

RESET = "\033[0m"
RED   = "\033[91m"
GRN   = "\033[92m"
YEL   = "\033[93m"
CYN   = "\033[96m"
BLD   = "\033[1m"

def tag(color, label, msg):
    print(f"{color}{BLD}[{label}]{RESET} {msg}")

# ── 1. Ping TCP básico ──────────────────────────────────────────────────────────
tag(CYN, "TCP", f"Testando porta TCP {ESP_IP}:{ESP_PORT}...")
try:
    s = socket.create_connection((ESP_IP, ESP_PORT), timeout=3)
    s.close()
    tag(GRN, "TCP", f"Porta {ESP_PORT} está ABERTA. ESP32 acessível na rede.")
except Exception as e:
    tag(RED, "TCP", f"FALHOU: {e}")
    tag(RED, "ERRO", f"""
O ESP32 NÃO está acessível em {ESP_IP}:{ESP_PORT}.

Verifique:
  1. ESP32 está ligado e com o firmware gravado?
  2. Seu PC e o ESP32 estão na mesma rede Wi-Fi?
  3. O IP {ESP_IP} está correto? (veja o Serial Monitor do Arduino IDE)
  4. Tente: ping {ESP_IP}
""")
    sys.exit(1)

# ── 2. Handshake WebSocket manual ──────────────────────────────────────────────
import base64, hashlib, struct, threading

def ws_key():
    import os
    return base64.b64encode(os.urandom(16)).decode()

def ws_frame(payload: bytes, opcode=0x1, mask=True):
    import os
    length = len(payload)
    frame = bytearray()
    frame.append(0x80 | opcode)  # FIN + opcode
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
    """Read one WebSocket frame, return text payload."""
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
    if op == 0x8:  # close
        return None
    if op in (0x1, 0x2):
        return data.decode("utf-8", errors="replace")
    return ""

tag(CYN, "WS", f"Iniciando handshake WebSocket em ws://{ESP_IP}:{ESP_PORT}...")

sock = socket.create_connection((ESP_IP, ESP_PORT), timeout=5)
sock.settimeout(5)

key = ws_key()
accept_key = base64.b64encode(
    hashlib.sha1((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()).digest()
).decode()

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

# Read HTTP response
resp = b""
while b"\r\n\r\n" not in resp:
    resp += sock.recv(1024)
resp_str = resp.decode("utf-8", errors="replace")

if "101" in resp_str:
    tag(GRN, "WS", "Handshake OK! Conectado via WebSocket.")
else:
    tag(RED, "WS", f"Handshake FALHOU:\n{resp_str}")
    sock.close()
    sys.exit(1)

# ── 3. Enviar PING e BLINK, depois escutar por 5 segundos ───────────────────────
ping_cmd = json.dumps({"type": "PING", "req_id": "diag-001"})
blink_cmd = json.dumps({"type": "CMD", "cmd": "blink", "target": "ESP_MASTER", "req_id": "diag-blink"})

tag(CYN, "SEND", f"-> {ping_cmd}")
sock.sendall(ws_frame(ping_cmd.encode()))
time.sleep(0.5)

tag(CYN, "SEND", f"-> {blink_cmd}")
sock.sendall(ws_frame(blink_cmd.encode()))

tag(CYN, "LISTEN", "Escutando respostas por 6 segundos...")
start_time = time.time()
sock.settimeout(1.0)
while time.time() - start_time < 6.0:
    try:
        resp = ws_recv(sock)
        if resp:
            tag(GRN, "RECV", f"<- {resp}")
        elif resp is None:
            tag(YEL, "INFO", "Socket fechado pelo servidor.")
            break
    except socket.timeout:
        continue
    except Exception as e:
        tag(RED, "ERRO", f"Erro na escuta: {e}")
        break

sock.close()
tag(GRN, "FIM", "Diagnóstico concluído.")
