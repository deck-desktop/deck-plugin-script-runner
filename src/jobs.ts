// The job list's helpers that both of the plugin's views use, the PC tab (plugin.tsx) and the phone's
// (mobile/Mobile.tsx): a new job, its one-line schedule, how long ago it ran, and the run logs read and merged.
import { configRead } from "../shim/bridge.js";
import { mergeRuns, fmtTime, type ScriptJob, type RunRecord } from "./runs";

export const relTime = (ms: number): string => {
  if (!ms) return "";
  const d = Date.now() - ms;
  if (d < 60_000) return "just now";
  if (d < 3_600_000) return `${Math.floor(d / 60_000)}m ago`;
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)}h ago`;
  return `${Math.floor(d / 86_400_000)}d ago`;
};

export const newId = () => `sr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export const todayISO = () => new Date().toISOString().slice(0, 10);

export const EMPTY: ScriptJob = {
  id: "", name: "", command: "", args: [],
  mode: "interval", intervalMin: 30,
  days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], timeOfDay: "09:00",
  everyWeeks: 1, startDate: "",
  enabled: true, lastRun: 0, target: "local",
};

export function summary(j: ScriptJob): string {
  if (j.mode === "interval") return `Every ${j.intervalMin} min`;
  const days = j.days.length === 7 ? "Every day"
    : (j.days.length === 5 && ["Monday","Tuesday","Wednesday","Thursday","Friday"].every((d) => j.days.includes(d))) ? "Mon–Fri"
    : j.days.map((d) => d.slice(0, 2)).join(", ");
  const every = (j.everyWeeks ?? 1) > 1 ? `every ${j.everyWeeks} wks · ` : "";
  return `${every}${days} · ${fmtTime(j.timeOfDay)}`;
}

/**
 * Read both run logs and merge them.
 *
 * Rust used to do this behind a `read_run_log` command; it is two config reads and a sort, so it
 * is done here rather than keeping a command alive for it. Read-only, so unlike the job list
 * there is nothing to race with the scheduler's writes.
 */
export async function loadRunLog(): Promise<RunRecord[]> {
  const parse = async (name: string): Promise<RunRecord[]> => {
    try {
      const t = await configRead(name);
      const v = t.trim() ? JSON.parse(t) : [];
      return Array.isArray(v) ? v : [];
    } catch { return []; }
  };
  const [local, vps] = await Promise.all([parse("run-log"), parse("run-log-vps")]);
  return mergeRuns(local, vps);
}
