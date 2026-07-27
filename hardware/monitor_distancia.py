import serial
import json
import time

ESP_PORT = 'COM5'
BAUD = 115200

def monitorar_distancia():
    print(f"Conectando ao ESP32 via USB na porta {ESP_PORT}...")
    try:
        ser = serial.Serial(ESP_PORT, BAUD, timeout=1)
        print("Conectado! Lendo distância a cada 1 segundo...")
        print("=> Mova o objeto na frente do sensor agora! <=")
        print("="*50)
        
        # Limpa o buffer inicial
        time.sleep(1)
        ser.read_all()
        
        while True:
            # Monta o comando DIST
            cmd = '{"type":"CMD","cmd":"DIST","target":"ARD_05"}\n'
            ser.write(cmd.encode('utf-8'))
            
            start_time = time.time()
            got_response = False
            
            # Aguarda resposta por ate 2 segundos
            while time.time() - start_time < 2.0:
                if ser.in_waiting:
                    line = ser.readline().decode('utf-8', errors='ignore').strip()
                    if line.startswith('{'):
                        try:
                            data = json.loads(line)
                            if data.get("type") == "report" and data.get("routine_id") == "DIST":
                                got_response = True
                                if data.get("status") == "OK":
                                    raw_msg = data.get("raw", "")
                                    partes = raw_msg.split()
                                    distancia = "???"
                                    for p in partes:
                                        if p.startswith("distance_cm="):
                                            distancia = p.split("=")[1]
                                    
                                    print(f"[DIST] Objeto detectado a: {distancia} cm")
                                else:
                                    print(f"[WARN] Erro ou Timeout: {data}")
                                break
                        except json.JSONDecodeError:
                            pass
                time.sleep(0.01)
            
            if not got_response:
                print("[TIMEOUT] Aguardando sensor...")
            
            time.sleep(1)

    except serial.SerialException:
        print(f"Erro: Não foi possível abrir {ESP_PORT}. Ela pode estar em uso.")
    except KeyboardInterrupt:
        print("\nSaindo...")

if __name__ == "__main__":
    monitorar_distancia()
