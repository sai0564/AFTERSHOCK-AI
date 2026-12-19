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
import { ArrowRight } from "lucide-react";
import type { ServiceNode, SimulationState } from "@/lib/types";

const POSITIONS: Record<string, { x: number; y: number }> = {
  "web-frontend": { x: 24, y: 140 },
  "api-gateway": { x: 290, y: 140 },
  "auth-service": { x: 560, y: 30 },
  "postgres-primary": { x: 560, y: 245 },
  "redis-cache": { x: 830, y: 30 },
};

function statusAccent(status: ServiceNode["status"]) {
  if (status === "outage") {
    return {
      border: "border-[#e5484d]/75",
      dot: "bg-[#e5484d]",
      text: "text-[#f59c9f]",
      stripe: "#e5484d",
    };
  }
  if (status === "degraded") {
    return {
      border: "border-[#e5a00d]/75",
      dot: "bg-[#e5a00d]",
      text: "text-[#f3c75d]",
      stripe: "#e5a00d",
    };
  }
  return {
    border: "border-[var(--border-strong)]",
    dot: "bg-[#2eb67d]",
    text: "text-[#6fd9aa]",
    stripe: "#2eb67d",
  };
}

function ServiceFlowNode({ data }: NodeProps) {
  const svc = data.service as ServiceNode;
  const accent = statusAccent(svc.status);

  return (
    <div
      className={`w-56 overflow-hidden rounded-[6px] border bg-[var(--bg-surface)] text-[var(--text-primary)] ${accent.border}`}
      style={{ borderTop: `2px solid ${accent.stripe}` }}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2 !w-2 !border-[var(--border-strong)] !bg-[#697282]"
      />
      <div className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
              {svc.kind}
            </div>
            <div className="truncate text-xs font-semibold text-[#e8ecf1]">{svc.name}</div>
            <div className="truncate font-mono text-[10px] text-[var(--text-muted)]">
              {svc.id} · {svc.version}
            </div>
          </div>
          <span
            className={`inline-flex shrink-0 items-center gap-1 font-mono text-[10px] font-medium uppercase ${accent.text}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${accent.dot}`} />
            {svc.status}
          </span>
        </div>

        <div className="mt-2.5 grid grid-cols-3 divide-x divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] pt-2 font-mono text-[10px] tabular-nums">
          <div className="pr-2">
            <div className="text-[var(--text-muted)]">LAT</div>
            <div className="text-[#e8ecf1]">{svc.latency_ms.toFixed(0)}ms</div>
          </div>
          <div className="px-2">
            <div className="text-[var(--text-muted)]">ERR</div>
            <div className="text-[#e8ecf1]">{svc.error_rate.toFixed(1)}%</div>
          </div>
          <div className="pl-2">
            <div className="text-[var(--text-muted)]">
              {svc.kind === "database" ? "CONN" : "CPU"}
            </div>
            <div className="text-[#e8ecf1]">
              {svc.kind === "database"
                ? `${svc.db_connections}/${svc.db_max_connections}`
                : `${svc.cpu_pct.toFixed(0)}%`}
            </div>
          </div>
        </div>

        {svc.notes && (
          <div className="mt-2 border-t border-[var(--border-subtle)] pt-1.5 text-[10px] leading-snug text-[var(--text-secondary)] line-clamp-2">
            {svc.notes}
          </div>
        )}
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className="!h-2 !w-2 !border-[var(--border-strong)] !bg-[#697282]"
      />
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
      position: POSITIONS[svc.id] || { x: 80, y: 80 },
      data: { service: svc },
    }));

    const flowEdges: Edge[] = simulation.edges.map((e) => {
      const targetUnhealthy = svcMap.get(e.target)?.status !== "healthy";
      const sourceUnhealthy = svcMap.get(e.source)?.status !== "healthy";
      const impacted = targetUnhealthy || sourceUnhealthy;
      const stroke = targetUnhealthy ? "#e5484d" : impacted ? "#e5a00d" : "#4b5563";
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.relation,
        animated: impacted,
        style: {
          stroke,
          strokeWidth: impacted ? 2 : 1.4,
        },
        labelStyle: {
          fill: "#9ba3b0",
          fontSize: 10,
          fontFamily: "var(--font-jetbrains-mono), monospace",
        },
        labelBgStyle: { fill: "#0d0f12", fillOpacity: 0.95 },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: stroke,
        },
      };
    });

    return { nodes: flowNodes, edges: flowEdges };
  }, [simulation]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
        <div>
          <h2 className="text-sm font-semibold text-[#e8ecf1]">Dependency Topology</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Live service dependency map derived from controlled simulator telemetry.
          </p>
        </div>
        <div className="flex items-center gap-4 font-mono text-[10px] text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#2eb67d]" /> Healthy
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#e5a00d]" /> Degraded
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#e5484d]" /> Outage
          </span>
        </div>
      </div>

      {/* Desktop / Tablet Interactive React Flow Canvas */}
      <div className="hidden h-[460px] w-full overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] sm:block">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          fitView
          proOptions={{ hideAttribution: true }}
        >
          <Background color="#242933" gap={24} size={1} />
          <Controls />
        </ReactFlow>
      </div>

      {/* Mobile Alternative: Dense Dependency List */}
      <div className="space-y-3 sm:hidden">
        {!simulation || simulation.services.length === 0 ? (
          <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs text-[var(--text-muted)]">
            No simulator topology data available.
          </div>
        ) : (
          <>
            <div className="divide-y divide-[var(--border-subtle)] rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              {simulation.services.map((svc) => {
                const accent = statusAccent(svc.status);
                return (
                  <div key={svc.id} className="p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-medium text-[#e8ecf1]">{svc.id}</span>
                      <span className={`inline-flex items-center gap-1 font-mono text-[10px] uppercase ${accent.text}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${accent.dot}`} />
                        {svc.status}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                      {svc.latency_ms.toFixed(0)}ms · err {svc.error_rate.toFixed(1)}% ·{" "}
                      {svc.kind === "database"
                        ? `${svc.db_connections}/${svc.db_max_connections} conn`
                        : `CPU ${svc.cpu_pct.toFixed(0)}%`}
                    </div>
                  </div>
                );
              })}
            </div>

            {simulation.edges.length > 0 && (
              <div className="divide-y divide-[var(--border-subtle)] rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-inset)]">
                {simulation.edges.map((e) => (
                  <div
                    key={e.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 font-mono text-[11px] text-[var(--text-secondary)]"
                  >
                    <span className="truncate">{e.source}</span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-[10px] text-[var(--text-muted)]">
                      {e.relation}
                      <ArrowRight className="h-3 w-3" />
                    </span>
                    <span className="truncate">{e.target}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
