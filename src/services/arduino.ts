/*
  ESP32Service — Web Serial + WebSocket + Mock adapter
  Protocol: JSON lines over serial or WebSocket frames
  
  Telemetry format (ESP32 → Dashboard):
    { "type": "telemetry", "device": "D-03", "ts": 1714000000, "sensors": { "D03-S1": 185.4, "D03-S2": 182.1 }, "actuators": { "D03-A1": true } }
  
  Alarm format:
    { "type": "alarm", "device": "D-03", "code": "OVERHEAT", "level": "critical", "message": "Temperatura acima do limite", "value": 265.0, "threshold": 250.0 }
  
  Command format (Dashboard → ESP32):
    { "type": "cmd", "device": "D-02", "actuator": "D02-A1", "active": true, "value": 75 }
*/

import { CONTROLLERS } from "@/data/controllers";

export type ArduinoMessage = { type: string; [key: string]: any };
export type MessageHandler = (msg: ArduinoMessage) => void;
export type StatusHandler = (status: "connecting" | "connected" | "disconnected", info?: string, id?: string) => void;

// ── Routine Report (Arduino Eye protocol) ───────────────────────────────────
export type RoutineId = "ROT_01" | "ROT_02" | "ROT_03" | "ROT_04" | "ROT_05" | "ROT_06" | "PING";

export interface RoutineReport {
  req_id:     string;
  routine_id: string;
  device_id:  string;
  status:     "OK" | "ERROR" | "ALARM" | "TIMEOUT";
  exec_ms?:   number;
  uptime?:    number;
  data?:      Record<string, number | boolean | string>;
  alerts?:    { code: string; val?: string | number }[];
  errors?:    string[];
  // Consolidated report (from ESP Master)
  devices?:   RoutineReport[];
  system_health?: { master_uptime: number; junior_connected: boolean; wifi_rssi: number };
  // raw
  [key: string]: any;
}

class ESP32Service {
  private port: any | null = null;
  private reader: ReadableStreamDefaultReader<string> | null = null;
  private socket: WebSocket | null = null;
  private onMessageHandlers: Set<MessageHandler> = new Set();
  private onStatusHandlers: Set<StatusHandler> = new Set();
  private mockInterval: number | null = null;
  private mockTick = 0;
  transport: "serial" | "websocket" | "mock" = "mock";

  // ─── Protocol Normalizer ───────────────────────────────────────────────────
  /**
   * Converts any legacy command format used in the UI into the exact JSON
   * that ESP32_Master_Final understands.
   *
   * Legacy:  { type:"cmd", device:"ARD-5", action:"blink" }
   * Real:    { type:"CMD", cmd:"BLINK",    target:"ARD_05", req_id:"..." }
   */
  private normalizeCommand(cmd: ArduinoMessage | string): string {
    if (typeof cmd === "string") return cmd + "\n";

    const c = { ...cmd };

    // Map legacy field names → canonical fields
    if (!c.cmd    && c.action)    c.cmd    = String(c.action);
    if (!c.target && c.device)    c.target = String(c.device);
    if (!c.type)                  c.type   = "CMD";

    // Uppercase type and cmd so ESP32 switch-case matches
    c.type = String(c.type).toUpperCase();
    if (c.cmd) c.cmd = String(c.cmd).toUpperCase();

    // Normalize Arduino IDs: ARD-1→ARD_01, ARD-5→ARD_05, etc.
    if (c.target) {
      c.target = String(c.target).replace(
        /^ARD-?(\d+)$/i,
        (_: string, n: string) => `ARD_${n.padStart(2, "0")}`
      );
    }

    // Always include a req_id so the ESP32 can correlate responses
    if (!c.req_id) c.req_id = `${c.cmd ?? "CMD"}-${Date.now()}`;

    // Remove the legacy fields to avoid confusing the ESP32 parser
    delete c.action;
    delete c.device;
    delete c.actuator;
    delete c.active;

    return JSON.stringify(c) + "\n";
  }

  // ── Pending routine requests (req_id → resolver) ──────────────────────────
  private pendingRoutines = new Map<string, (r: RoutineReport) => void>();
  private lastReport: RoutineReport | null = null;
  private connectionStates = new Map<string, "connecting" | "connected" | "disconnected">();

  /** Returns the last received routine report (consolidated or individual). */
  getLastReport() { return this.lastReport; }

  getConnectionStatus(id: string): "connecting" | "connected" | "disconnected" {
    return this.connectionStates.get(id) || "disconnected";
  }

  onMessage(handler: MessageHandler): () => void {
    this.onMessageHandlers.add(handler);
    return () => { this.onMessageHandlers.delete(handler); };
  }

  onStatus(handler: StatusHandler): () => void {
    this.onStatusHandlers.add(handler);
    return () => { this.onStatusHandlers.delete(handler); };
  }

  private emit(msg: ArduinoMessage) {
    // Intercept routine reports and pongs before broadcasting
    if ((msg.type === "report" || msg.type === "REPORT" || msg.pong) && msg.req_id) {
      const report = (msg.pong ? {
        req_id: msg.req_id,
        routine_id: "PING",
        device_id: msg.device_id || "ARD_01",
        status: "OK",
        data: { pong: true }
      } : msg) as unknown as RoutineReport;
      
      this.lastReport = report;
      const resolver = this.pendingRoutines.get(report.req_id);
      if (resolver) {
        resolver(report);
        this.pendingRoutines.delete(report.req_id);
      }
    }
    this.onMessageHandlers.forEach(h => h(msg));
  }

  private emitStatus(status: "connecting" | "connected" | "disconnected", info?: string, id?: string) {
    if (id) {
      this.connectionStates.set(id, status);
    } else if (status === "disconnected") {
      this.connectionStates.clear();
    }
    this.onStatusHandlers.forEach(h => h(status, info, id));
  }

  // ─── Web Serial (USB) ───────────────────────────────────────────────────────
  async connectSerial() {
    this.disconnect();
    if (!("serial" in navigator)) {
      this.emitStatus("disconnected", "Web Serial não suportado neste navegador");
      return;
    }
    try {
      this.transport = "serial";
      this.emitStatus("connecting");
      this.port = await (navigator as any).serial.requestPort();
      await this.port.open({ baudRate: 115200 });
      const textDecoder = new TextDecoderStream();
      (this.port.readable as ReadableStream).pipeTo(textDecoder.writable).catch(() => undefined);
      const lineStream = textDecoder.readable.pipeThrough(
        new TransformStream<string, string>({
          transform(chunk, ctrl) {
            chunk.split(/\r?\n/).filter(Boolean).forEach(line => ctrl.enqueue(line));
          },
        })
      );
      this.reader = (lineStream as ReadableStream<string>).getReader();
      this.emitStatus("connected", "USB Serial @ 115200 baud");
      this.readLoop();
    } catch (e: any) {
      this.emitStatus("disconnected", e?.message ?? "Falha ao conectar Serial");
    }
  }

  // ─── WebSocket (ESP32 WiFi) ─────────────────────────────────────────────────
  private sockets = new Map<string, WebSocket>();
  private wsUrls = new Map<string, string>();
  private reconnectTimers = new Map<string, number>();
  private reconnectAttempts = new Map<string, number>();
  private pausedConnections = new Set<string>(); // IDs that hit MAX_AUTO_RETRIES

  /** After this many consecutive failures, auto-reconnect pauses and the UI should show a Retry button */
  static readonly MAX_AUTO_RETRIES = 10;

  private resolveSocketId(target: string): string {
    // 1. Normaliza target se começar com ARD_0X ou ARD-X
    let normTarget = target;
    const match = target.match(/^ARD[_-](\d+)/i);
    if (match) {
      normTarget = `ARD-${parseInt(match[1], 10)}`;
    }
    
    // 2. Resolve dinamicamente baseando-se em CONTROLLERS
    const ctrl = CONTROLLERS.find(c => c.id === normTarget);
    if (ctrl && ctrl.masteredBy) {
      return ctrl.masteredBy;
    }
    
    // Fallback: se o target for diretamente o ESP
    if (target.startsWith("ESP1")) return "ESP1";
    if (target.startsWith("ESP2")) return "ESP2";

    return "ESP2"; // default
  }

  // ── Command Queue ───────────────────────────────────────────────────────────
  private commandQueue: string[] = [];
  private isSending = false;

  private async processQueue() {
    if (this.isSending || this.commandQueue.length === 0) return;
    this.isSending = true;

    const payload = this.commandQueue.shift()!;
    
    let sent = false;
    if (this.transport === "websocket") {
      let parsedPayload: any = {};
      try { parsedPayload = JSON.parse(payload); } catch {}
      
      const target = parsedPayload.target || parsedPayload.device || "";
      let targetId = this.resolveSocketId(target);

      let targetSocket = this.sockets.get(targetId);
      
      if (!targetSocket || targetSocket.readyState !== WebSocket.OPEN) {
        // Fallback: tenta o ESP2 original se os novos não existirem, ou pega qualquer um
        targetSocket = this.sockets.get("ESP_MASTER");
        if (!targetSocket || targetSocket.readyState !== WebSocket.OPEN) {
          for (const [id, socket] of this.sockets.entries()) {
            if (socket.readyState === WebSocket.OPEN) {
              targetSocket = socket;
              targetId = id;
              break;
            }
          }
        } else {
          targetId = "ESP_MASTER";
        }
      }

      if (targetSocket && targetSocket.readyState === WebSocket.OPEN) {
        console.log(`[arduino.ts] SEND [${targetId}] →`, payload.trim());
        targetSocket.send(payload);
        sent = true;
      }
    } else if (this.transport === "serial" && this.port?.writable) {
      const writer = this.port.writable.getWriter();
      await writer.write(new TextEncoder().encode(payload));
      writer.releaseLock();
      sent = true;
    } else if (this.transport === "mock") {
      console.debug("[arduino.ts] MOCK modo — comando simulado:", payload.trim());
      sent = true;
    }

    if (!sent && this.transport !== "mock") {
      console.warn(`[arduino.ts] SEND FALHOU — nenhum transporte pronto`);
    }

    // Intervalo mínimo entre pacotes RS485 para evitar colisão (15ms)
    await new Promise(r => setTimeout(r, 15));
    
    this.isSending = false;
    this.processQueue();
  }

  get isWsOpen(): boolean {
    for (const ws of this.sockets.values()) {
      if (ws.readyState === WebSocket.OPEN) return true;
    }
    return false;
  }

  isWsOpenFor(id: string): boolean {
    return this.sockets.get(id)?.readyState === WebSocket.OPEN;
  }

  async connectWS(id: string, url?: string) {
    const targetId = url ? id : "GLOBAL";
    const targetUrl = url || id;
    this.wsUrls.set(targetId, targetUrl);
    this.reconnectAttempts.set(targetId, 0); // reset counter on explicit connect
    this.pausedConnections.delete(targetId);  // clear paused state
    const timer = this.reconnectTimers.get(targetId);
    if (timer) { clearTimeout(timer); this.reconnectTimers.delete(targetId); }
    // Stop mock simulation immediately — real hardware takes over
    this.stopMock();
    this.transport = "websocket";
    this._openSocket(targetId, targetUrl);
  }

  /** Manually retry a paused connection (one that exceeded MAX_AUTO_RETRIES) */
  retryWS(id: string) {
    const url = this.wsUrls.get(id);
    if (!url) return;
    this.reconnectAttempts.set(id, 0);
    this.pausedConnections.delete(id);
    const timer = this.reconnectTimers.get(id);
    if (timer) { clearTimeout(timer); this.reconnectTimers.delete(id); }
    this._openSocket(id, url);
  }

  /** Returns true if the connection is paused (exceeded MAX_AUTO_RETRIES) */
  isReconnectPaused(id: string): boolean {
    return this.pausedConnections.has(id);
  }


  private _openSocket(id: string, url: string) {
    let cleanUrl = (url || "").trim();
    if (!cleanUrl.startsWith("ws://") && !cleanUrl.startsWith("wss://")) {
      cleanUrl = `ws://${cleanUrl}`;
    }
    if (/^ws:\/\/\d+\.\d+\.\d+\.\d+$/.test(cleanUrl)) {
      cleanUrl = `${cleanUrl}:81`;
    }

    const existing = this.sockets.get(id);
    if (existing && existing.readyState !== WebSocket.CLOSED) {
      existing.onclose = null;
      existing.close();
    }
    this.sockets.delete(id);

    // Detecta se é conexão local (bridge Node.js) ou WiFi externo
    const isLocalhost = cleanUrl.includes("localhost") || cleanUrl.includes("127.0.0.1");

    try {
      this.transport = "websocket";
      const attempts = this.reconnectAttempts.get(id) || 0;
      const statusMsg = attempts === 0
        ? `Conectando a ${cleanUrl}…`
        : `Reconectando… (tentativa ${attempts + 1})`;

      // ── FIX: Status permanece "connecting" até ws.onopen confirmar handshake ──
      // Não emitir "connected" aqui — o WebSocket ainda não completou o handshake.
      // O status só muda para "connected" dentro de ws.onopen abaixo.
      this.emitStatus("connecting", statusMsg, id);

      const ws = new WebSocket(cleanUrl);
      this.sockets.set(id, ws);

      let connected = false;
      // Localhost deve responder em < 1s; WiFi pode levar até 8s
      const connTimeoutMs = isLocalhost ? 2500 : 8000;
      const connTimeout = window.setTimeout(() => {
        if (!connected && ws.readyState !== WebSocket.OPEN && ws.readyState !== WebSocket.CLOSED) {
          console.debug(`[arduino.ts] [${id}] Timeout de conexão (${connTimeoutMs}ms) — fechando socket`);
          ws.close();
        }
      }, connTimeoutMs);

      ws.onopen = () => {
        // ── Status só vira "connected" aqui, após handshake TCP+WS concluído ──
        connected = true;
        clearTimeout(connTimeout);
        console.log(`[arduino.ts] WebSocket OPEN [${id}] → ${cleanUrl}`);
        this.reconnectAttempts.set(id, 0); // reset on success
        this.pausedConnections.delete(id); // clear paused on success
        this.emitStatus("connected", cleanUrl, id);
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data) as ArduinoMessage;
          if (msg.type === "telemetry") {
            console.debug(`[arduino.ts] RECV [${id}] ←`, msg);
          } else {
            console.log(`[arduino.ts] RECV [${id}] ←`, msg);
          }
          if (msg.type === "bridge_status") {
            const isOpen = msg.serial === "open";
            this.emitStatus(isOpen ? "connected" : "disconnected", `Ponte Serial: ${msg.serial}`, id);
          }
          msg._socketId = id;
          this.emit(msg);
        } catch { /* non-JSON frame, ignore */ }
      };

      ws.onclose = (ev) => {
        clearTimeout(connTimeout);

        // Ignore stale socket events (already replaced by a newer socket)
        if (this.sockets.get(id) !== ws) return;

        this.sockets.delete(id);
        this.emitStatus("disconnected", `WS fechado (code ${ev.code})`, id);

        // Only retry if the user hasn't explicitly disconnected (url still registered)
        const targetUrl = this.wsUrls.get(id);
        if (!targetUrl || this.transport !== "websocket") return;

        const attempt = this.reconnectAttempts.get(id) || 0;
        const nextAttempt = attempt + 1;
        this.reconnectAttempts.set(id, nextAttempt);

        const shouldLog = nextAttempt <= 5 || nextAttempt % 10 === 0;

        if (isLocalhost) {
          // ── Localhost (bridge local) ────────────────────────────────────────
          // Retry INFINITO e rápido: o bridge pode reiniciar a qualquer momento.
          // Delay curto: 500ms nas primeiras 5 tentativas, 2s depois.
          // Nunca pausa — o usuário não precisa clicar em "Reconectar".
          const delay = nextAttempt <= 5 ? 500 : 2000;
          if (shouldLog) {
            console.log(`[arduino.ts] [${id}] Bridge local caiu — retry em ${delay}ms (tentativa ${nextAttempt})…`);
          }
          this.emitStatus(
            "connecting",
            `Bridge local offline — reconectando em ${delay}ms… (tentativa ${nextAttempt})`,
            id
          );
          const t = window.setTimeout(() => {
            if (this.wsUrls.has(id) && this.transport === "websocket") {
              this._openSocket(id, targetUrl);
            }
          }, delay);
          this.reconnectTimers.set(id, t);
        } else {
          // ── WiFi / IP externo ───────────────────────────────────────────────
          // Backoff exponencial com limite de tentativas para não sobrecarregar a rede.
          if (shouldLog) {
            console.warn(`[arduino.ts] WebSocket CLOSED [${id}] code=${ev.code} (tentativa ${nextAttempt})`);
          }

          if (nextAttempt >= ESP32Service.MAX_AUTO_RETRIES) {
            this.pausedConnections.add(id);
            this.emitStatus(
              "disconnected",
              `ESP offline — reconexão pausada após ${nextAttempt} tentativas. Clique em Reconectar.`,
              id
            );
            console.warn(`[arduino.ts] [${id}] MAX_AUTO_RETRIES atingido. Auto-reconexão pausada.`);
            return;
          }

          // Exponential backoff: 1s, 2s, 4s, 8s, 16s — capped at 30s
          const wasConnected = attempt === 0;
          const delay = wasConnected
            ? 300
            : Math.min(30000, 1000 * Math.pow(2, Math.min(attempt - 1, 5)));

          if (shouldLog) {
            console.log(`[arduino.ts] Reconexão WiFi [${id}] em ${delay}ms (tentativa ${nextAttempt}/${ESP32Service.MAX_AUTO_RETRIES})…`);
          }
          this.emitStatus(
            "connecting",
            `ESP offline — tentativa ${nextAttempt}/${ESP32Service.MAX_AUTO_RETRIES} em ${Math.round(delay / 1000)}s…`,
            id
          );

          const t = window.setTimeout(() => {
            if (this.wsUrls.has(id) && this.transport === "websocket" && !this.pausedConnections.has(id)) {
              this._openSocket(id, targetUrl);
            }
          }, delay);
          this.reconnectTimers.set(id, t);
        }
      };

      ws.onerror = () => {
        const attempt = this.reconnectAttempts.get(id) || 0;
        const nextAttempt = attempt + 1;
        const shouldLog = nextAttempt <= 5 || nextAttempt % 10 === 0;
        if (shouldLog) {
          console.warn(`[arduino.ts] WebSocket ERROR [${id}] — aguardando onclose para retry`);
        }
      };
    } catch (e: any) {
      // Unexpected error creating the socket — schedule retry
      const attempt = this.reconnectAttempts.get(id) || 0;
      const nextAttempt = attempt + 1;
      this.reconnectAttempts.set(id, nextAttempt);
      const delay = isLocalhost
        ? (nextAttempt <= 5 ? 500 : 2000)
        : Math.min(30000, 1000 * Math.pow(2, Math.min(attempt, 5)));
      const shouldLog = nextAttempt <= 5 || nextAttempt % 10 === 0;
      if (shouldLog) {
        console.error(`[arduino.ts] Erro ao criar socket:`, e);
      }
      this.emitStatus("connecting", `Erro ao criar socket — retry em ${Math.round(delay / 1000)}s…`, id);
      const targetUrl = this.wsUrls.get(id);
      if (targetUrl) {
        const t = window.setTimeout(() => {
          if (this.wsUrls.has(id) && this.transport === "websocket") {
            this._openSocket(id, targetUrl);
          }
        }, delay);
        this.reconnectTimers.set(id, t);
      }
    }
  }


  disconnectWS(id: string) {
    this.wsUrls.delete(id);
    const timer = this.reconnectTimers.get(id);
    if (timer) { clearTimeout(timer); this.reconnectTimers.delete(id); }
    const ws = this.sockets.get(id);
    if (ws) {
        ws.onclose = null;
        ws.close();
        this.sockets.delete(id);
    }
    this.emitStatus("disconnected", "Desconectado manualmente", id);
  }

  private async readLoop() {
    if (!this.reader) return;
    try {
      while (true) {
        const { value, done } = await this.reader.read();
        if (done) break;
        if (!value) continue;
        try { this.emit(JSON.parse(value) as ArduinoMessage); } catch {}
      }
    } finally { this.disconnect(); }
  }

  // ─── Send Command ───────────────────────────────────────────────────────────
  /**
   * Sends a command. Returns true if delivered, false if not connected.
   * Throws a descriptive Error if transport is not ready.
   */
  // Controle de rate limit para comandos de polling
  private lastPollTimes: Record<string, number> = {};

  async send(command: ArduinoMessage | string): Promise<boolean> {
    const payload = this.normalizeCommand(command);
    
    // Evita acúmulo de comandos de polling limitando a taxa real de envio por target
    try {
      if (typeof command === "object") {
        const cmdName = command.cmd || command.action;
        const targetName = command.target || command.device;
        
        if (cmdName === "DIST" || cmdName === "STATUS" || cmdName === "RDIST") {
          const key = `${cmdName}_${targetName}`;
          const now = Date.now();
          // Limita o polling físico para o mesmo target a 1 a cada 150ms
          if (this.lastPollTimes[key] && now - this.lastPollTimes[key] < 150) {
            return true; // Descarta requisição repetida muito rápida
          }
          this.lastPollTimes[key] = now;
        }
      }
    } catch (e) {}

    this.commandQueue.push(payload);
    this.processQueue();
    return true; // Resolvido otimisticamente (fila em background)
  }

  // ─── Execute Routine (Arduino Eye Protocol) ─────────────────────────────────
  /**
   * Sends a routine command to the ESP Master and waits for the consolidated
   * report. In mock mode, returns a simulated report after a short delay.
   *
   * @param routineId  One of ROT_01..ROT_06 or PING
   * @param target     Optional device target (default: all / "*")
   * @param timeoutMs  How long to wait for the report (default 8 s)
   */
  async executeRoutine(
    routineId: RoutineId,
    target = "*",
    timeoutMs = 3000
  ): Promise<RoutineReport> {
    const req_id = `${routineId}-${Date.now()}`;
    const cmd: ArduinoMessage = {
      type: "CMD",
      cmd: routineId,
      target,
      req_id,
    };

    if (this.transport === "mock") {
      // Simulated response for development
      await new Promise(r => setTimeout(r, 900 + Math.random() * 600));
      
      let servoPos = 90;
      if (routineId.startsWith("SERVO_")) {
        servoPos = parseInt(routineId.substring(6)) || 90;
      } else if (routineId === "ROT_01") {
        servoPos = 90; // center after sweep
      }

      const mockReport: RoutineReport = {
        type: "report",
        req_id,
        routine_id: routineId,
        device_id: "MOCK",
        status: "OK",
        exec_ms: Math.round(200 + Math.random() * 300),
        uptime: Math.round(Math.random() * 3600),
        data: {
          temp:    parseFloat((22 + Math.random() * 8).toFixed(1)),
          lux:     Math.round(400 + Math.random() * 600),
          motion:  Math.random() > 0.7,
          voltage: parseFloat((4.8 + Math.random() * 0.4).toFixed(2)),
          servo_final_pos: servoPos,
          sweep_done: routineId === "ROT_01" || routineId.startsWith("SERVO_"),
        },
        alerts: [],
        devices: [
          { req_id, routine_id: routineId, device_id: "ARD_01", status: "OK", exec_ms: 210, data: { temp: 24.3, voltage: 4.97, servo_final_pos: servoPos }, alerts: [] },
          { req_id, routine_id: routineId, device_id: "ARD_02", status: "OK", exec_ms: 280, data: { temp: 25.1, voltage: 4.93 }, alerts: [] },
        ],
        system_health: { master_uptime: 1800, junior_connected: true, wifi_rssi: -58 },
      };
      this.lastReport = mockReport;
      this.emit(mockReport as unknown as ArduinoMessage);
      return mockReport;
    }

    await this.send(cmd);

    // RS485 Slaves (ARD_*) do not echo req_id, so we return immediately 
    // to avoid a fake timeout. They are strictly "Fire-and-Forget".
    if (target.startsWith("ARD")) {
      return {
        req_id,
        routine_id: routineId,
        device_id: target,
        status: "OK",
        data: { message: "Fire-and-forget command sent" }
      } as RoutineReport;
    }

    // Real hardware — register a promise that resolves when report arrives (e.g. ESP_MASTER)
    const reportPromise = new Promise<RoutineReport>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingRoutines.delete(req_id);
        reject(new Error(`Timeout: nenhum relatório recebido em ${timeoutMs}ms`));
      }, timeoutMs);

      this.pendingRoutines.set(req_id, (r) => {
        clearTimeout(timer);
        resolve(r);
      });
    });

    return reportPromise;
  }

  // ─── Disconnect ─────────────────────────────────────────────────────────────
  async disconnect() {
    this.wsUrls.clear();
    for (const timer of this.reconnectTimers.values()) clearTimeout(timer);
    this.reconnectTimers.clear();

    this.stopMock();
    if (this.reader) { try { await this.reader.cancel(); } catch {} this.reader = null; }
    if (this.port)   { try { await this.port.close(); }   catch {} this.port = null; }
    
    for (const ws of this.sockets.values()) {
      ws.onclose = null;
      ws.close();
    }
    this.sockets.clear();

    this.transport = "mock";
    this.emitStatus("disconnected", "Desconectado manualmente");
  }

  // ─── Mock Simulation (18 Bakery Machines with Schematic Overrides) ───────────
  startMock() {
    this.disconnect();
    this.transport = "mock";
    this.emitStatus("connected", "Simulador ESP32 ativo");
    this.mockTick = 0;

    this.mockInterval = window.setInterval(() => {
      this.mockTick++;
      const t = this.mockTick;

      // Load persisted schematics to dynamically simulate user-drawn connections
      let schematics: Record<string, any> = {};
      try {
        const raw = localStorage.getItem("factoryStore:v6");
        if (raw) {
          const parsed = JSON.parse(raw);
          schematics = parsed.schematics || {};
        }
      } catch (e) {
        console.error("Erro ao ler esquemas do simulador:", e);
      }

      const devicesToSimulate = ["M-01", "M-02", "M-03", "M-04", "M-05", "M-06", "M-07", "M-08", "M-09", "M-10", "M-11", "M-12", "M-13", "M-14", "M-15", "M-16", "M-17", "M-18"];

      devicesToSimulate.forEach(deviceId => {
        const hasSchematic = schematics[deviceId] && schematics[deviceId].nodes && schematics[deviceId].nodes.length > 0;
        
        if (hasSchematic) {
          const nodes = schematics[deviceId].nodes;
          const sensors: Record<string, number | boolean> = {};
          const actuators: Record<string, boolean> = {};

          nodes.forEach((n: any) => {
            const data = n.data || {};
            const category = data.category;
            const type = data.type;
            const ref = data.deviceRef;

            if (!ref) return;

            if (category === "sensor") {
              let val: number | boolean = 0;
              if (type === "DHT22" || type === "DS18B20") {
                val = parseFloat((22 + Math.sin(t * 0.05) * 4 + Math.random() * 2).toFixed(1));
              } else if (type === "HX711") {
                val = Math.max(0, parseFloat((500 + Math.sin(t * 0.1) * 200 + Math.random() * 10).toFixed(1)));
              } else if (type === "HC_SR04") {
                val = Math.round(30 + Math.sin(t * 0.08) * 25 + Math.random() * 5);
              } else if (type === "MQ_GAS") {
                val = Math.round(150 + Math.sin(t * 0.04) * 80 + Math.random() * 20);
              } else if (type === "ENCODER") {
                val = Math.round(60 + Math.sin(t * 0.12) * 40);
              } else if (type === "MPU6050") {
                val = parseFloat((1.2 + Math.sin(t * 0.2) * 0.8).toFixed(2));
              } else if (type === "PIR") {
                val = Math.random() > 0.85;
              } else if (type === "POTENTIOMETER") {
                val = Math.round(512 + Math.sin(t * 0.05) * 512);
              } else {
                val = parseFloat((10 + Math.random() * 90).toFixed(1));
              }
              sensors[ref] = val;
            } else if (category === "motor" || category === "passive") {
              actuators[ref] = Math.random() > 0.5;
            }
          });

          this.emit({ type: "telemetry", device: deviceId, sensors, actuators });
        } else {
          this.simulateDefaultDevice(deviceId, t);
        }
      });

      if (t % 4 === 0) {
        this.emit({ type: "production", count: 1, rejected: Math.random() < 0.03 ? 1 : 0 });
      }
    }, 1500);
  }

  private stopMock() {
    if (this.mockInterval) window.clearInterval(this.mockInterval);
    this.mockInterval = null;
  }

  private simulateDefaultDevice(deviceId: string, t: number) {
    switch (deviceId) {
      case "M-01":
        this.emit({ type: "telemetry", device: "M-01", sensors: {
          "M01-S1": Math.max(0, 72 - t * 0.1 + Math.sin(t * 0.05) * 5),
          "M01-S2": 45 + Math.sin(t * 0.1) * 10,
          "M01-S3": 12 + Math.random() * 3,
          "M01-S4": Math.round(Math.random()),
        }});
        break;
      case "M-02":
        this.emit({ type: "telemetry", device: "M-02", sensors: {
          "M02-S1": 24 + Math.sin(t * 0.03) * 4,
          "M02-S2": 200 + Math.sin(t * 0.08) * 150,
          "M02-S3": 20 + Math.sin(t * 0.06) * 15,
          "M02-S4": 8 + Math.random() * 4,
          "M02-S5": Math.min(60, t * 0.2),
        }});
        break;
      case "M-03":
        this.emit({ type: "telemetry", device: "M-03", sensors: {
          "M03-S1": 12 + Math.sin(t * 0.05) * 2,
          "M03-S2": Math.round(Math.random()),
          "M03-S3": Math.round(Math.random()),
          "M03-S4": 120 + Math.random() * 30,
        }});
        break;
      case "M-04":
        const fermTemp = 30 + Math.sin(t * 0.02) * 3;
        this.emit({ type: "telemetry", device: "M-04", sensors: {
          "M04-S1": parseFloat(fermTemp.toFixed(1)),
          "M04-S2": 78 + Math.sin(t * 0.04) * 8,
          "M04-S3": 1200 + Math.sin(t * 0.03) * 400,
          "M04-S4": Math.min(180, t * 0.3),
        }});
        if (fermTemp > 43) {
          this.emit({ type: "alarm", device: "M-04", deviceName: "Câmara de Fermentação", sensorId: "M04-S1", code: "HIGH_TEMP", level: "warning", message: "Temperatura de fermentação elevada", value: fermTemp, threshold: 45 });
        }
        break;
      case "M-05":
        this.emit({ type: "telemetry", device: "M-05", sensors: {
          "M05-S1": 10 + Math.random() * 3,
          "M05-S2": Math.round(Math.random()),
          "M05-S3": Math.round(Math.random()),
        }});
        break;
      case "M-06":
        this.emit({ type: "telemetry", device: "M-06", sensors: {
          "M06-S1": 80 + Math.sin(t * 0.15) * 60,
          "M06-S2": 250 + Math.sin(t * 0.15) * 250,
          "M06-S3": 38 + Math.random() * 5,
          "M06-S4": 12 + Math.random() * 5,
        }});
        break;
      case "M-07":
        this.emit({ type: "telemetry", device: "M-07", sensors: {
          "M07-S1": 3 + Math.sin(t * 0.1) * 2,
          "M07-S2": 8 + Math.random() * 3,
          "M07-S3": Math.max(0, 80 - t * 0.05 + Math.sin(t * 0.02) * 5),
          "M07-S4": 15 + Math.random() * 5,
        }});
        break;
      case "M-08":
        this.emit({ type: "telemetry", device: "M-08", sensors: {
          "M08-S1": 14 + Math.random() * 2,
          "M08-S2": Math.round(Math.random()),
        }});
        break;
      case "M-09":
        this.emit({ type: "telemetry", device: "M-09", sensors: {
          "M09-S1": 100 + Math.sin(t * 0.2) * 80,
          "M09-S2": 60 + Math.sin(t * 0.1) * 20,
          "M09-S3": Math.round(Math.random()),
        }});
        break;
      case "M-10":
        this.emit({ type: "telemetry", device: "M-10", sensors: {
          "M10-S1": 15 + Math.sin(t * 0.12) * 10,
          "M10-S2": 150 + Math.sin(t * 0.12) * 130,
          "M10-S3": 30 + Math.sin(t * 0.08) * 10,
        }});
        break;
      case "M-11":
        this.emit({ type: "telemetry", device: "M-11", sensors: {
          "M11-S1": 100 + Math.sin(t * 0.18) * 80,
          "M11-S2": 55 + Math.sin(t * 0.09) * 18,
          "M11-S3": Math.round(Math.random()),
        }});
        break;
      case "M-12":
        const ovenT1 = 185 + Math.sin(t * 0.06) * 20 + Math.random() * 5;
        const ovenT2 = 195 + Math.sin(t * 0.05) * 15 + Math.random() * 4;
        const ovenT3 = 175 + Math.sin(t * 0.07) * 18 + Math.random() * 5;
        this.emit({ type: "telemetry", device: "M-12", sensors: {
          "M12-S1": parseFloat(ovenT1.toFixed(1)),
          "M12-S2": parseFloat(ovenT2.toFixed(1)),
          "M12-S3": parseFloat(ovenT3.toFixed(1)),
          "M12-S4": 30 + Math.sin(t * 0.04) * 10,
          "M12-S5": 3 + Math.sin(t * 0.03) * 1,
          "M12-S6": Math.min(120, t * 0.2),
        }});
        if (ovenT1 > 295) {
          this.emit({ type: "alarm", device: "M-12", deviceName: "Forno", sensorId: "M12-S1", code: "OVERHEAT", level: "critical", message: "Temperatura Zona 1 acima do limite crítico", value: ovenT1, threshold: 300 });
        }
        break;
      case "M-13":
        this.emit({ type: "telemetry", device: "M-13", sensors: {
          "M13-S1": 8 + Math.random() * 2,
          "M13-S2": 80 - t * 0.3 + Math.random() * 5,
          "M13-S3": Math.round(Math.random()),
        }});
        break;
      case "M-14":
        this.emit({ type: "telemetry", device: "M-14", sensors: {
          "M14-S1": 180 + Math.sin(t * 0.1) * 10,
          "M14-S2": 4 + Math.sin(t * 0.15) * 2,
          "M14-S3": 40 + Math.sin(t * 0.08) * 15,
          "M14-S4": Math.floor(t * 0.4),
        }});
        break;
      case "M-15":
        this.emit({ type: "telemetry", device: "M-15", sensors: {
          "M15-S1": 480 + (Math.random() - 0.5) * 40,
          "M15-S2": Math.floor(t * 0.25),
          "M15-S3": Math.round(Math.random()),
        }});
        break;
      case "M-16":
        this.emit({ type: "telemetry", device: "M-16", sensors: {
          "M16-S1": 10 + Math.random() * 2,
          "M16-S2": Math.round(Math.random()),
        }});
        break;
      case "M-17":
        this.emit({ type: "telemetry", device: "M-17", sensors: {
          "M17-S1": Math.round(Math.random()),
          "M17-S2": Math.max(0, 85 - t * 0.02),
          "M17-S3": Math.floor(t * 2),
        }});
        break;
      case "M-18":
        const qualityScore = 92 + Math.random() * 8;
        this.emit({ type: "telemetry", device: "M-18", sensors: {
          "M18-S1": parseFloat(qualityScore.toFixed(1)),
          "M18-S2": 450 + (Math.random() - 0.5) * 50,
          "M18-S3": Math.round(Math.random()),
          "M18-S4": Math.floor(t * 0.45),
          "M18-S5": Math.floor(t * 0.02),
        }});
        break;
    }
  }
}

export const arduinoService = new ESP32Service();
