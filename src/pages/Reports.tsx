import { useEffect, useState } from "react";
import { MainHeader } from "@/components/layout/MainHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useFactory } from "@/store/factoryStore";
import { supabase } from "@/lib/supabase";
import { useQuery } from "@tanstack/react-query";
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area 
} from "recharts";
import { FileDown, TrendingUp, BarChart3, Calendar, Filter, RefreshCw } from "lucide-react";
import { format, subHours } from "date-fns";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function ReportsPage() {
  const { devices } = useFactory();
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(devices[0]?.id || "");
  const [selectedSensorId, setSelectedSensorId] = useState<string>("");
  const [timeRange, setTimeRange] = useState("1h");

  const sensors = devices.find(d => d.id === selectedDeviceId)?.sensors || [];

  useEffect(() => {
    if (sensors.length > 0 && !selectedSensorId) {
      setSelectedSensorId(sensors[0].id);
    }
  }, [sensors, selectedSensorId]);

  const { data: telemetryData, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['telemetry', selectedDeviceId, selectedSensorId, timeRange],
    queryFn: async () => {
      if (!selectedSensorId) return [];
      
      let query = supabase
        .from('telemetry_log')
        .select('value, recorded_at')
        .eq('sensor_id', selectedSensorId)
        .order('recorded_at', { ascending: true });

      const now = new Date();
      if (timeRange === "1h") query = query.gte('recorded_at', subHours(now, 1).toISOString());
      if (timeRange === "6h") query = query.gte('recorded_at', subHours(now, 6).toISOString());
      if (timeRange === "24h") query = query.gte('recorded_at', subHours(now, 24).toISOString());

      const { data, error } = await query;
      if (error) throw error;
      
      return data.map(d => ({
        time: format(new Date(d.recorded_at), "HH:mm:ss"),
        value: d.value
      }));
    },
    enabled: !!selectedSensorId
  });

  const downloadCsv = () => {
    if (!telemetryData || telemetryData.length === 0) return;
    const sensorName = sensors.find(s => s.id === selectedSensorId)?.name || "sensor";
    const rows = [
      ["timestamp", "valor"],
      ...telemetryData.map(d => [d.time, d.value])
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `relatorio_${sensorName}_${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
  };

  return (
    <div className="min-h-screen bg-background pb-12 relative overflow-hidden">
      <div className="absolute top-0 left-0 w-full h-full bg-scanline opacity-[0.03] pointer-events-none" />
      <MainHeader />
      
      <main className="container mx-auto px-4 py-8 relative z-10">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
          <div className="space-y-2">
            <h1 className="text-4xl font-black tracking-tighter flex items-center gap-3 glow-text-cyan italic">
              <BarChart3 className="h-10 w-10 text-primary drop-shadow-[0_0_8px_hsl(var(--neon-cyan))]" /> 
              ANÁLISE DE <span className="text-white not-italic underline decoration-primary decoration-4 underline-offset-8">DADOS</span>
            </h1>
            <p className="text-muted-foreground font-mono text-[10px] uppercase tracking-[0.3em]">Módulo de Business Intelligence & Telemetria :: Enterprise v3.0</p>
          </div>
          <div className="flex gap-3">
            <Button 
              variant="outline" 
              onClick={() => refetch()} 
              disabled={isLoading || isRefetching}
              className="h-12 border-white/10 hover:bg-white/5"
            >
              <RefreshCw className={`h-4 w-4 ${isRefetching ? 'animate-spin' : ''}`} />
            </Button>
            <Button onClick={downloadCsv} className="h-12 px-6 font-black uppercase tracking-widest shadow-[0_0_15px_hsl(var(--neon-cyan))] hover:scale-105 transition-transform">
              <FileDown className="mr-2 h-5 w-5" /> Exportar .CSV
            </Button>
          </div>
        </header>

        {/* Filters */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <Card className="glass-cyber border-white/5 p-4 flex flex-col gap-2">
            <label className="text-[10px] font-black uppercase tracking-widest text-primary/70">Dispositivo</label>
            <Select value={selectedDeviceId} onValueChange={setSelectedDeviceId}>
              <SelectTrigger className="bg-black/40 border-white/10">
                <SelectValue placeholder="Selecione o dispositivo" />
              </SelectTrigger>
              <SelectContent>
                {devices.map(d => (
                  <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Card>

          <Card className="glass-cyber border-white/5 p-4 flex flex-col gap-2">
            <label className="text-[10px] font-black uppercase tracking-widest text-primary/70">Sensor</label>
            <Select value={selectedSensorId} onValueChange={setSelectedSensorId}>
              <SelectTrigger className="bg-black/40 border-white/10">
                <SelectValue placeholder="Selecione o sensor" />
              </SelectTrigger>
              <SelectContent>
                {sensors.map(s => (
                  <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Card>

          <Card className="glass-cyber border-white/5 p-4 flex flex-col gap-2">
            <label className="text-[10px] font-black uppercase tracking-widest text-primary/70">Período</label>
            <div className="flex gap-2">
              {["1h", "6h", "24h"].map(range => (
                <Button 
                  key={range}
                  variant={timeRange === range ? "default" : "outline"}
                  size="sm"
                  onClick={() => setTimeRange(range)}
                  className="flex-1 text-[10px] font-bold border-white/10"
                >
                  {range.toUpperCase()}
                </Button>
              ))}
            </div>
          </Card>
        </div>

        {/* Main Chart */}
        <Card className="glass-cyber border-white/5 overflow-hidden mb-8">
          <CardHeader className="border-b border-white/5 bg-white/[0.02] py-4">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-black uppercase tracking-widest flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" />
                Tendência Histórica: {sensors.find(s => s.id === selectedSensorId)?.name || "---"}
              </CardTitle>
              <div className="text-[10px] font-mono text-muted-foreground bg-black/40 px-2 py-1 rounded">
                DATA_SOURCE: SUPABASE_REALTIME
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-6">
            <div className="h-[400px] w-full">
              {isLoading ? (
                <div className="h-full flex flex-col items-center justify-center gap-4">
                  <RefreshCw className="h-10 w-10 text-primary animate-spin opacity-20" />
                  <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground animate-pulse">Consultando Banco de Dados Industrial...</p>
                </div>
              ) : telemetryData && telemetryData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={telemetryData}>
                    <defs>
                      <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis 
                      dataKey="time" 
                      stroke="rgba(255,255,255,0.3)" 
                      fontSize={10} 
                      tickLine={false} 
                      axisLine={false} 
                      minTickGap={30}
                    />
                    <YAxis 
                      stroke="rgba(255,255,255,0.3)" 
                      fontSize={10} 
                      tickLine={false} 
                      axisLine={false}
                      unit={sensors.find(s => s.id === selectedSensorId)?.unit}
                    />
                    <Tooltip 
                      contentStyle={{ backgroundColor: 'rgba(0,0,0,0.8)', borderColor: 'rgba(255,255,255,0.1)', fontSize: '10px', borderRadius: '8px' }}
                      itemStyle={{ color: 'hsl(var(--primary))' }}
                    />
                    <Area 
                      type="monotone" 
                      dataKey="value" 
                      stroke="hsl(var(--primary))" 
                      strokeWidth={3}
                      fillOpacity={1} 
                      fill="url(#colorValue)" 
                      animationDuration={1500}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center">
                  <Filter className="h-16 w-16 text-muted-foreground mb-6 opacity-10" />
                  <p className="text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground">Nenhum dado encontrado para o período selecionado.</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Analytics Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <AnalyticsStat 
            label="Média" 
            value={telemetryData?.length ? (telemetryData.reduce((acc, d) => acc + d.value, 0) / telemetryData.length).toFixed(2) : "---"} 
            unit={sensors.find(s => s.id === selectedSensorId)?.unit}
          />
          <AnalyticsStat 
            label="Máximo" 
            value={telemetryData?.length ? Math.max(...telemetryData.map(d => d.value)).toFixed(2) : "---"} 
            unit={sensors.find(s => s.id === selectedSensorId)?.unit}
          />
          <AnalyticsStat 
            label="Mínimo" 
            value={telemetryData?.length ? Math.min(...telemetryData.map(d => d.value)).toFixed(2) : "---"} 
            unit={sensors.find(s => s.id === selectedSensorId)?.unit}
          />
          <AnalyticsStat 
            label="Amostras" 
            value={telemetryData?.length.toString() || "0"} 
            unit="LOGS"
          />
        </div>
      </main>
    </div>
  );
}

function AnalyticsStat({ label, value, unit }: { label: string, value: string, unit?: string }) {
  return (
    <Card className="glass-cyber border-white/5 p-4 text-center">
      <p className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground mb-1">{label}</p>
      <p className="text-2xl font-black tracking-tighter text-white">
        {value} <span className="text-[10px] text-primary/60">{unit}</span>
      </p>
    </Card>
  );
}
