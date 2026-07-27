import serial
import time

try:
    print("Conectando ao Arduino Uno na COM4...")
    ser = serial.Serial('COM4', 115200, timeout=2)
    time.sleep(2)  # aguarda o reset do Arduino ao abrir a porta
    ser.read_all() # limpa qualquer lixo do buffer

    print("\n" + "="*70)
    print("   DISPARANDO O TESTE AUTOMATICO (RUN 5) DIRETAMENTE NO ARDUINO")
    print("   Isso deve: Liga Rele (Active-High) -> CW 3s -> Freio 0.5s -> CCW 3s -> Desliga Rele")
    print("="*70 + "\n")

    print("Enviando comando: RUN 5")
    ser.write(b"RUN 5\n")
    
    # Monitora a resposta por 10 segundos
    t0 = time.time()
    while time.time() - t0 < 10:
        if ser.in_waiting:
            line = ser.readline().decode('utf-8', errors='ignore').strip()
            if line:
                print(f"[ARD RX]: {line}")
        time.sleep(0.01)

    ser.close()
    print("\nMonitoramento concluido.")
except Exception as e:
    print("Erro no script:", e)
