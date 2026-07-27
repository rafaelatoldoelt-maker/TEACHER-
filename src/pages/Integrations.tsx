import { useEffect, useState } from "react";
import { MainHeader } from "@/components/layout/MainHeader";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Link2, MessageCircle, Mail, Send, CheckCircle2, ShieldAlert } from "lucide-react";
import { toast } from "sonner";

export default function IntegrationsPage() {
  const [telegramToken, setTelegramToken] = useState("");
  const [telegramActive, setTelegramActive] = useState(false);
  const [emailActive, setEmailActive] = useState(true);

  useEffect(() => { document.title = "Integrações — SCADA"; }, []);

  const handleSaveTelegram = () => {
    if (!telegramToken) {
      toast.error("Insira o token do bot do Telegram");
      return;
    }
    setTelegramActive(true);
    toast.success("Integração com Telegram ativada com sucesso!");
  };

  return (
    <div className="min-h-screen bg-background">
      <MainHeader />
      <main className="container mx-auto px-4 py-6 space-y-6 max-w-4xl">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-3">
            <Link2 className="h-6 w-6 text-fuchsia-400" /> Integrações e Alertas
          </h1>
          <p className="text-xs text-zinc-500 font-mono mt-1">Conecte o SCADA a sistemas externos de notificação</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Telegram */}
          <Card className={`glass-cyber transition-all ${telegramActive ? "border-emerald-500/30" : "border-white/10"}`}>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg font-black text-white flex items-center gap-2">
                  <MessageCircle className="h-5 w-5 text-[#0088cc]" /> Telegram Bot
                </CardTitle>
                {telegramActive && <Badge className="bg-emerald-500/20 text-emerald-400 border-0"><CheckCircle2 className="w-3 h-3 mr-1" /> Ativo</Badge>}
              </div>
              <CardDescription className="text-xs font-mono text-zinc-500">
                Receba alertas de alarmes críticos (nível vermelho) ou mensagens de OEE baixo diretamente no seu celular.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label className="text-xs font-mono text-zinc-400 uppercase">Bot Token</Label>
                <div className="flex gap-2">
                  <Input 
                    type="password" 
                    placeholder="123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11" 
                    className="bg-black/40 border-white/10 text-xs font-mono"
                    value={telegramToken}
                    onChange={e => setTelegramToken(e.target.value)}
                    disabled={telegramActive}
                  />
                  {!telegramActive ? (
                    <Button onClick={handleSaveTelegram} className="bg-[#0088cc] hover:bg-[#0088cc]/80 text-white">
                      Conectar
                    </Button>
                  ) : (
                    <Button onClick={() => setTelegramActive(false)} variant="destructive">
                      Desconectar
                    </Button>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between p-3 rounded-lg bg-black/20 border border-white/5">
                <div className="space-y-0.5">
                  <Label className="text-sm font-bold text-white/90">Alertas de Emergência</Label>
                  <p className="text-[10px] text-zinc-500 font-mono">Notificar Parada de Máquina ou E-Stop</p>
                </div>
                <Switch checked={telegramActive} disabled={!telegramActive} />
              </div>
            </CardContent>
          </Card>

          {/* Email */}
          <Card className="glass-cyber border-white/10">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg font-black text-white flex items-center gap-2">
                  <Mail className="h-5 w-5 text-orange-400" /> Relatórios por E-mail
                </CardTitle>
                <Switch checked={emailActive} onCheckedChange={setEmailActive} />
              </div>
              <CardDescription className="text-xs font-mono text-zinc-500">
                Envio diário do resumo de produção e relatórios de eficiência energética (OEE).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label className="text-xs font-mono text-zinc-400 uppercase">E-mail(s) do Supervisor</Label>
                <Input 
                  placeholder="gerente@fabrica.com" 
                  className="bg-black/40 border-white/10 text-xs font-mono"
                  disabled={!emailActive}
                />
              </div>
              <Button disabled={!emailActive} variant="outline" className="w-full border-white/10 gap-2 text-xs">
                <Send className="w-3 h-3" /> Enviar Relatório de Teste
              </Button>
            </CardContent>
          </Card>

          {/* Webhooks REST */}
          <Card className="glass-cyber border-white/10 md:col-span-2">
            <CardHeader>
              <CardTitle className="text-lg font-black text-white flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-zinc-400" /> Webhooks (REST API)
              </CardTitle>
              <CardDescription className="text-xs font-mono text-zinc-500">
                Integração com ERP (SAP, Totvs) ou sistemas MES de terceiros.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="p-4 rounded-lg bg-black/40 border border-white/5 font-mono text-[10px] text-zinc-400 space-y-2">
                <p><span className="text-emerald-400 font-bold">POST</span> /api/v1/webhook/production-end</p>
                <p>O sistema enviará um payload JSON contendo {'{ batchId, partsProduced, partsRejected, oee }'} ao final de cada turno.</p>
                <div className="flex gap-2 mt-4">
                  <Input placeholder="https://seu-erp.com/api/receive-scada" className="bg-black/60 border-white/10 h-8 text-[10px]" />
                  <Button size="sm" variant="secondary" className="h-8">Salvar Webhook</Button>
                </div>
              </div>
            </CardContent>
          </Card>

        </div>
      </main>
    </div>
  );
}

// Dummy badge component since we might not have it exported cleanly in this scope
function Badge({ children, className }: any) {
  return <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${className}`}>{children}</span>;
}
