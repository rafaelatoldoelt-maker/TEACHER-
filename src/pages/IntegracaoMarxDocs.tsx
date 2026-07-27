import { useEffect } from "react";
import { MainHeader } from "@/components/layout/MainHeader";

export default function IntegracaoMarxDocsPage() {
  useEffect(() => {
    document.title = "Docs Integração Marx — Arduino Eye";
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <MainHeader />
      <main className="container mx-auto px-4 py-6">
        <h1 className="sr-only">Documentação da Integração Marx</h1>
        <article className="prose prose-sm dark:prose-invert">
          <h2>Formato de Pedido (JSON)</h2>
          <pre>{`{
  "orders": [
    { "code": "choco", "qty": 50 },
    { "code": "sal_frango", "qty": 30 }
  ]
}`}</pre>
          <h2>Deep link</h2>
          <p>/integracao-marx?order=&lt;base64-json&gt;</p>
          <p>Esta é uma página placeholder. Backend e ingestão serão adicionados futuramente.</p>
        </article>
      </main>
    </div>
  );
}
