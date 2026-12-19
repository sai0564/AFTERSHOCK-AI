"use client";

import { useMemo } from "react";
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { ServiceNode, SimulationState } from "@/lib/types";

const POSITIONS: Record<string, { x: number; y: number }> = {
  "web-frontend": { x: 40, y: 150 },
  "api-gateway": { x: 320, y: 150 },
  "auth-service": { x: 610, y: 40 },
  "postgres-primary": { x: 610, y: 260 },
  "redis-cache": { x: 900, y: 40 },
};

function ServiceFlowNode({ data }: NodeProps) {
  const svc = data.service as ServiceNode;
  const ring =
    svc.status === "outage"
      ? "border-rose-500/80 bg-rose-950/40"
      : svc.status === "degraded"
        ? "border-amber-500/80 bg-amber-950/30"
        : "border-emerald-500/50 bg-[#0d182b]";

  const badge =
    svc.status === "outage"
      ? "bg-rose-500/20 text-rose-300 border-rose-500/40"
      : svc.status === "degraded"
        ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
        : "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";

  return (
    <div className={`w-60 rounded-xl border p-3.5 text-slate-100 shadow-lg ${ring}`}>
      <Handle type="target" position={Position.Left} className="!bg-slate-400" />
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[11px] uppercase tracking-wider text-slate-400">{svc.kind}</div>
          <div className="text-sm font-semibold">{svc.name}</div>
          <div className="font-mono text-[11px] text-slate-400">{svc.id} · {svc.version}</div>
        </div>
        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${badge}`}>
          {svc.status}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-lg bg-slate-950/60 p-2 text-[11px]">
        <div>
          <div className="text-slate-500">Latency</div>
          <div className="font-mono font-medium">{svc.latency_ms.toFixed(0)}ms</div>
        </div>
        <div>
          <div className="text-slate-500">Err %</div>
          <div className="font-mono font-medium">{svc.error_rate.toFixed(1)}%</div>
        </div>
        <div>
          <div className="text-slate-500">{svc.kind === "database" ? "Conn" : "CPU"}</div>
          <div className="font-mono font-medium">
            {svc.kind === "database" ? `${svc.db_connections}/${svc.db_max_connections}` : `${svc.cpu_pct.toFixed(0)}%`}
          </div>
        </div>
      </div>

      {svc.notes && <div className="mt-2 text-[11px] text-slate-300 line-clamp-2">{svc.notes}</div>}
      <Handle type="source" position={Position.Right} className="!bg-slate-400" />
    </div>
  );
}

const nodeTypes = { serviceNode: ServiceFlowNode };

export function TopologyTab({ simulation }: { simulation: SimulationState | null }) {
  const { nodes, edges } = useMemo(() => {
    if (!simulation) return { nodes: [] as Node[], edges: [] as Edge[] };
    const svcMap = new Map(simulation.services.map((s) => [s.id, s]));

    const flowNodes: Node[] = simulation.services.map((svc) => ({
      id: svc.id,
      type: "serviceNode",
      position: POSITIONS[svc.id] || { x: 100, y: 100 },
      data: { service: svc },
    }));

    const flowEdges: Edge[] = simulation.edges.map((e) => {
      const targetUnhealthy = svcMap.get(e.target)?.status !== "healthy";
      const sourceUnhealthy = svcMap.get(e.source)?.status !== "healthy";
      const impacted = targetUnhealthy || sourceUnhealthy;
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.relation,
        animated: impacted,
        style: {
          stroke: targetUnhealthy ? "#f43f5e" : impacted ? "#f59e0b" : "#10b981",
          strokeWidth: impacted ? 2.4 : 1.6,
        },
        labelStyle: { fill: "#94a3b8", fontSize: 11 },
        labelBgStyle: { fill: "#0b1322", fillOpacity: 0.9 },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: targetUnhealthy ? "#f43f5e" : impacted ? "#f59e0b" : "#10b981",
        },
      };
    });

    return { nodes: flowNodes, edges: flowEdges };
  }, [simulation]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Dependency Intelligence Map</h2>
          <p className="text-xs text-slate-400">
            Live service dependency topology reflecting controlled infrastructure simulation state and cascading failures.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 text-emerald-300">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Healthy
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-300">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Degraded
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-300">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Outage
          </span>
        </div>
      </div>

      <div className="h-[520px] w-full overflow-hidden rounded-xl border border-slate-800 bg-[#070d19]">
        <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView proOptions={{ hideAttribution: true }}>
          <Background color="#1e293b" gap={20} />
          <Controls />
        </ReactFlow>
      </div>
    </div>
  );
}
