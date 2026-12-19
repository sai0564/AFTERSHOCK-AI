import type { SpecialistName } from "./types";

export interface SpecialistMeta {
  id: SpecialistName;
  number: string;
  name: string;
  title: string;
  tagline: string;
  description: string;
  route: string;
  internalAgents: string[];
  responsibilities: string[];
  welcomeMessage: string;
  samplePrompts: string[];
  accentHex: string;
  accentBorder: string;
  accentBadge: string;
  accentText: string;
  accentButton: string;
  accentDot: string;
}

export const SPECIALISTS: Record<SpecialistName, SpecialistMeta> = {
  investigator: {
    id: "investigator",
    number: "01",
    name: "INVESTIGATOR",
    title: "Forensic Incident & Telemetry",
    tagline: "Intake · Evidence · Dependencies · Root Cause",
    description:
      "Ingests alerts, logs, screenshots, and voice reports; isolates confirmed facts from assumptions; traces service dependencies; and ranks probable root causes.",
    route: "/agents/investigator",
    internalAgents: [
      "Incident Intake",
      "Evidence Analysis",
      "Dependency Investigation",
      "Root Cause Investigation",
    ],
    responsibilities: [
      "Analyze logs, telemetry, screenshots, and camera captures",
      "Trace cascading service dependencies and chokepoints",
      "Separate confirmed facts, probable causes, and unknowns",
    ],
    welcomeMessage:
      "Ready for forensic intake. Share an incident, upload logs or screenshots, or ask what the observed telemetry actually confirms.",
    samplePrompts: [
      "Why is the database failing?",
      "Confirmed facts vs unknowns",
      "Trace downstream blast radius",
    ],
    accentHex: "#4a9eff",
    accentBorder: "border-[#4a9eff]/35",
    accentBadge: "border-[#4a9eff]/35 bg-[#4a9eff]/10 text-[#8ec2ff]",
    accentText: "text-[#8ec2ff]",
    accentButton: "bg-[#d97724] hover:bg-[#e58530] text-[#0d0f12]",
    accentDot: "bg-[#4a9eff]",
  },
  memory: {
    id: "memory",
    number: "02",
    name: "MEMORY",
    title: "Operational Memory & Precedents",
    tagline: "Hindsight · Failed Fixes · Verified Outcomes",
    description:
      "Searches accumulated operational experience across past outages, flags failed temporary fixes to avoid, and supplies verified historical resolutions.",
    route: "/agents/memory",
    internalAgents: ["Operational Memory"],
    responsibilities: [
      "Recall similar historical outages via Hindsight / archive",
      "Flag previously failed or temporary fixes to avoid",
      "Provide precedent context across specialist workspaces",
    ],
    welcomeMessage:
      "Operational memory online. Ask about similar past incidents, why earlier restarts failed, or what verified resolutions worked before.",
    samplePrompts: [
      "Similar past incidents",
      "Actions that failed before",
      "Verified historical fixes",
    ],
    accentHex: "#7da6d8",
    accentBorder: "border-[#7da6d8]/35",
    accentBadge: "border-[#7da6d8]/35 bg-[#7da6d8]/10 text-[#b4cef0]",
    accentText: "text-[#b4cef0]",
    accentButton: "bg-[#d97724] hover:bg-[#e58530] text-[#0d0f12]",
    accentDot: "bg-[#7da6d8]",
  },
  recovery: {
    id: "recovery",
    number: "03",
    name: "RECOVERY",
    title: "Safety-Gated Recovery Engineering",
    tagline: "Risk Analysis · Human Gate · Simulator Verify",
    description:
      "Prepares low-risk remediation plans, weighs blast radius and tradeoffs, enforces explicit human approval, and verifies recovery through live simulator telemetry.",
    route: "/agents/recovery",
    internalAgents: ["Recovery Intelligence"],
    responsibilities: [
      "Evaluate recovery risk, blast radius, and tradeoffs",
      "Enforce mandatory human approval before execution",
      "Verify remediation solely inside the simulator",
    ],
    welcomeMessage:
      "Recovery gate standing by. Nothing executes without explicit human approval. Ask about remediation tradeoffs, blast radius, or simulator checks.",
    samplePrompts: [
      "Explain recovery plan risks",
      "Why not restart the app?",
      "Expected blast radius",
    ],
    accentHex: "#e5a00d",
    accentBorder: "border-[#e5a00d]/35",
    accentBadge: "border-[#e5a00d]/35 bg-[#e5a00d]/10 text-[#f3c75d]",
    accentText: "text-[#f3c75d]",
    accentButton: "bg-[#d97724] hover:bg-[#e58530] text-[#0d0f12]",
    accentDot: "bg-[#e5a00d]",
  },
  learning: {
    id: "learning",
    number: "04",
    name: "LEARNING",
    title: "Postmortem & Pattern Synthesis",
    tagline: "Postmortems · Recurring Patterns · Retention",
    description:
      "Compiles structured postmortems from verified telemetry, detects recurring failure patterns, and commits proven resolutions into persistent operational memory.",
    route: "/agents/learning",
    internalAgents: ["Learning & Postmortem"],
    responsibilities: [
      "Generate verified postmortems and timeline summaries",
      "Detect recurring service and failure patterns",
      "Persist verified outcomes into operational memory",
    ],
    welcomeMessage:
      "Synthesis ready. Once simulator telemetry verifies recovery, I compile the postmortem and retain verified lessons in operational memory.",
    samplePrompts: [
      "Summarize verified lessons",
      "Recurring failure patterns",
      "Actions we should avoid",
    ],
    accentHex: "#2eb67d",
    accentBorder: "border-[#2eb67d]/35",
    accentBadge: "border-[#2eb67d]/35 bg-[#2eb67d]/10 text-[#6fd9aa]",
    accentText: "text-[#6fd9aa]",
    accentButton: "bg-[#d97724] hover:bg-[#e58530] text-[#0d0f12]",
    accentDot: "bg-[#2eb67d]",
  },
};

export const SPECIALIST_LIST: SpecialistMeta[] = [
  SPECIALISTS.investigator,
  SPECIALISTS.memory,
  SPECIALISTS.recovery,
  SPECIALISTS.learning,
];
