"use client";

import { PieChart, Pie, Cell, ResponsiveContainer, Legend } from "recharts";

const COLORS = ["#00d68f", "#f5a623", "#ff4d6a"];

export interface PortfolioSlice {
  name: string;
  value: number;
}

export function PortfolioChart({
  current,
  target,
}: {
  current: PortfolioSlice[];
  target?: { meth: number; usdy: number };
}) {
  return (
    <section className="panel">
      <h2 style={{ marginBottom: "0.75rem", fontSize: "1.1rem" }}>Portfolio weights</h2>
      {target && (
        <p className="muted mono" style={{ marginBottom: "1rem", fontSize: "0.8rem" }}>
          Target: mETH {target.meth.toFixed(1)}% · USDY {target.usdy.toFixed(1)}%
        </p>
      )}
      <div style={{ width: "100%", height: 220 }}>
        <ResponsiveContainer>
          <PieChart>
            <Pie
              data={current}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={50}
              outerRadius={80}
              paddingAngle={2}
            >
              {current.map((_, i) => (
                <Cell key={i} fill={COLORS[i % COLORS.length]} />
              ))}
            </Pie>
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
