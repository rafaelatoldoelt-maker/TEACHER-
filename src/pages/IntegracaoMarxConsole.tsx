import { useEffect } from "react";
import { MainHeader } from "@/components/layout/MainHeader";

export default function IntegracaoMarxConsolePage() {
  useEffect(() => {
    document.title = "Console Integração Marx — Arduino Eye";
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <MainHeader />
      <main className="container mx-auto px-4 py-6">
        <h1 className="sr-only">Console da Integração Marx</h1>
        <p className="text-sm text-muted-foreground">Console de monitoramento da integração (placeholder).</p>
      </main>
    </div>
  );
}
