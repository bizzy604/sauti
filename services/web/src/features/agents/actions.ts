"use client";
/** Agent mutations against the in-process store (mirror POST /agents, PATCH /agents/{id}). */
import type { Agent, AgentRole } from "@/mocks/fixtures";
import { getState, setState, uid } from "@/mocks/store";
import { initialsOf } from "./logic";

export type RegisterResult = { ok: true; agent: Agent } | { ok: false; reason: "duplicate"; existing: Agent };

export function registerAgent(input: { name: string; phone: string; role: AgentRole; ward: string }): RegisterResult {
  const existing = getState().agents.find((a) => a.phone === input.phone);
  if (existing) return { ok: false, reason: "duplicate", existing };
  const agent: Agent = {
    id: uid("ag"), initials: initialsOf(input.name), avBg: "#F6EFD9", avFg: "#946611", name: input.name.trim().replace(/\s+/g, " "),
    phone: input.phone, ward: input.ward, role: input.role, status: "New", dot: "#B5AC99", logs: 0, reached: 0, events: 0, lastSeen: "never",
  };
  setState((s) => ({ agents: [agent, ...s.agents] }));
  return { ok: true, agent };
}

export function reassignAgent(id: string, ward: string) {
  setState((s) => ({ agents: s.agents.map((a) => (a.id === id ? { ...a, ward } : a)) }));
}
