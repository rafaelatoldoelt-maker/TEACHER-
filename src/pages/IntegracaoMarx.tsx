import { useEffect } from "react";
import { MainHeader } from "@/components/layout/MainHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NavLink } from "react-router-dom";

export default function IntegracaoMarxPage() {
  useEffect(() => {
    document.title = "Integração Marx — Arduino Eye";
  }, []);

  const webhookUrl = "https://seu-dominio/api/marx/webhook"; // placeholder

  return (
    <div className="min-h-screen bg-background">
      <MainHeader />
      <main className="container mx-auto px-4 py-6">
        <h1 className="sr-only">Integração Marx</h1>
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Links de Integração</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <NavLink className="underline text-primary" to="/integracao-marx/docs">Documentação</NavLink>
              <div>
                <NavLink className="underline text-primary" to="/integracao-marx/console">Console de Integração</NavLink>
              </div>
              <div className="text-sm text-muted-foreground">
                Webhook (futuro backend): <span className="select-all">{webhookUrl}</span>
              </div>
              <div className="text-sm text-muted-foreground">
                Deep link de importação: /integracao-marx?order=&lt;base64-json&gt;
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Status</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">Integração preparada no front. Backend a ser vinculado futuramente.</p>
            </CardContent>
          </Card>
        </section>
      </main>
    </div>
  );
}
