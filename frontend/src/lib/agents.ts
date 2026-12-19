import type { SpecialistName } from "./types";

export interface SpecialistMeta {
  id: SpecialistName;
  number: string;
  name: string;
  title: string;
  tagline: string;
  description: string;
  image: string;
  route: string;
  internalAgents: string[];
  responsibilities: string[];
  welcomeMessage: string;
  samplePrompts: string[];
  accentBorder: string;
  accentGlow: string;
  accentBadge: string;
  accentText: string;
  accentButton: string;
  accentDot: string;
}

export const SPECIALISTS: Record<SpecialistName, SpecialistMeta> = {
  investigator: {
    id: "investigator",
    number: "AGENT 01",
    name: "INVESTIGATOR",
    title: "Forensic Incident & Telemetry Investigator",
    tagline: "Intake · Evidence · Dependencies · Root Cause",
    description:
      "Ingests alerts, logs, screenshots, and voice reports; isolates confirmed facts from assumptions; traces service dependencies; and ranks probable root causes.",
    image: "/robots/investigator.jpg",
    route: "/agents/investigator",
    internalAgents: [
      "Incident Intake Agent",
      "Evidence Analysis Agent",
      "Dependency Investigation Agent",
      "Root Cause Investigation Agent",
    ],
    responsibilities: [
      "Analyze logs, telemetry, screenshots, and camera captures",
      "Trace cascading service dependencies and chokepoints",
      "Distinguish confirmed facts, probable causes, and unknowns",
    ],
    welcomeMessage:
      "Hello Engineer! I'm INVESTIGATOR, your forensic incident specialist. Share an incident, upload logs or screenshots, or ask me what the telemetry actually confirms.",
    samplePrompts: [
      "Hi",
      "Why is the database failing?",
      "What are the confirmed facts vs unknown evidence?",
    ],
    accentBorder: "border-blue-500/35 hover:border-blue-400/70",
    accentGlow: "from-blue-600/20 via-cyan-500/10 to-transparent",
    accentBadge: "border-blue-500/40 bg-blue-500/15 text-blue-300",
    accentText: "text-blue-300",
    accentButton: "bg-blue-600 hover:bg-blue-500 text-white",
    accentDot: "bg-blue-400",
  },
  memory: {
    id: "memory",
    number: "AGENT 02",
    name: "MEMORY",
    title: "Operational Memory & Precedent Historian",
    tagline: "Hindsight Memory · Failed Fixes · Precedents",
    description:
      "Searches accumulated operational experience across past outages, surfaces failed temporary fixes to avoid, and supplies verified historical resolutions.",
    image: "/robots/memory.jpg",
    route: "/agents/memory",
    internalAgents: ["Operational Memory Agent"],
    responsibilities: [
      "Recall similar historical outages via Hindsight / archive",
      "Warn teams away from previously failed fixes",
      "Deliver precedent context across all specialist agents",
    ],
    welcomeMessage:
      "Greetings Engineer! I'm MEMORY. Ask me about similar past incidents, why earlier restarts failed, or what verified resolutions worked before.",
    samplePrompts: [
      "Hi",
      "Show previous incidents with similar symptoms",
      "What recovery actions failed in the past?",
    ],
    accentBorder: "border-purple-500/35 hover:border-purple-400/70",
    accentGlow: "from-purple-600/20 via-fuchsia-500/10 to-transparent",
    accentBadge: "border-purple-500/40 bg-purple-500/15 text-purple-300",
    accentText: "text-purple-300",
    accentButton: "bg-purple-600 hover:bg-purple-500 text-white",
    accentDot: "bg-purple-400",
  },
  recovery: {
    id: "recovery",
    number: "AGENT 03",
    name: "RECOVERY",
    title: "Safety-Gated Recovery Engineer",
    tagline: "Risk Analysis · Human Gate · Simulator Execution",
    description:
      "Designs low-risk remediation plans, weighs blast radius and tradeoffs, enforces explicit human approval, and verifies recovery through live simulator telemetry.",
    image: "/robots/recovery.jpg",
    route: "/agents/recovery",
    internalAgents: ["Recovery Intelligence Agent"],
    responsibilities: [
      "Evaluate recovery risk, blast radius, and tradeoffs",
      "Enforce mandatory human approval before any change",
      "Execute and verify recovery solely inside the simulator",
    ],
    welcomeMessage:
      "Hello Engineer! I'm RECOVERY. I never touch production or act without approval. Ask me about recovery tradeoffs, blast radius, or test remediation safely in the simulator.",
    samplePrompts: [
      "Hi",
      "Recommend a safe recovery plan and explain risks",
      "Why shouldn't we just restart the application?",
    ],
    accentBorder: "border-amber-500/35 hover:border-amber-400/70",
    accentGlow: "from-amber-500/20 via-orange-500/10 to-transparent",
    accentBadge: "border-amber-500/40 bg-amber-500/15 text-amber-300",
    accentText: "text-amber-300",
    accentButton: "bg-amber-600 hover:bg-amber-500 text-white",
    accentDot: "bg-amber-400",
  },
  learning: {
    id: "learning",
    number: "AGENT 04",
    name: "LEARNING",
    title: "Postmortem & Knowledge Synthesis Analyst",
    tagline: "Postmortems · Pattern Detection · Verified Learning",
    description:
      "Compiles structured postmortems from verified telemetry, detects recurring failure patterns, and commits proven resolutions into persistent operational memory.",
    image: "/robots/learning.jpg",
    route: "/agents/learning",
    internalAgents: ["Learning & Postmortem Agent"],
    responsibilities: [
      "Generate verified postmortems and timeline summaries",
      "Identify recurring service and failure patterns",
      "Persist only verified outcomes into operational memory",
    ],
    welcomeMessage:
      "Hello Engineer! I'm LEARNING. Once recovery is verified by simulator telemetry, I synthesize the postmortem and lock the verified lesson into operational memory.",
    samplePrompts: [
      "Hi",
      "Summarize verified lessons learned so far",
      "What recurring patterns exist across incidents?",
    ],
    accentBorder: "border-emerald-500/35 hover:border-emerald-400/70",
    accentGlow: "from-emerald-500/20 via-teal-500/10 to-transparent",
    accentBadge: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
    accentText: "text-emerald-300",
    accentButton: "bg-emerald-600 hover:bg-emerald-500 text-white",
    accentDot: "bg-emerald-400",
  },
};

export const SPECIALIST_LIST: SpecialistMeta[] = [
  SPECIALISTS.investigator,
  SPECIALISTS.memory,
  SPECIALISTS.recovery,
  SPECIALISTS.learning,
];
