import serial
import time

ser = serial.Serial('COM4', 115200, timeout=1)
time.sleep(2)
ser.read_all()
print("\n" + "="*70)
print("   INICIANDO LEITURA DO TESTE DE INTEGRIDADE DO PINO 7")
print("   Conecte um fio do PINO 7 ao PINO 6 do Arduino.")
print("   Acompanhe os resultados abaixo por 60 segundos...")
print("="*70 + "\n")

t0 = time.time()
try:
    while time.time() - t0 < 60:
        if ser.in_waiting:
            line = ser.readline().decode('utf-8', errors='ignore').strip()
            if line:
                ts = time.strftime("%H:%M:%S")
                print(f"[{ts}] {line}")
        time.sleep(0.01)
except KeyboardInterrupt:
    pass
finally:
    ser.close()
    print("\nFim do monitoramento.")
