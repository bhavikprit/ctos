import type { User } from "@/lib/types";

/** The six people a visitor can sign in as, one per role. */
export const DEMO_USERS: User[] = [
  { id: "u1", name: "Sarah Chen", email: "admin@ctos.dev", role: "ADMIN" },
  { id: "u2", name: "James Morrison", email: "terminal.mgr@ctos.dev", role: "TERMINAL_MANAGER" },
  { id: "u3", name: "Maria Santos", email: "ops.mgr@ctos.dev", role: "OPERATIONS_MANAGER" },
  { id: "u4", name: "David Kim", email: "planner@ctos.dev", role: "PLANNER" },
  { id: "u5", name: "Alex Thompson", email: "field.ops@ctos.dev", role: "FIELD_OPERATOR" },
  { id: "u6", name: "Rachel Green", email: "viewer@ctos.dev", role: "VIEWER" },
];
