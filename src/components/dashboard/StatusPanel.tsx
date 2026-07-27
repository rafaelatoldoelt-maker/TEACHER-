import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Activity, Wifi, Thermometer, Zap } from "lucide-react";

export function StatusPanel({
  connected = true,
  temperature = 24.5,
  voltage = 5.1,
  lastUpdate,
}: {
  connected?: boolean;
  temperature?: number;
  voltage?: number;
  lastUpdate?: string;
}) {
  return (
    <Card className="glass-cyber border-primary/30 neon-border-cyan overflow-hidden relative group h-full flex flex-col">
      <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent pointer-events-none" />
      <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-primary/50 to-transparent" />
      
      <CardHeader className="pb-4 relative">
        <CardTitle className="text-xs font-black uppercase tracking-[0.2em] text-primary flex items-center gap-2">
          <Activity className="h-4 w-4 shadow-primary" /> Core System Status
        </CardTitle>
      </CardHeader>
      
      <CardContent className="relative flex-1 flex flex-col justify-center">
        <ul className="space-y-8 font-mono">
          <li className="flex items-center justify-between border-b border-white/5 pb-4 group/item">
            <div className="flex items-center gap-3 text-xs font-black uppercase text-muted-foreground group-hover/item:text-primary transition-colors">
              <Wifi className="h-4 w-4 text-primary" />
              Uplink_Node
            </div>
            {connected ? (
              <Badge className="bg-primary text-black font-black uppercase text-xs px-3 shadow-[0_0_15px_hsl(var(--neon-cyan))] border-0">
                Active
              </Badge>
            ) : (
              <Badge variant="destructive" className="bg-red-500 text-white font-black uppercase text-xs px-3 animate-pulse border-0">
                Offline
              </Badge>
            )}
          </li>
          
          <li className="flex items-center justify-between border-b border-white/5 pb-4 group/item">
            <div className="flex items-center gap-3 text-xs font-black uppercase text-muted-foreground group-hover/item:text-primary transition-colors">
              <Thermometer className="h-4 w-4 text-primary" />
              Thermal_Core
            </div>
            <span className="text-3xl font-black glow-text-cyan tracking-tighter">{temperature.toFixed(1)}°C</span>
          </li>
          
          <li className="flex items-center justify-between border-b border-white/5 pb-4 group/item">
            <div className="flex items-center gap-3 text-xs font-black uppercase text-muted-foreground group-hover/item:text-primary transition-colors">
              <Zap className="h-4 w-4 text-primary" />
              Power_Phase
            </div>
            <span className="text-3xl font-black glow-text-cyan tracking-tighter">{voltage.toFixed(1)}V</span>
          </li>
        </ul>
      </CardContent>
      
      <CardFooter className="relative border-t border-white/5 bg-white/5 pt-3">
        <p className="text-[9px] font-mono text-muted-foreground uppercase flex items-center gap-2 tracking-tighter">
          <span className="h-1 w-1 rounded-full bg-primary animate-ping" />
          SYNC_ID: {lastUpdate ?? new Date().toLocaleTimeString()}
        </p>
      </CardFooter>
    </Card>
  );
}
