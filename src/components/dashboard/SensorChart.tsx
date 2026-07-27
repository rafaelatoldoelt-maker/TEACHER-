import { LineChart, Line, ResponsiveContainer, Tooltip } from "recharts";
import type { SensorStatus } from "@/store/factoryStore";

interface SensorChartProps {
  data: { time: string; value: number }[];
  status: SensorStatus;
}

const COLOR: Record<SensorStatus, string> = {
  ok: "#34d399",
  warning: "#fbbf24",
  error: "#f87171",
};

export function SensorChart({ data, status }: SensorChartProps) {
  if (data.length < 2) return null;
  const color = COLOR[status];

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 2, right: 2, left: 2, bottom: 2 }}>
        <Line
          type="monotone"
          dataKey="value"
          stroke={color}
          strokeWidth={1.5}
          dot={false}
          isAnimationActive={false}
        />
        <Tooltip
          contentStyle={{ background: "#09090b", border: "1px solid rgba(255,255,255,0.05)", borderRadius: 8, fontSize: 10, fontFamily: "monospace" }}
          labelStyle={{ color: "#71717a" }}
          itemStyle={{ color }}
          formatter={(v: number) => [v.toFixed(2), "valor"]}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
