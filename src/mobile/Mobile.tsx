// Script Runner's tab on Deck's phone app (the `Mobile` export), drawn with Deck's phone kit: the scripts, each with
// its last result and switched on or off in its row; a screen per script for its command, where it runs and its schedule,
// with Run now and its last output; and the recent runs. The PC's scheduler fires the jobs; this edits the list.
//
// The list is the PC's own config, which the scheduler writes too (it stamps lastRun on a job it fired) and the phone
// does not hear change. So a save re-reads the file first: it keeps the newer lastRun of each job, and any job added on
// the PC since the phone read the list, rather than writing the phone's older copy over them.
import { useEffect, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { CheckCircle2, Clock, Loader2, Play, Plus, Server, Trash2, XCircle } from "lucide-react";
import { configRead, configWrite, runScriptNow } from "../../shim/bridge.js";
import { Button, Group, Row, Sheet, Stack, Switch, toast, useNav } from "../../shim/mobile.js";
import { EMPTY, loadRunLog, newId, relTime, summary, todayISO } from "../jobs";
import { lastRunById, type RunRecord, type ScriptJob } from "../runs";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const field = "h-11 w-full rounded-[10px] border border-subtle bg-app px-3 text-[16px] text-text-primary outline-none focus:border-[var(--accent)]";
const OK = "rgb(var(--tone-green-400))", FAILED = "rgb(var(--tone-red-400))";
type Set = (id: string, j: ScriptJob | null) => void;

const readJobs = async (): Promise<ScriptJob[]> => {
  const t = await configRead("script-runner");
  const f = t.trim() ? JSON.parse(t) : { jobs: [] };
  return Array.isArray(f.jobs) ? f.jobs : [];
};

function Seg<T extends string>({ value, set, options }: { value: T; set: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="flex gap-1 rounded-full bg-app p-1">
      {options.map(([v, l]) => (
        <button key={v} onClick={() => set(v)} className={"h-9 flex-1 rounded-full text-[14px] " + (value === v ? "bg-card text-text-primary" : "text-text-muted")}>{l}</button>
      ))}
    </div>
  );
}

const statusIcon = (r?: RunRecord) => !r ? <Clock size={19} /> : r.ok ? <CheckCircle2 size={19} style={{ color: OK }} /> : <XCircle size={19} style={{ color: FAILED }} />;

function RunScreen({ r }: { r: RunRecord }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-8">
      <Group>
        <Row icon={statusIcon(r)} label={r.ok ? "Succeeded" : `Failed, exit ${r.exit_code}`} note={r.target === "vps" ? "On the VPS" : "On this PC"} />
        <Row label="Ran" value={`${new Date(r.finished_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}`} />
        <Row label="Took" value={r.finished_at && r.started_at ? `${((r.finished_at - r.started_at) / 1000).toFixed(1)} s` : "—"} />
      </Group>
      <Group title="Output">
        <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap break-words p-3 font-mono text-[12.5px] leading-relaxed text-text-secondary">{r.output?.trim() || "(no output captured)"}</pre>
      </Group>
    </div>
  );
}

function JobScreen({ first, set }: { first: ScriptJob; set: Set }) {
  const nav = useNav();
  const [j, setJ] = useState(first);
  const [last, setLast] = useState<RunRecord | undefined>();
  const [running, setRunning] = useState(false);
  const [ask, setAsk] = useState(false);
  const loadLast = () => loadRunLog().then((runs) => setLast(lastRunById(runs)[first.id])).catch((e) => console.warn("[script-runner] run log load failed", e));
  useEffect(() => { void loadLast(); }, []);
  const up = (patch: Partial<ScriptJob>) => setJ((cur) => { const next = { ...cur, ...patch }; set(cur.id, next); return next; });
  const runNow = async () => {
    setRunning(true);
    try {
      await runScriptNow(j.command, j.args, j.id, j.name);
      toast(`Started ${j.name || "the script"} on the PC`);
      // The run's record lands when it ends; look again a little later for it.
      setTimeout(() => { void loadLast().finally(() => setRunning(false)); }, 2500);
    } catch (e) { setRunning(false); toast(`Could not run it: ${(e as Error)?.message ?? e}`); }
  };
  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-8">
      <Group title="Script">
        <div className="flex flex-col gap-3 p-3">
          <input value={j.name} onChange={(e) => up({ name: e.target.value })} placeholder="Name" aria-label="Name" className={field} />
          <input value={j.command} onChange={(e) => up({ command: e.target.value })} aria-label="Command" autoCapitalize="off" autoCorrect="off" spellCheck={false}
            placeholder={j.target === "vps" ? "Command or script path (bash)" : "Script path or a command"} className={field + " font-mono text-[14px] placeholder:font-sans placeholder:text-[16px]"} />
          <input value={j.args.join(" ")} onChange={(e) => up({ args: e.target.value.split(" ").filter(Boolean) })} placeholder="Arguments (optional)" aria-label="Arguments"
            autoCapitalize="off" autoCorrect="off" spellCheck={false} className={field} />
        </div>
        <Row label="On" right={<Switch on={j.enabled} set={(v: boolean) => up({ enabled: v })} label="Run on its schedule" />} />
      </Group>
      <Group title="Runs on" foot={j.target === "vps" ? "The VPS, even when the PC is off. It needs the scheduler installed there: see the plugin's settings on the PC." : "The PC, while Deck is open."}>
        <div className="p-3"><Seg value={j.target ?? "local"} set={(t) => up({ target: t })} options={[["local", "This PC"], ["vps", "VPS"]]} /></div>
      </Group>
      <Group title="Schedule">
        <div className="flex flex-col gap-3 p-3">
          <Seg value={j.mode} set={(m) => up({ mode: m })} options={[["interval", "Every N min"], ["atTime", "At a time"]]} />
          {j.mode === "interval"
            ? <div className="relative"><input value={String(j.intervalMin)} inputMode="numeric" aria-label="Minutes" onChange={(e) => up({ intervalMin: Number(e.target.value.replace(/\D/g, "")) || 0 })} className={field + " pr-14"} /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[14px] text-text-muted">min</span></div>
            : <input type="time" value={j.timeOfDay} onChange={(e) => up({ timeOfDay: e.target.value })} aria-label="Time" className={field} />}
        </div>
        {j.mode === "atTime" && (
          <>
            <div className="grid grid-cols-7 gap-1 px-3 pb-3">
              {DAYS.map((d) => {
                const on = j.days.includes(d);
                return <button key={d} onClick={() => up({ days: on ? j.days.filter((x) => x !== d) : DAYS.filter((x) => x === d || j.days.includes(x)) })}
                  className={"h-9 min-w-0 rounded-full text-[13px] " + (on ? "text-white" : "bg-card text-text-secondary")} style={on ? { background: "var(--accent)" } : undefined}>{d.slice(0, 3)}</button>;
              })}
            </div>
            <Row label="Every" right={<span className="flex items-center gap-2 text-[15px] text-text-muted">
              <input value={String(j.everyWeeks ?? 1)} inputMode="numeric" aria-label="Weeks between runs"
                onChange={(e) => { const n = Math.max(1, Number(e.target.value.replace(/\D/g, "")) || 1); up({ everyWeeks: n, startDate: n > 1 && !j.startDate ? todayISO() : j.startDate }); }}
                className="h-9 w-14 rounded-[8px] border border-subtle bg-app text-center text-[16px] text-text-primary outline-none focus:border-[var(--accent)]" />{(j.everyWeeks ?? 1) > 1 ? "weeks" : "week"}</span>} />
            {(j.everyWeeks ?? 1) > 1 && <Row label="Starting" right={<input type="date" value={j.startDate || todayISO()} onChange={(e) => up({ startDate: e.target.value })} aria-label="Starting"
              className="h-9 rounded-[8px] border border-subtle bg-app px-2 text-[15px] text-text-primary outline-none" />} />}
          </>
        )}
      </Group>
      <Group title="Last run">
        {last ? <Row icon={statusIcon(last)} label={last.ok ? "Succeeded" : `Failed, exit ${last.exit_code}`} note={relTime(last.finished_at)} onClick={() => nav.push(<RunScreen r={last} />, j.name || "Run")} />
          : <p className="px-4 py-3 text-[14px] text-text-muted">Not run yet.</p>}
      </Group>
      <div className="mx-4 mt-6 flex flex-col gap-2">
        {j.target !== "vps" && <Button kind="primary" icon={running ? <Loader2 size={17} className="animate-spin" /> : <Play size={17} />} disabled={running || !j.command.trim()} onClick={runNow} className="w-full">Run now</Button>}
        <Button kind="danger" icon={<Trash2 size={17} />} onClick={() => setAsk(true)} className="w-full">Remove script</Button>
      </div>
      <AnimatePresence>
        {ask && (
          <Sheet title={`Remove ${j.name || "this script"}?`} onClose={() => setAsk(false)}>
            <p className="px-4 pb-3 text-[14px] leading-[1.5] text-text-secondary">{j.target === "vps" ? "Its schedule goes from this list and from the server's copy, so the VPS stops running it." : "Its schedule goes from this list, so it stops running."} Its past runs stay in the run log.</p>
            <div className="flex flex-col gap-2 px-4 pb-[max(16px,env(safe-area-inset-bottom))]">
              <Button kind="danger" onClick={() => { set(j.id, null); setAsk(false); nav.back(); }} className="w-full">Remove</Button>
              <Button onClick={() => setAsk(false)} className="w-full">Cancel</Button>
            </div>
          </Sheet>
        )}
      </AnimatePresence>
    </div>
  );
}

function Home() {
  const nav = useNav();
  const [list, setList] = useState<ScriptJob[] | null>(null);
  const [runs, setRuns] = useState<RunRecord[]>([]);
  const synced = useRef("");
  const known = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const load = () => readJobs().then((arr) => {
    synced.current = JSON.stringify(arr);
    arr.forEach((j) => known.current.add(j.id));
    setList(arr);
  }).catch((e) => { console.warn("[script-runner] jobs load failed", e); setList([]); });
  useEffect(() => { void load(); loadRunLog().then(setRuns).catch((e) => console.warn("[script-runner] run log load failed", e)); }, []);
  useEffect(() => {
    if (!list) return;
    const cur = JSON.stringify(list);
    if (cur === synced.current) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try {
        const disk = await readJobs();
        const onDisk = new Map(disk.map((j) => [j.id, j]));
        const mine = new Set(list.map((j) => j.id));
        const jobs = [
          ...list.map((j) => ({ ...j, lastRun: Math.max(j.lastRun ?? 0, onDisk.get(j.id)?.lastRun ?? 0) })),
          ...disk.filter((j) => !mine.has(j.id) && !known.current.has(j.id)),
        ];
        synced.current = cur;
        await configWrite("script-runner", JSON.stringify({ jobs }, null, 2));
      } catch (e) { console.warn("[script-runner] jobs save failed", e); toast("Could not save the scripts"); }
    }, 500);
  }, [list]);
  const set: Set = (id, j) => setList((l) => (l ?? []).flatMap((x) => (x.id !== id ? [x] : j ? [j] : [])));
  const newest = lastRunById(runs);
  const open = (j: ScriptJob) => nav.push(<JobScreen first={j} set={set} />, j.name || "New script");
  const add = () => { const j = { ...EMPTY, id: newId() }; known.current.add(j.id); setList((l) => [...(l ?? []), j]); open(j); };
  if (!list) return <p className="mx-5 mt-6 text-[14px] text-text-muted">Reading the scripts…</p>;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto pb-6">
        {list.length === 0
          ? <div className="mx-5 mt-6 flex items-start gap-3 text-[14px] leading-snug text-text-muted"><Clock size={19} className="mt-0.5 shrink-0" />No scripts yet. Add one to run a script or a command every few minutes, or at a time on the days you pick.</div>
          : <Group title="Scripts">
            {list.map((j) => (
              <Row key={j.id} icon={statusIcon(newest[j.id])} label={<span className="flex items-center gap-1.5">{j.name || "(unnamed)"}{j.target === "vps" && <Server size={13} className="text-text-muted" />}</span>}
                note={summary(j)} onClick={() => open(j)} right={<Switch on={j.enabled} set={(v: boolean) => set(j.id, { ...j, enabled: v })} label={`Run ${j.name} on its schedule`} />} />
            ))}
          </Group>}
        {runs.length > 0 && (
          <Group title="Recent runs">
            {runs.slice(0, 10).map((r, i) => <Row key={i} icon={statusIcon(r)} label={r.name || "(unnamed)"} note={relTime(r.finished_at)} onClick={() => nav.push(<RunScreen r={r} />, r.name || "Run")} />)}
          </Group>
        )}
      </div>
      <div className="shrink-0 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-2">
        <Button kind="primary" icon={<Plus size={18} />} onClick={add} className="w-full">New script</Button>
      </div>
    </div>
  );
}

export function Mobile() {
  return <div className="flex h-full min-h-0 flex-col bg-app text-text-primary"><Stack root={<Home />} /></div>;
}
