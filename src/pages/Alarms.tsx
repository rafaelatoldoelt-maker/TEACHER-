import { useEffect, useState } from "react";
import { MainHeader } from "@/components/layout/MainHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useFactory, AlarmLevel } from "@/store/factoryStore";
import { supabase } from "@/lib/supabase";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ShieldAlert, Info, CheckCircle2, Trash2, Filter, RefreshCw } from "lucide-react";
import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";

export default function AlarmsPage() {
  const { alarms, dispatch } = useFactory();
  const [filterLevel, setFilterLevel] = useState<AlarmLevel | "all">("all");

  const { data: historyData, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['alarms-history', filterLevel],
    queryFn: async () => {
      let query = supabase
        .from('alarm_log')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);

      if (filterLevel !== "all") {
        query = query.eq('level', filterLevel);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data;
    }
  });

  const getLevelIcon = (level: string) => {
    switch (level) {
      case "critical": return <ShieldAlert className="h-5 w-5 text-red-500" />;
      case "warning": return <AlertTriangle className="h-5 w-5 text-yellow-500" />;
      default: return <Info className="h-5 w-5 text-blue-500" />;
    }
  };

  const getLevelColor = (level: string) => {
    switch (level) {
      case "critical": return "bg-red-500/10 text-red-500 border-red-500/20 shadow-[0_0_10px_rgba(239,68,68,0.2)]";
      case "warning": return "bg-yellow-500/10 text-yellow-500 border-yellow-500/20";
      default: return "bg-blue-500/10 text-blue-500 border-blue-500/20";
    }
  };

  return (
    <div className="min-h-screen bg-background pb-12 relative overflow-hidden">
      <div className="absolute top-0 left-0 w-full h-full bg-scanline opacity-[0.03] pointer-events-none" />
      <MainHeader />
      
      <main className="container mx-auto px-4 py-8 relative z-10">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
          <div className="space-y-2">
            <h1 className="text-4xl font-black tracking-tighter flex items-center gap-3 glow-text-magenta italic">
              <ShieldAlert className="h-10 w-10 text-destructive drop-shadow-[0_0_8px_hsl(var(--neon-magenta))]" /> 
              CENTRAL DE <span className="text-white not-italic underline decoration-destructive decoration-4 underline-offset-8">ALARMES</span>
            </h1>
            <p className="text-muted-foreground font-mono text-[10px] uppercase tracking-[0.3em]">Gestão de incidentes e segurança :: Terminal de Monitoramento</p>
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
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Active Alarms */}
          <div className="lg:col-span-1 space-y-4">
            <h2 className="text-[10px] font-black uppercase tracking-[0.2em] text-primary flex items-center gap-2 mb-4">
              <Activity className="h-3 w-3" /> Incidentes em Aberto
            </h2>
            {alarms.active.length === 0 ? (
              <Card className="glass-cyber border-dashed border-white/5 opacity-40">
                <CardContent className="py-12 flex flex-col items-center justify-center text-center">
                  <CheckCircle2 className="h-8 w-8 text-green-500 mb-3 opacity-20" />
                  <p className="text-[9px] font-mono uppercase tracking-widest">Sistema Nominal :: Sem alarmes ativos</p>
                </CardContent>
              </Card>
            ) : (
              alarms.active.map((a) => (
                <Card key={a.id} className={`glass-cyber border-l-4 transition-all duration-300 ${a.level === 'critical' ? 'border-l-red-500 shadow-[0_0_20px_rgba(239,68,68,0.1)]' : 'border-l-yellow-500'}`}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex gap-3">
                        <div className="mt-1">{getLevelIcon(a.level)}</div>
                        <div className="space-y-1">
                          <p className="text-xs font-black uppercase leading-tight">{a.message}</p>
                          <p className="text-[9px] font-mono text-muted-foreground uppercase">
                            {a.deviceName} • {format(new Date(a.timestamp), "HH:mm:ss")}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-col gap-2">
                        {!a.acknowledged && (
                          <Button size="sm" className="h-7 text-[8px] font-black px-2 uppercase" onClick={() => dispatch({ type: "ACK_ALARM", payload: a.id })}>
                            ACK
                          </Button>
                        )}
                        <Button variant="ghost" size="sm" className="h-7 w-7 p-0 hover:bg-red-500/20 hover:text-red-500" onClick={() => dispatch({ type: "CLEAR_ALARM", payload: a.id })}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>

          {/* Historical Alarms */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground flex items-center gap-2">
                <History className="h-3 w-3" /> Log de Eventos (Supabase)
              </h2>
              <div className="flex gap-2">
                {(["all", "critical", "warning", "info"] as const).map(lvl => (
                  <Button 
                    key={lvl}
                    variant={filterLevel === lvl ? "secondary" : "outline"}
                    size="sm"
                    className="h-6 text-[8px] font-black px-2 uppercase border-white/5"
                    onClick={() => setFilterLevel(lvl)}
                  >
                    {lvl}
                  </Button>
                ))}
              </div>
            </div>

            <Card className="glass-cyber border-white/5 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-white/[0.02] border-b border-white/5">
                      <th className="p-4 text-[9px] font-black uppercase tracking-widest text-muted-foreground">Status</th>
                      <th className="p-4 text-[9px] font-black uppercase tracking-widest text-muted-foreground">Timestamp</th>
                      <th className="p-4 text-[9px] font-black uppercase tracking-widest text-muted-foreground">Dispositivo</th>
                      <th className="p-4 text-[9px] font-black uppercase tracking-widest text-muted-foreground">Mensagem</th>
                      <th className="p-4 text-[9px] font-black uppercase tracking-widest text-muted-foreground">Nível</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {isLoading ? (
                      <tr>
                        <td colSpan={5} className="p-12 text-center">
                          <RefreshCw className="h-6 w-6 text-primary animate-spin mx-auto opacity-20" />
                        </td>
                      </tr>
                    ) : historyData?.map((a: any) => (
                      <tr key={a.id} className="hover:bg-white/[0.01] transition-colors">
                        <td className="p-4">
                          <div className={`w-2 h-2 rounded-full ${a.level === 'critical' ? 'bg-red-500 animate-pulse' : 'bg-yellow-500'}`} />
                        </td>
                        <td className="p-4 text-[10px] font-mono text-muted-foreground">
                          {format(new Date(a.created_at), "dd/MM HH:mm:ss")}
                        </td>
                        <td className="p-4 text-[10px] font-black uppercase">{a.device_name}</td>
                        <td className="p-4 text-[10px] font-mono">{a.message}</td>
                        <td className="p-4">
                          <Badge className={`text-[8px] font-black px-1.5 py-0.5 rounded uppercase ${getLevelColor(a.level)}`}>
                            {a.level}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                    {!isLoading && (!historyData || historyData.length === 0) && (
                      <tr>
                        <td colSpan={5} className="p-12 text-center text-[9px] font-mono text-muted-foreground uppercase tracking-widest">
                          Nenhum registro encontrado no log histórico.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}

// Add missing icons from lucide
function Activity(props: any) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
    </svg>
  )
}

function History(props: any) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
      <path d="M12 7v5l4 2" />
    </svg>
  )
}
