import { useFactory } from "@/store/factoryStore";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

export function ProductionChart() {
  const { production } = useFactory();
  const data = production.history.slice(-30);

  if (data.length < 2) {
    return (
      <div className="h-40 flex items-center justify-center text-zinc-700 font-mono text-xs uppercase">
        Aguardando dados de produção...
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={160}>
      <AreaChart data={data} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
        <defs>
          <linearGradient id="prodGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.3} />
            <stop offset="95%" stopColor="#22d3ee" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" />
        <XAxis dataKey="time" tick={{ fill: "#52525b", fontSize: 9, fontFamily: "monospace" }} tickLine={false} axisLine={false} />
        <YAxis tick={{ fill: "#52525b", fontSize: 9, fontFamily: "monospace" }} tickLine={false} axisLine={false} />
        <Tooltip
          contentStyle={{ background: "#09090b", border: "1px solid rgba(255,255,255,0.05)", borderRadius: 8, fontSize: 11, fontFamily: "monospace" }}
          labelStyle={{ color: "#71717a" }}
          itemStyle={{ color: "#22d3ee" }}
          formatter={(v: number) => [v, "peças"]}
        />
        <Area type="monotone" dataKey="count" stroke="#22d3ee" strokeWidth={2} fill="url(#prodGrad)" isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
