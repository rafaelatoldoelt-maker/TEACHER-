import { useEffect, useState } from "react";
import { NavLink, Link } from "react-router-dom";
import {
  Activity, AlertTriangle, Cpu, Eye, Gauge, History,
  Menu, Package, PlugZap, Satellite, Settings, Share2,
  ShieldAlert, TrendingUp, Wifi, WifiOff, Link2
} from "lucide-react";
import { useFactory } from "@/store/factoryStore";
import { arduinoService } from "@/services/arduino";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/store/AuthContext";
import { LogOut, User } from "lucide-react";

export function MainHeader() {
  const { connection, alarms, control, dispatch } = useFactory();
  const { user, role, signOut } = useAuth();
  const [wsUrl, setWsUrl] = useState("ws://localhost:8765");
  const [esp1Paused, setEsp1Paused] = useState(false);
  const [esp2Paused, setEsp2Paused] = useState(false);

  useEffect(() => {
    const off = arduinoService.onStatus((status, info) => {
      dispatch({ type: "SET_CONNECTION", payload: { status, transport: arduinoService.transport, info } });
      // Update paused state when status changes
      setEsp1Paused(arduinoService.isReconnectPaused("ESP1"));
      setEsp2Paused(arduinoService.isReconnectPaused("ESP2"));
    });
    return () => off();
  }, [dispatch]);

  const navItems = [
    { to: "/", label: "Monitor", icon: Gauge, end: true },
    { to: "/control", label: "Controle", icon: Satellite },
    { to: "/components", label: "Componentes", icon: Settings },
    { to: "/alarms", label: "Alarmes", icon: AlertTriangle },
    { to: "/reports", label: "Relatórios", icon: TrendingUp },
    { to: "/producao", label: "Produção", icon: Package },
    { to: "/recipes", label: "Receitas", icon: Activity },
    { to: "/analytics", label: "Analytics", icon: TrendingUp },
    { to: "/cameras", label: "Câmeras", icon: Eye },
    { to: "/digital-twin", label: "Digital Twin", icon: Share2 },
    { to: "/work-orders", label: "OS", icon: History },
    { to: "/maintenance", label: "Manutenção", icon: Activity },
    { to: "/integrations", label: "Integrações", icon: Link2 },
    { to: "/hardware-test", label: "Hardware", icon: Cpu },
  ];

  const criticalCount = alarms.active.filter(a => a.level === "critical" && !a.acknowledged).length;
  const isConnected = connection.status === "connected";

  return (
    <header className="sticky top-0 z-40 w-full border-b border-white/5 bg-black/80 backdrop-blur-md">
      <div className="container flex h-14 items-center justify-between gap-4">
        {/* Logo */}
        <Link to="/" className="flex items-center gap-2.5 group flex-none">
          <div className="h-8 w-8 rounded-lg bg-cyan-500/20 border border-cyan-500/30 flex items-center justify-center transition-all group-hover:bg-cyan-500/30">
            <Cpu className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="hidden sm:block">
            <p className="text-sm font-black tracking-tight text-white leading-none">SCADA</p>
            <p className="text-[9px] font-mono text-zinc-500 uppercase tracking-[0.2em]">Industrial OS v3.0</p>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden xl:flex items-center gap-0.5">
          {navItems.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `px-3 py-1.5 rounded-md transition-all flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider font-mono relative ${
                  isActive ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20" : "text-zinc-500 hover:text-zinc-300 hover:bg-white/5"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon className="h-3 w-3" />
                  {item.label}
                  {item.to === "/alarms" && criticalCount > 0 && (
                    <span className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-red-500 text-[8px] font-black text-white flex items-center justify-center animate-pulse">
                      {criticalCount}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2 flex-none">
          {/* E-Stop indicator */}
          {control.eStopActive && (
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-[10px] font-black uppercase animate-pulse">
              <ShieldAlert className="h-3 w-3" /> E-STOP
            </div>
          )}

          {/* Connection Button */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 px-3 gap-2 border-white/10 bg-white/5 hover:bg-white/10 font-mono text-[10px] uppercase tracking-wider">
                {isConnected
                  ? <Wifi className="h-3 w-3 text-emerald-400" />
                  : <WifiOff className="h-3 w-3 text-zinc-500" />
                }
                <span className={`hidden sm:inline ${isConnected ? "text-emerald-400" : "text-zinc-500"}`}>
                  {isConnected ? "Online" : "Offline"}
                </span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80 border-white/10 bg-zinc-900/95 backdrop-blur p-2">
              <DropdownMenuLabel className="text-[10px] uppercase font-mono text-zinc-400 mb-1">Interface Hardware</DropdownMenuLabel>
              <DropdownMenuSeparator className="bg-white/5" />

              {/* Bridge USB (recomendado) */}
              <DropdownMenuItem
                onClick={() => arduinoService.connectWS("BRIDGE", "ws://localhost:8765")}
                className="rounded-md cursor-pointer text-xs py-2 gap-2 focus:bg-emerald-500/10"
              >
                <PlugZap className="h-4 w-4 text-emerald-400" />
                <div className="flex flex-col">
                  <span className="font-bold text-emerald-300">Bridge USB (Recomendado)</span>
                  <span className="text-[9px] text-zinc-500 font-mono">ws://localhost:8765 — ESP32 via COM5</span>
                </div>
              </DropdownMenuItem>

              {/* ESP1 direto WiFi */}
              <div className="rounded-md text-xs py-1.5 px-2 gap-2 flex items-center justify-between hover:bg-violet-500/10 cursor-pointer"
                onClick={() => arduinoService.connectWS("ESP1", "ws://192.168.2.104:81")}>
                <div className="flex items-center gap-2">
                  <Satellite className="h-4 w-4 text-violet-400 shrink-0" />
                  <div className="flex flex-col">
                    <span className="font-bold text-violet-300">ESP1 — Master 1</span>
                    <span className="text-[9px] text-zinc-500 font-mono">ws://192.168.2.104:81</span>
                  </div>
                </div>
                {esp1Paused && (
                  <button
                    onClick={(e) => { e.stopPropagation(); arduinoService.retryWS("ESP1"); setEsp1Paused(false); }}
                    className="ml-2 shrink-0 px-2 py-0.5 rounded bg-violet-500/20 border border-violet-500/40 text-violet-300 text-[9px] font-black uppercase tracking-wider hover:bg-violet-500/40 transition-colors"
                  >
                    Reconectar
                  </button>
                )}
              </div>

              {/* ESP2 direto WiFi */}
              <div className="rounded-md text-xs py-1.5 px-2 gap-2 flex items-center justify-between hover:bg-cyan-500/10 cursor-pointer"
                onClick={() => arduinoService.connectWS("ESP2", "ws://192.168.2.100:81")}>
                <div className="flex items-center gap-2">
                  <Satellite className="h-4 w-4 text-cyan-400 shrink-0" />
                  <div className="flex flex-col">
                    <span className="font-bold text-cyan-300">ESP2 — Master 2</span>
                    <span className="text-[9px] text-zinc-500 font-mono">ws://192.168.2.100:81</span>
                  </div>
                </div>
                {esp2Paused && (
                  <button
                    onClick={(e) => { e.stopPropagation(); arduinoService.retryWS("ESP2"); setEsp2Paused(false); }}
                    className="ml-2 shrink-0 px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 text-[9px] font-black uppercase tracking-wider hover:bg-cyan-500/40 transition-colors"
                  >
                    Reconectar
                  </button>
                )}
              </div>

              {/* URL customizada */}
              <div className="px-2 py-2">
                <p className="text-[9px] font-mono text-zinc-600 mb-1 uppercase">URL customizada</p>
                <div className="flex gap-2">
                  <Input
                    value={wsUrl}
                    onChange={e => setWsUrl(e.target.value)}
                    className="h-8 text-xs bg-black/40 border-white/10"
                    placeholder="ws://ip:porta"
                  />
                  <Button size="sm" className="h-8 flex-none text-xs" onClick={() => arduinoService.connectWS("CUSTOM", wsUrl)}>
                    <Wifi className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <DropdownMenuSeparator className="bg-white/5" />
              <DropdownMenuItem onClick={() => arduinoService.connectSerial()} className="rounded-md cursor-pointer text-xs py-2 gap-2">
                <PlugZap className="h-4 w-4" /> Web Serial (USB direto @ 115200)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => arduinoService.startMock()} className="rounded-md cursor-pointer text-xs py-2 gap-2">
                <Activity className="h-4 w-4 text-cyan-400" /> Iniciar Simulador
              </DropdownMenuItem>
              <DropdownMenuSeparator className="bg-white/5" />
              <DropdownMenuItem onClick={() => arduinoService.disconnect()} className="text-red-400 cursor-pointer text-xs py-2 gap-2 focus:bg-red-500/10 focus:text-red-400">
                <WifiOff className="h-4 w-4" /> Desconectar
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* User Profile */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full border border-white/10 bg-white/5 hover:bg-white/10">
                <User className="h-4 w-4 text-zinc-400" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 border-white/10 bg-zinc-900/95 backdrop-blur p-2">
              <div className="px-2 py-2 mb-2">
                <p className="text-sm font-medium text-white truncate">{user?.email}</p>
                <p className={`text-[10px] font-black font-mono uppercase tracking-widest mt-1 ${
                  role === 'admin' ? 'text-red-400' : role === 'supervisor' ? 'text-amber-400' : 'text-cyan-400'
                }`}>
                  ● {role === 'admin' ? 'Administrador' : role === 'supervisor' ? 'Supervisor' : 'Operador'}
                </p>
              </div>
              <DropdownMenuSeparator className="bg-white/5" />
              <DropdownMenuItem onClick={signOut} className="text-red-400 cursor-pointer text-xs py-2 gap-2 focus:bg-red-500/10 focus:text-red-400">
                <LogOut className="h-4 w-4" /> Finalizar Sessão
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Mobile Menu */}
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="xl:hidden h-8 w-8 border border-white/5">
                <Menu className="h-4 w-4" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="bg-zinc-900/95 border-r border-white/5 w-64 p-0">
              <SheetHeader className="p-5 border-b border-white/5">
                <SheetTitle className="text-left font-black tracking-tighter text-cyan-400 font-mono text-sm">SCADA Industrial</SheetTitle>
              </SheetHeader>
              <div className="flex flex-col p-3 gap-1 mt-2">
                {navItems.map(item => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-2.5 rounded-lg font-mono text-xs font-bold uppercase tracking-wider transition-all relative ${
                        isActive ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20" : "text-zinc-500 hover:bg-white/5 hover:text-zinc-300"
                      }`
                    }
                  >
                    <item.icon className="h-4 w-4" />
                    {item.label}
                    {item.to === "/alarms" && criticalCount > 0 && (
                      <Badge className="ml-auto bg-red-500 text-white text-[9px] h-4 px-1.5">{criticalCount}</Badge>
                    )}
                  </NavLink>
                ))}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
