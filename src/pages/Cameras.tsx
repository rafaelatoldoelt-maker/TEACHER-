import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import { MainHeader } from "@/components/layout/MainHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Video, VideoOff, Settings, Plus, Play, Pause, AlertCircle, RefreshCw, Zap } from "lucide-react";
import { useFactory, Camera } from "@/store/factoryStore";
import { v4 as uuid } from "uuid";
import { toast } from "sonner";

// Total de slots de monitoramento CCTV pré-criados
const TOTAL_SLOTS = 4;

export default function CamerasPage() {
  const { cameras, dispatch } = useFactory();
  const [open, setOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<number | null>(null);
  const [editingCamera, setEditingCamera] = useState<Camera | null>(null);
  const [form, setForm] = useState({ name: "", url: "", type: "mjpeg" as Camera["type"], enabled: true });
  const [latencyOptimizer, setLatencyOptimizer] = useState(true);

  useEffect(() => {
    document.title = "Câmeras CCTV — Arduino Eye";
  }, []);

  const openConfigureSlot = (slotIndex: number) => {
    const existingCam = cameras[slotIndex];
    setEditingSlot(slotIndex);
    if (existingCam) {
      setEditingCamera(existingCam);
      setForm({ name: existingCam.name, url: existingCam.url, type: existingCam.type, enabled: existingCam.enabled });
    } else {
      setEditingCamera(null);
      setForm({ 
        name: `CCTV Canal ${slotIndex + 1}`, 
        url: slotIndex === 0 ? "http://192.168.4.1/mjpeg" : "", 
        type: "mjpeg", 
        enabled: true 
      });
    }
    setOpen(true);
  };

  const resetForm = () => {
    setEditingSlot(null);
    setEditingCamera(null);
    setForm({ name: "", url: "", type: "mjpeg", enabled: true });
  };

  const onSave = () => {
    if (!form.name || !form.url) {
      toast.error("Preencha o nome e a URL da transmissão!");
      return;
    }
    
    if (editingCamera) {
      dispatch({ type: "UPDATE_CAMERA", payload: { ...editingCamera, ...form } });
      toast.success("Configurações da câmera salvas!");
    } else {
      // Adiciona a câmera ocupando a posição do slot correspondente
      const newCam = { id: uuid(), ...form };
      dispatch({ type: "ADD_CAMERA", payload: newCam });
      toast.success(`Câmera adicionada com sucesso no Canal ${editingSlot! + 1}!`);
    }
    setOpen(false);
    resetForm();
  };

  const onClearSlot = (id: string) => {
    dispatch({ type: "REMOVE_CAMERA", payload: id });
    toast.error("Canal de câmera desconectado.");
  };

  return (
    <div className="min-h-screen bg-background relative pb-12">
      <div className="pointer-events-none fixed inset-0 z-0 bg-scanline opacity-[0.015]" />
      <MainHeader />

      <main className="container mx-auto px-4 py-6 max-w-6xl relative z-10 space-y-6">
        {/* Cabeçalho principal */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/5 pb-4">
          <div>
            <h1 className="text-2xl font-black text-white flex items-center gap-3">
              <Video className="h-6 w-6 text-cyan-400 animate-pulse" /> Central de Monitoramento CCTV
            </h1>
            <p className="text-xs text-zinc-500 font-mono mt-1">
              Visualização de feeds em tempo real (ESP32-CAM MJPEG e HLS Low-Latency).
            </p>
          </div>
          
          <div className="flex items-center gap-4">
            {/* Otimizador de Latência */}
            <div className="flex items-center gap-2 border border-cyan-500/20 bg-cyan-950/20 px-3 py-1.5 rounded-lg">
              <Zap className={`h-4 w-4 ${latencyOptimizer ? "text-amber-400" : "text-zinc-600"}`} />
              <div className="flex flex-col">
                <span className="text-[9px] font-mono text-zinc-400 font-bold uppercase leading-none">Otimizador de Latência</span>
                <span className="text-[8px] font-mono text-zinc-600 uppercase mt-0.5 leading-none">HLS Max-Buffer: 0.5s</span>
              </div>
              <Switch checked={latencyOptimizer} onCheckedChange={setLatencyOptimizer} className="scale-75" />
            </div>
          </div>
        </div>

        {/* CCTV Monitor Grid Slots */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {Array.from({ length: TOTAL_SLOTS }).map((_, index) => {
            const cam = cameras[index];
            return (
              <Card key={index} className={`glass-cyber relative border-white/5 overflow-hidden transition-all duration-300 ${
                cam?.enabled ? "border-cyan-500/10 shadow-[0_0_15px_rgba(34,211,238,0.02)]" : "border-dashed border-zinc-800"
              }`}>
                {/* Visualizador de Canal */}
                <div className="absolute top-3 left-4 z-20 flex items-center gap-2">
                  <div className="bg-black/80 px-2 py-0.5 rounded text-[10px] font-mono font-black text-cyan-400 tracking-wider">
                    CH0{index + 1}
                  </div>
                  {cam?.enabled && (
                    <div className="flex items-center gap-1 bg-red-950/80 px-2 py-0.5 rounded border border-red-500/30">
                      <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-ping" />
                      <span className="text-[8px] font-mono font-black text-red-400 uppercase tracking-widest">LIVE</span>
                    </div>
                  )}
                </div>

                {/* Controles de Câmera */}
                <div className="absolute top-3 right-4 z-20 flex items-center gap-1.5">
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    onClick={() => openConfigureSlot(index)}
                    className="h-6 w-6 text-zinc-500 hover:text-white hover:bg-white/5 border border-white/5 bg-black/50 backdrop-blur"
                  >
                    <Settings className="h-3 w-3" />
                  </Button>
                  {cam && (
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      onClick={() => onClearSlot(cam.id)}
                      className="h-6 w-6 text-zinc-500 hover:text-red-400 hover:bg-red-500/5 border border-white/5 bg-black/50 backdrop-blur"
                    >
                      <VideoOff className="h-3 w-3" />
                    </Button>
                  )}
                </div>

                <CardContent className="p-0 aspect-video w-full bg-zinc-950/40 relative flex items-center justify-center">
                  {cam && cam.enabled ? (
                    <VideoPlayer cam={cam} optimized={latencyOptimizer} />
                  ) : (
                    /* Placeholder do Canal Vazio */
                    <div className="flex flex-col items-center justify-center space-y-4 p-8 text-center h-full w-full select-none">
                      <div className="relative">
                        <div className="absolute inset-0 bg-cyan-400/5 blur-xl rounded-full scale-150 animate-pulse" />
                        <div className="h-12 w-12 rounded-full border border-dashed border-zinc-800 flex items-center justify-center text-zinc-700 relative z-10">
                          <VideoOff className="h-5 w-5" />
                        </div>
                      </div>
                      <div className="space-y-1 relative z-10 max-w-[280px]">
                        <h3 className="text-xs font-black text-zinc-400 font-mono uppercase tracking-wider">
                          Canal {index + 1} Sem Sinal
                        </h3>
                        <p className="text-[10px] text-zinc-600 font-mono leading-tight">
                          Nenhum transmissor de vídeo configurado ou ativo neste canal.
                        </p>
                      </div>
                      <Button 
                        size="sm" 
                        onClick={() => openConfigureSlot(index)}
                        className="bg-white/5 hover:bg-white/10 text-white border border-white/10 text-[10px] font-mono uppercase tracking-wider h-7"
                      >
                        <Plus className="h-3 w-3 mr-1" /> Configurar Canal
                      </Button>
                    </div>
                  )}
                </CardContent>
                
                {cam && (
                  <CardFooter className="py-2.5 px-4 bg-zinc-950/30 border-t border-white/5 flex justify-between items-center text-[10px] font-mono text-zinc-500">
                    <span className="font-bold text-zinc-400">{cam.name}</span>
                    <span className="text-[9px] uppercase font-semibold text-cyan-500 bg-cyan-950/30 border border-cyan-500/20 px-1.5 py-0.2 rounded-sm leading-none">
                      {cam.type}
                    </span>
                  </CardFooter>
                )}
              </Card>
            );
          })}
        </section>

        {/* Modal de Configuração do Slot */}
        <Dialog open={open} onOpenChange={(o) => { setOpen(o); if(!o) resetForm(); }}>
          <DialogContent className="glass-cyber border-white/10 text-white">
            <DialogHeader>
              <DialogTitle className="text-base font-black flex items-center gap-2">
                <Settings className="h-4.5 w-4.5 text-cyan-400" /> Configurar Canal 0{editingSlot! + 1}
              </DialogTitle>
            </DialogHeader>
            
            <div className="grid gap-4 py-3">
              <div className="grid gap-2">
                <Label htmlFor="name" className="text-[10px] font-mono uppercase tracking-widest text-zinc-400">Nome do Transmissor</Label>
                <Input 
                  id="name" 
                  value={form.name} 
                  onChange={(e) => setForm({...form, name: e.target.value})} 
                  className="h-9 bg-zinc-950 border-white/5 text-zinc-200 text-xs font-mono"
                  placeholder="Ex: ESP32-CAM Linha 1"
                />
              </div>

              <div className="grid gap-2">
                <div className="flex justify-between items-center">
                  <Label htmlFor="url" className="text-[10px] font-mono uppercase tracking-widest text-zinc-400">URL da Transmissão</Label>
                  <Button 
                    variant="link" 
                    onClick={() => {
                      // Preenche uma URL de simulação dependendo do tipo
                      const demoUrls = {
                        hls: "https://playertest.longtailvideo.com/adaptive/wowzaid3/playlist.m3u8",
                        mjpeg: "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=640", // Imagem simulando painel de TI
                        mp4: "https://assets.mixkit.co/videos/preview/mixkit-security-camera-recording-corridor-at-night-42284-large.mp4"
                      };
                      setForm(f => ({ ...f, url: demoUrls[f.type] }));
                    }}
                    className="h-auto p-0 text-[9px] font-mono text-cyan-400 hover:text-cyan-300"
                  >
                    Usar URL de Simulação
                  </Button>
                </div>
                <Input 
                  id="url" 
                  value={form.url} 
                  onChange={(e) => setForm({...form, url: e.target.value})} 
                  className="h-9 bg-zinc-950 border-white/5 text-zinc-200 text-xs font-mono"
                  placeholder="HLS (.m3u8) / ESP32-CAM MJPEG (/mjpeg)"
                />
              </div>

              <div className="grid gap-2">
                <Label className="text-[10px] font-mono uppercase tracking-widest text-zinc-400">Protocolo da Câmera</Label>
                <div className="grid grid-cols-3 gap-2">
                  {(["mjpeg", "hls", "mp4"] as const).map((t) => (
                    <Button
                      key={t}
                      type="button"
                      variant="outline"
                      onClick={() => setForm({ ...form, type: t })}
                      className={`h-8 font-mono text-[10px] uppercase tracking-wider transition-all duration-200 ${
                        form.type === t 
                          ? "bg-cyan-500/10 border-cyan-400 text-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.1)]" 
                          : "bg-white/5 border-white/5 text-zinc-400 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      {t === "mjpeg" ? "MJPEG (ESP32-CAM)" : t.toUpperCase()}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-white/5 pt-3 mt-1">
                <Label className="text-[10px] font-mono uppercase tracking-widest text-zinc-400">Habilitar Transmissão</Label>
                <Switch checked={form.enabled} onCheckedChange={(v) => setForm({...form, enabled: !!v})} />
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button 
                variant="secondary" 
                onClick={() => { setOpen(false); resetForm(); }}
                className="bg-white/5 hover:bg-white/10 text-white border-white/10 text-xs uppercase font-mono"
              >
                Cancelar
              </Button>
              <Button 
                onClick={onSave}
                className="bg-cyan-500 hover:bg-cyan-400 text-black text-xs uppercase font-mono font-black"
              >
                Salvar Configurações
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
}

function VideoPlayer({ cam, optimized }: { cam: Camera; optimized: boolean }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playState, setPlayState] = useState(true);
  const [hlsInstance, setHlsInstance] = useState<Hls | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Timeout para MJPEG
  useEffect(() => {
    if (cam.type === "mjpeg") {
      setIsLoading(true);
      setError(null);
      const timer = setTimeout(() => {
        // Se após 8 segundos ainda estiver carregando (e sem erro disparado), forçamos o erro
        setIsLoading(prev => {
          if (prev) setError("Sinal Perdido / ESP32-CAM Offline (Verifique a rede Wi-Fi)");
          return prev;
        });
      }, 8000);
      return () => clearTimeout(timer);
    }
  }, [cam.url, cam.type]);

  useEffect(() => {
    setError(null);
    if (!cam.enabled) return;

    if (cam.type === "hls") {
      setIsLoading(false);
      const video = videoRef.current;
      if (!video) return;

      if (video.canPlayType("application/vnd.apple.mpegurl")) {
        // Nativo para Safari/iOS
        video.src = cam.url;
      } else if (Hls.isSupported()) {
        // Configurações de baixíssima latência para HLS
        const hlsConfig = optimized 
          ? {
              enableWorker: true,
              lowLatencyMode: true,
              backBufferLength: 0,
              maxBufferLength: 0.5, // Mantém o buffer minúsculo de 0.5s
              maxMaxBufferLength: 1, // Não deixa acumular delay
              liveSyncDuration: 0.5,
              liveMaxLatencyDuration: 1.5,
              liveDurationInfinity: true,
              manifestLoadingMaxRetry: 5,
              levelLoadingMaxRetry: 5,
            }
          : { enableWorker: true };

        const hls = new Hls(hlsConfig);
        hls.loadSource(cam.url);
        hls.attachMedia(video);
        setHlsInstance(hls);

        hls.on(Hls.Events.ERROR, (_, data) => {
          if (data.fatal) {
            console.error("Erro fatal HLS:", data);
            setError("Falha na conexão HLS");
          }
        });

        return () => {
          hls.destroy();
        };
      } else {
        setError("Navegador incompatível com HLS");
      }
    }
  }, [cam.url, cam.enabled, cam.type, optimized]);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (playState) {
      video.pause();
    } else {
      video.play().catch(() => {});
    }
    setPlayState(!playState);
  };

  const handleReload = () => {
    setError(null);
    setIsLoading(true);
    if (hlsInstance) {
      hlsInstance.loadSource(cam.url);
      hlsInstance.startLoad();
    }
  };

  // NATIVO PARA ESP32-CAM: Renderização do MJPEG via elemento <img>
  // A tag <video> não suporta MJPEG diretamente em navegadores padrão, o elemento <img> é a forma ideal e de menor latência!
  if (cam.type === "mjpeg") {
    return (
      <div className="w-full h-full relative group">
        <img 
          src={cam.url} 
          alt={cam.name}
          onLoad={() => setIsLoading(false)}
          onError={() => {
            setIsLoading(false);
            setError("Sinal MJPEG Perdido / Câmera Offline");
          }}
          className={`w-full h-full object-cover aspect-video rounded-sm transition-opacity duration-300 ${isLoading ? 'opacity-0' : 'opacity-100'}`}
        />
        
        {isLoading && !error && (
          <div className="absolute inset-0 bg-black flex flex-col items-center justify-center p-4 z-10">
            <RefreshCw className="h-6 w-6 text-cyan-500 mb-2 animate-spin" />
            <span className="text-[10px] font-mono text-cyan-400 font-bold uppercase animate-pulse">Conectando ao ESP32-CAM...</span>
            <span className="text-[8px] font-mono text-zinc-500 mt-1">{cam.url}</span>
          </div>
        )}

        {error ? (
          <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center p-4 text-center z-10">
            <AlertCircle className="h-6 w-6 text-red-500 mb-1 animate-pulse" />
            <span className="text-[10px] font-mono text-red-400 font-bold uppercase">{error}</span>
            <Button size="sm" onClick={() => { setError(null); setIsLoading(true); }} className="h-6 mt-3 bg-white/5 hover:bg-white/10 text-white border border-white/10 text-[8px] font-mono uppercase">
              Tentar reconectar
            </Button>
          </div>
        ) : (
          <div className="absolute inset-0 bg-cyan-500/[0.02] pointer-events-none" />
        )}
      </div>
    );
  }

  return (
    <div className="w-full h-full relative group">
      {error && (
        <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center p-4 text-center z-10">
          <AlertCircle className="h-6 w-6 text-red-500 mb-1" />
          <span className="text-[10px] font-mono text-red-400 font-bold uppercase">{error}</span>
          <Button 
            size="sm" 
            onClick={handleReload}
            className="h-6 mt-3 bg-white/5 hover:bg-white/10 text-white border border-white/10 text-[8px] font-mono uppercase tracking-wider"
          >
            <RefreshCw className="h-3 w-3 mr-1" /> Reiniciar Feed
          </Button>
        </div>
      )}
      
      <video 
        ref={videoRef} 
        className="w-full h-full object-cover aspect-video rounded-sm bg-zinc-950" 
        autoPlay 
        muted 
        playsInline 
      />

      {/* Controles Overlay no Hover */}
      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center gap-4">
        <Button 
          size="icon" 
          onClick={togglePlay}
          className="h-10 w-10 bg-cyan-500 text-black hover:bg-cyan-400 rounded-full"
        >
          {playState ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 fill-current" />}
        </Button>
      </div>
    </div>
  );
}

