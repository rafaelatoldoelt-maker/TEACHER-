import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { FactoryProvider } from "@/store/factoryStore";
import { ThemeProvider } from "next-themes";

import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import Control from "./pages/Control";
import Sensors from "./pages/Sensors";
import Alarms from "./pages/Alarms";
import Reports from "./pages/Reports";
import Cameras from "./pages/Cameras";
import Producao from "./pages/Producao";
import DigitalTwin from "./pages/DigitalTwin";
import Device from "./pages/Device";
import Login from "./pages/Login";
import WorkOrders from "./pages/WorkOrders";
import Maintenance from "./pages/Maintenance";
import Recipes from "./pages/Recipes";
import Analytics from "./pages/Analytics";
import Integrations from "./pages/Integrations";
import HardwareTest from "./pages/HardwareTest";
import { AuthProvider, useAuth } from "./store/AuthContext";
import { Navigate } from "react-router-dom";

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { session, loading } = useAuth();
  if (loading) return <div className="min-h-screen bg-background flex items-center justify-center font-mono text-cyan-400">Loading OS...</div>;
  if (!session) return <Navigate to="/login" />;
  return <>{children}</>;
};

// Role-based guard — admin/supervisor only
const AdminRoute = ({ children }: { children: React.ReactNode }) => {
  const { session, role, loading } = useAuth();
  if (loading) return <div className="min-h-screen bg-background flex items-center justify-center font-mono text-cyan-400">Loading OS...</div>;
  if (!session) return <Navigate to="/login" />;
  if (role !== "admin" && role !== "supervisor") {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 font-mono">
        <p className="text-4xl font-black text-red-400">403</p>
        <p className="text-zinc-400 text-sm">Acesso restrito — necessário perfil Admin ou Supervisor</p>
        <a href="/" className="text-cyan-400 text-xs underline">← Voltar ao Monitor</a>
      </div>
    );
  }
  return <>{children}</>;
};

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider attribute="class" defaultTheme="dark" forcedTheme="dark">
      <AuthProvider>
        <FactoryProvider>
          <TooltipProvider>
            <Toaster />
            <Sonner />
            <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
              <div className="min-h-screen relative font-mono selection:bg-cyan-500/30">
                <div className="pointer-events-none fixed inset-0 z-50 bg-scanline opacity-[0.02]" />
                <Routes>
                  <Route path="/login" element={<Login />} />
                  <Route path="/" element={<ProtectedRoute><Index /></ProtectedRoute>} />
                  <Route path="/control" element={<ProtectedRoute><Control /></ProtectedRoute>} />
                  <Route path="/devices/:id" element={<ProtectedRoute><Device /></ProtectedRoute>} />
                  <Route path="/components" element={<ProtectedRoute><Sensors /></ProtectedRoute>} />
                  <Route path="/sensors" element={<Navigate to="/components" replace />} />
                  <Route path="/alarms" element={<ProtectedRoute><Alarms /></ProtectedRoute>} />
                  <Route path="/reports" element={<ProtectedRoute><Reports /></ProtectedRoute>} />
                  <Route path="/cameras" element={<ProtectedRoute><Cameras /></ProtectedRoute>} />
                  <Route path="/producao" element={<ProtectedRoute><Producao /></ProtectedRoute>} />
                  <Route path="/recipes" element={<ProtectedRoute><Recipes /></ProtectedRoute>} />
                  <Route path="/analytics" element={<ProtectedRoute><Analytics /></ProtectedRoute>} />
                  <Route path="/digital-twin" element={<ProtectedRoute><DigitalTwin /></ProtectedRoute>} />
                  <Route path="/work-orders" element={<ProtectedRoute><WorkOrders /></ProtectedRoute>} />
                  <Route path="/maintenance" element={<ProtectedRoute><Maintenance /></ProtectedRoute>} />
                  <Route path="/predictive" element={<Navigate to="/maintenance" replace />} />
                  <Route path="/integrations" element={<ProtectedRoute><Integrations /></ProtectedRoute>} />
                  <Route path="/hardware-test" element={<ProtectedRoute><HardwareTest /></ProtectedRoute>} />
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </div>
            </BrowserRouter>
          </TooltipProvider>
        </FactoryProvider>
      </AuthProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
