import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Auth } from "@supabase/auth-ui-react";
import { ThemeSupa } from "@supabase/auth-ui-shared";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/store/AuthContext";
import { Cpu } from "lucide-react";

export default function Login() {
  const { session } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (session) {
      navigate("/");
    }
  }, [session, navigate]);

  return (
    <div className="min-h-screen bg-background relative flex items-center justify-center p-4">
      <div className="pointer-events-none fixed inset-0 z-0 bg-scanline opacity-[0.02]" />
      
      <div className="w-full max-w-md relative z-10">
        <div className="flex flex-col items-center mb-8 gap-3">
          <div className="h-16 w-16 rounded-2xl bg-cyan-500/20 border border-cyan-500/30 flex items-center justify-center shadow-[0_0_30px_rgba(6,182,212,0.2)]">
            <Cpu className="h-8 w-8 text-cyan-400" />
          </div>
          <div className="text-center">
            <h1 className="text-3xl font-black tracking-tight text-white">SCADA</h1>
            <p className="text-xs font-mono text-cyan-400 uppercase tracking-[0.3em]">Industrial OS v3.0</p>
          </div>
        </div>

        <div className="glass-cyber border-white/10 p-8 rounded-2xl">
          <Auth
            supabaseClient={supabase}
            appearance={{
              theme: ThemeSupa,
              variables: {
                default: {
                  colors: {
                    brand: '#06b6d4',
                    brandAccent: '#0891b2',
                    inputBackground: 'rgba(0,0,0,0.5)',
                    inputText: 'white',
                    inputBorder: 'rgba(255,255,255,0.1)',
                  },
                },
              },
              className: {
                container: 'font-mono',
                label: 'text-xs uppercase tracking-widest text-zinc-400 font-bold',
                button: 'font-black uppercase tracking-widest rounded-lg',
                input: 'font-mono text-sm',
              }
            }}
            providers={[]}
            theme="dark"
          />
        </div>
        
        <p className="text-center text-[10px] font-mono text-zinc-600 mt-8 uppercase tracking-widest">
          Acesso restrito ao pessoal autorizado
        </p>
      </div>
    </div>
  );
}
