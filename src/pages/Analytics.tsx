import { useEffect, useState, useMemo } from "react";
import { MainHeader } from "@/components/layout/MainHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useFactory } from "@/store/factoryStore";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, AreaChart, Area } from "recharts";
import { Activity, Zap, TrendingUp, CalendarDays, Filter, Thermometer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// Helper to generate 24h fake data for demonstration
const generateHistoricalData = () => {
  const data = [];
  let temp = 180;
  let current = 12;
  let oee = 85;
  const now = new Date();
  for (let i = 24; i >= 0; i--) {
    const time = new Date(now.getTime() - i * 3600000);
    temp += (Math.random() - 0.5) * 15;
    current += (Math.random() - 0.5) * 2;
    oee += (Math.random() - 0.5) * 5;
    data.push({
      time: time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      fornoTemp: Math.max(0, Math.min(250, temp)),
      esteiraCurrent: Math.max(0, current),
      oee: Math.max(0, Math.min(100, oee)),
      energiaKwh: 50 + (current * 2) + (Math.random() * 10),
    });
  }
  return data;
};

export default function AnalyticsPage() {
  const { devices } = useFactory();
  const [data] = useState(generateHistoricalData());
  const [timeRange, setTimeRange] = useState("24h");

  useEffect(() => { document.title = "Analytics & Historiador — SCADA"; }, []);

  const totalEnergy = useMemo(() => Math.round(data.reduce((acc, val) => acc + val.energiaKwh, 0)), [data]);
  const estimatedCost = useMemo(() => (totalEnergy * 0.85).toFixed(2), [totalEnergy]); // R$ 0.85 per kWh

  return (
    <div className="min-h-screen bg-background">
      <MainHeader />
      <main className="container mx-auto px-4 py-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-white flex items-center gap-3">
              <TrendingUp className="h-6 w-6 text-violet-400" /> Analytics & Historiador
            </h1>
            <p className="text-xs text-zinc-500 font-mono mt-1">Análise temporal de telemetria e eficiência energética</p>
          </div>
          <div className="flex gap-2">
            <Select value={timeRange} onValueChange={setTimeRange}>
              <SelectTrigger className="w-36 bg-black/40 border-white/10 text-xs font-mono"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="1h">Última Hora</SelectItem>
                <SelectItem value="24h">Últimas 24h</SelectItem>
                <SelectItem value="7d">Últimos 7 Dias</SelectItem>
                <SelectItem value="30d">Últimos 30 Dias</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" className="border-white/10 hover:bg-white/5 px-3">
              <Filter className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Energy Dash */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="glass-cyber border-emerald-500/20 bg-emerald-500/5">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-mono text-emerald-400/70 uppercase tracking-widest mb-1">Consumo Total ({timeRange})</p>
                <p className="text-3xl font-black font-mono text-emerald-400">{totalEnergy} <span className="text-sm">kWh</span></p>
              </div>
              <Zap className="h-10 w-10 text-emerald-400/20" />
            </CardContent>
          </Card>
          <Card className="glass-cyber border-amber-500/20 bg-amber-500/5">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-mono text-amber-400/70 uppercase tracking-widest mb-1">Custo Estimado (R$ 0,85/kWh)</p>
                <p className="text-3xl font-black font-mono text-amber-400"><span className="text-sm">R$</span> {estimatedCost}</p>
              </div>
              <Activity className="h-10 w-10 text-amber-400/20" />
            </CardContent>
          </Card>
          <Card className="glass-cyber border-white/10">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest mb-1">Média OEE</p>
                <p className="text-3xl font-black font-mono text-white">{(data.reduce((a, b) => a + b.oee, 0) / data.length).toFixed(1)} <span className="text-sm">%</span></p>
              </div>
              <TrendingUp className="h-10 w-10 text-white/10" />
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* Chart 1 */}
          <Card className="glass-cyber border-white/10">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-black text-white flex items-center gap-2">
                <Thermometer className="h-4 w-4 text-red-400" /> Temperatura Forno (M-08) vs Tempo
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-[300px] w-full mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
                    <XAxis dataKey="time" stroke="#ffffff40" fontSize={10} tickMargin={10} />
                    <YAxis stroke="#ffffff40" fontSize={10} domain={['auto', 'auto']} unit="°C" />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#000000cc', border: '1px solid #ffffff20', borderRadius: '8px' }}
                      itemStyle={{ color: '#f87171', fontSize: '12px', fontWeight: 'bold' }}
                      labelStyle={{ color: '#a1a1aa', fontSize: '10px', marginBottom: '4px' }}
                    />
                    <Line type="monotone" dataKey="fornoTemp" name="Temperatura" stroke="#f87171" strokeWidth={3} dot={false} activeDot={{ r: 6, fill: '#f87171' }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          {/* Chart 2 */}
          <Card className="glass-cyber border-white/10">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-black text-white flex items-center gap-2">
                <Zap className="h-4 w-4 text-cyan-400" /> Consumo Elétrico (kWh) Acumulado
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-[300px] w-full mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data}>
                    <defs>
                      <linearGradient id="colorEnergia" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#22d3ee" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
                    <XAxis dataKey="time" stroke="#ffffff40" fontSize={10} tickMargin={10} />
                    <YAxis stroke="#ffffff40" fontSize={10} unit="kW" />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#000000cc', border: '1px solid #ffffff20', borderRadius: '8px' }}
                      itemStyle={{ color: '#22d3ee', fontSize: '12px', fontWeight: 'bold' }}
                    />
                    <Area type="monotone" dataKey="energiaKwh" name="Consumo" stroke="#22d3ee" strokeWidth={2} fillOpacity={1} fill="url(#colorEnergia)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
