"use client";
import { mapsUrl } from "@/lib/maps";
import { useCallback, useEffect, useMemo, useState } from "react";
import { addDays, startOfWeek, toDate } from "@/lib/brain/dates";
import { colorOf } from "@/lib/colors";
import { eventTheme, kindOf, timeRange, type LifeEvent } from "@/lib/events";
import { doneTasksOnDay, groupForDay, openTasksOnDay, sortForDay } from "@/lib/dayView";
import type { Project, Task } from "@/lib/types";
import BulkAdd from "@/components/BulkAdd";
import KpiCards, { type Stats } from "@/components/KpiCards";
import TaskDetail from "@/components/TaskDetail";
import TaskEditor from "@/components/TaskEditor";
import ProjectSelect from "@/components/ProjectSelect";
import { api, fmtDate, localToday, localTz, MONTH_LONG, relDue, WEEKDAY } from "@/components/client";
import { holidayLabel } from "@/lib/holidays";
import { BellIcon, CalendarIcon, ChevronL, ChevronR, PlusIcon, SearchIcon } from "@/components/Icons";

type View = "day" | "week" | "month";

function monthStart(iso: string) { return iso.slice(0, 8) + "01"; }
function shiftMonth(iso: string, n: number) {
  const d = toDate(monthStart(iso));
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1)).toISOString().slice(0, 10);
}

export default function CalendarPage() {
  const [today, setToday] = useState("");
  const [view, setView] = useState<View>("month");
  const [cursor, setCursor] = useState("");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [openTasks, setOpenTasks] = useState<Task[]>([]); // every unfinished task (for the Day view)
  const [events, setEvents] = useState<LifeEvent[]>([]);
  const [doing, setDoing] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [search, setSearch] = useState("");
  const [projectFilter, setProjectFilter] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [editing, setEditing] = useState<Task | null>(null);
  const [notice, setNotice] = useState("");
  const [adding, setAdding] = useState<{ date: string | null } | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [statsOpen, setStatsOpen] = useState(true);

  useEffect(() => { const t = localToday(); setToday(t); setCursor(t); }, []);

  // Analytics section: remembers open/closed on this device; on a phone it starts collapsed so the calendar gets the space.
  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem("theo:statsOpen"); } catch {}
    setStatsOpen(saved ? saved === "1" : window.matchMedia("(min-width: 861px)").matches);
  }, []);
  const toggleStats = () => setStatsOpen((o) => { try { localStorage.setItem("theo:statsOpen", o ? "0" : "1"); } catch {} return !o; });

  // Visible date range for the current view.
  const days = useMemo(() => {
    if (!cursor) return [] as string[];
    if (view === "day") return [cursor];
    if (view === "week") { const s = startOfWeek(cursor); return Array.from({ length: 7 }, (_, i) => addDays(s, i)); }
    const first = monthStart(cursor);
    const start = startOfWeek(first);
    const lastOfMonth = addDays(shiftMonth(cursor, 1), -1);
    const end = addDays(startOfWeek(lastOfMonth), 6);
    const out: string[] = [];
    for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
    return out;
  }, [cursor, view]);

  const load = useCallback(async () => {
    if (!days.length) return;
    try {
      const qs = new URLSearchParams({ from: days[0], to: days[days.length - 1] });
      if (search) qs.set("q", search);
      if (projectFilter) qs.set("project", projectFilter);
      const range = new URLSearchParams({ from: days[0], to: days[days.length - 1] });
      if (projectFilter) range.set("project", projectFilter);
      // The Day view lists everything still open, not just what is due that day
      const openQs = new URLSearchParams({ open: "1" });
      if (search) openQs.set("q", search);
      if (projectFilter) openQs.set("project", projectFilter);
      const [t, d, p, s, ev, open] = await Promise.all([
        api<Task[]>(`/api/tasks?${qs}`),
        api<Task[]>(`/api/tasks?status=doing`),
        api<Project[]>("/api/projects"),
        api<Stats>(`/api/stats?today=${today}&tz=${encodeURIComponent(localTz())}`),
        api<LifeEvent[]>(`/api/events?${range}`).catch(() => [] as LifeEvent[]),
        view === "day" ? api<Task[]>(`/api/tasks?${openQs}`) : Promise.resolve([] as Task[]),
      ]);
      setEvents(ev); setOpenTasks(open);
      setTasks(t); setDoing(d); setProjects(p); setStats(s); setError("");
    } catch (e) { setError((e as Error).message); }
  }, [days, search, projectFilter, today, view]);

  useEffect(() => { const id = setTimeout(load, search ? 250 : 0); return () => clearTimeout(id); }, [load, search]);

  const byDay = useMemo(() => {
    const m = new Map<string, Task[]>();
    for (const t of tasks) if (t.due_date) (m.get(t.due_date) ?? m.set(t.due_date, []).get(t.due_date)!).push(t);
    return m;
  }, [tasks]);
  // Day view: everything still open that belongs on this day, then what was finished on it
  // Day view sections (overdue / due that day / coming up / done) can be folded away; remembered on this device.
  const [folded, setFolded] = useState<Set<string>>(new Set());
  useEffect(() => { try { setFolded(new Set(JSON.parse(localStorage.getItem("theo:daySections") ?? "[]"))); } catch {} }, []);
  const toggleFold = (key: string) => setFolded((f) => {
    const n = new Set(f); if (n.has(key)) n.delete(key); else n.add(key);
    try { localStorage.setItem("theo:daySections", JSON.stringify([...n])); } catch {}
    return n;
  });

  // Right-hand column width (desktop): drag the divider to resize, double-click it to reset.
  const SIDE_DEFAULT = 340;
  const [sideW, setSideW] = useState(SIDE_DEFAULT);
  useEffect(() => { try { const w = Number(localStorage.getItem("theo:sideW")); if (w >= 280) setSideW(w); } catch {} }, []);
  const clampSide = (w: number) => Math.round(Math.min(Math.max(280, w), Math.min(760, window.innerWidth * 0.6)));
  const saveSide = (w: number) => { try { localStorage.setItem("theo:sideW", String(w)); } catch {} };
  function startResize(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    const startX = e.clientX, startW = sideW;
    let w = startW;
    const move = (ev: PointerEvent) => { w = clampSide(startW + (startX - ev.clientX)); setSideW(w); };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); document.body.classList.remove("resizing"); saveSide(w); };
    document.body.classList.add("resizing");
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  }
  function resizeKey(e: React.KeyboardEvent) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const w = clampSide(sideW + (e.key === "ArrowLeft" ? 24 : -24)); setSideW(w); saveSide(w);
  }

  const dayOpen = useMemo(() => (view === "day" && cursor ? sortForDay(openTasksOnDay(openTasks, cursor, today)) : []), [view, cursor, openTasks, today]);
  const daySections = useMemo(() => groupForDay(dayOpen, cursor, today), [dayOpen, cursor, today]);
  const dayDone = useMemo(() => (view === "day" && cursor ? doneTasksOnDay(tasks, cursor) : []), [view, cursor, tasks]);

  async function toggleDone(t: Task) {
    // Tick it off: it files itself under today, the day it was finished (un-ticking restores its due date)
    await api(`/api/tasks/${t.id}`, { method: "PATCH", body: { status: t.status === "done" ? "todo" : "done" } }).catch((e) => setError(e.message));
    load();
  }

  const eventsByDay = useMemo(() => {
    const m = new Map<string, LifeEvent[]>();
    for (const e of events) {
      for (let d = e.start_date; d <= (e.end_date ?? e.start_date); d = addDays(d, 1)) (m.get(d) ?? m.set(d, []).get(d)!).push(e);
    }
    return m;
  }, [events]);
  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const selected = useMemo(() => {
    const all = [...tasks, ...doing, ...openTasks];
    return all.find((t) => t.id === selectedId)
      ?? doing[0]
      ?? tasks.filter((t) => t.status !== "done" && t.due_date && t.due_date >= today).sort((a, b) => a.due_date!.localeCompare(b.due_date!))[0]
      ?? sortForDay(openTasks)[0]   // Day view: the most pressing open task, even if it is due outside the visible range
      ?? null;
  }, [tasks, doing, openTasks, selectedId, today]);

  function onTaskChange(t: Task | null) {
    if (!t) { setSelectedId(null); load(); return; }
    setTasks((ts) => ts.map((x) => (x.id === t.id ? t : x)));
    setSelectedId(t.id);
    load();
  }

  async function moveTask(id: number, date: string) {
    setTasks((ts) => ts.map((x) => (x.id === id ? { ...x, due_date: date } : x)));
    await api(`/api/tasks/${id}`, { method: "PATCH", body: { due_date: date } }).catch((e) => setError(e.message));
    load();
  }

  function step(n: number) {
    if (view === "month") setCursor(shiftMonth(cursor, n));
    else setCursor(addDays(cursor, n * (view === "week" ? 7 : 1)));
  }

  if (!cursor) return null;
  const [cy, cm] = cursor.split("-").map(Number);
  const heading = view === "month" ? `${MONTH_LONG[cm - 1]} ${cy}` : view === "week" ? `Week of ${fmtDate(days[0])}` : fmtDate(cursor, true);
  const maxChips = view === "month" ? 2 : 99;

  const eventChip = (e: LifeEvent) => {
    const k = { ...kindOf(e.kind), ...eventTheme(e.kind, projectById.get(e.project_id ?? -1)) };
    return (
      <a key={`e${e.id}`} href={`/events?open=${e.id}`} className="chip ev-chip" style={{ background: k.pill, color: k.accent }} title={`${k.label}: ${e.title}`}
        onClick={(x) => x.stopPropagation()}>★ {e.title}</a>
    );
  };

  // Select a task. On a phone the details panel is far below the calendar, so a tap opens the editor instead.
  const isPhone = () => typeof window !== "undefined" && window.matchMedia("(max-width: 860px)").matches;
  const openTask = (t: Task) => { setSelectedId(t.id); if (isPhone()) setEditing(t); };
  const showPanel = (id: number) => {
    setSelectedId(id);
    if (isPhone()) setTimeout(() => document.getElementById("task-panel")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };

  // One row in the Day view: tick box, project, title, and when it is due
  const dayItem = (t: Task) => {
    const p = projectById.get(t.project_id ?? -1); const c = colorOf(p?.color);
    const steps = t.steps.filter((s) => s.done).length;
    const finished = t.status === "done";
    const late = !finished && !!t.due_date && t.due_date < today;
    const due = finished
      ? (t.original_due && t.original_due !== t.due_date ? `Was due ${fmtDate(t.original_due)}` : "Done")
      : t.due_date ? `${relDue(t.due_date, today)} · ${fmtDate(t.due_date)}` : "No due date";
    return (
      <div key={t.id} className={`day-item${finished ? " is-done" : ""}`} onClick={() => openTask(t)} onDoubleClick={() => setEditing(t)}>
        <input type="checkbox" className="check" checked={finished} aria-label={finished ? "Mark as not done" : "Mark as done"}
          onClick={(e) => e.stopPropagation()} onChange={() => toggleDone(t)} />
        <span className="chip" style={{ background: c.bg, color: c.fg }}>{p?.name ?? "Inbox"}</span>
        <div className="grow">
          <div style={{ fontWeight: 700, textDecoration: finished ? "line-through" : "none" }}>{t.title}</div>
          <div className="muted small">{[t.estimate, t.steps.length ? `${steps}/${t.steps.length} steps` : "", t.start_date && t.start_date > today ? `starts ${fmtDate(t.start_date)}` : ""].filter(Boolean).join(" · ") || " "}</div>
        </div>
        <span className={`due-badge${late ? " late" : ""}`}>{due}</span>
      </div>
    );
  };

  const chip = (t: Task) => {
    const c = colorOf(projectById.get(t.project_id ?? -1)?.color);
    return (
      <button key={t.id} draggable className={`chip ${t.status === "done" ? "done" : ""} ${selected?.id === t.id ? "sel" : ""}`}
        style={{ background: c.bg, color: c.fg }} title={t.title}
        onDragStart={(e) => e.dataTransfer.setData("text/plain", String(t.id))}
        onClick={(e) => { e.stopPropagation(); openTask(t); }}
        onDoubleClick={(e) => { e.stopPropagation(); setEditing(t); }}>
        {t.priority === 1 && "! "}{t.title}
      </button>
    );
  };

  return (
    <>
      <div className="page-head">
        <h1>Task calendar</h1>
        <button className="icon-btn" title={`${stats?.kpi.overdue ?? 0} overdue`} onClick={() => setCursor(today)}><BellIcon size={24} /></button>
      </div>

      <div className="search">
        <SearchIcon />
        <input placeholder="Task search" value={search} onChange={(e) => setSearch(e.target.value)} />
        <ProjectSelect className="bare" projects={projects} allowCreate={false} emptyLabel="By topic name"
          value={projectFilter ? Number(projectFilter) : null} onChange={(id) => setProjectFilter(id == null ? "" : String(id))} title="Filter by project" />
      </div>

      {error && <div className="err" style={{ marginBottom: 20 }}>{error}</div>}
      {notice && <div className="hint-banner" role="status" style={{ marginBottom: 20 }}>✓ {notice} <a href="/events" style={{ fontWeight: 700, textDecoration: "underline" }}>Open Events</a></div>}

      <div className="cal-layout" style={{ "--side-w": `${sideW}px` } as React.CSSProperties}>
        <section>
          <button type="button" className="stats-toggle" onClick={toggleStats} aria-expanded={statsOpen} aria-controls="stats-body">
            <span>
              <h2>Life performance analytics</h2>
              <span className="muted small stats-sub">How you&apos;re keeping up with everything on your plate</span>
            </span>
            <span className="stats-chev" aria-hidden>{statsOpen ? "Hide" : "Show"} <i className={statsOpen ? "open" : ""} /></span>
          </button>
          {statsOpen && <div id="stats-body"><KpiCards stats={stats} /></div>}

          <div className="cal-head">
            <h2 style={{ fontSize: 18 }}>{heading}</h2>
            <div className="row wrap">
              <div className="seg">
                {(["day", "week", "month"] as View[]).map((v) => (
                  <button key={v} className={view === v ? "on" : ""} onClick={() => setView(v)}>{v[0].toUpperCase() + v.slice(1)}</button>
                ))}
              </div>
              <div className="range">
                <button onClick={() => step(-1)} aria-label="Previous"><ChevronL /></button>
                <CalendarIcon size={14} />
                <button onClick={() => setCursor(today)}>{fmtDate(days[0], true)} – {fmtDate(days[days.length - 1], true)}</button>
                <button onClick={() => step(1)} aria-label="Next"><ChevronR /></button>
              </div>
            </div>
          </div>

          {view === "day" ? (
            <div className="day-list">
              {holidayLabel(cursor) && <div className="holiday-banner">🇲🇾 {holidayLabel(cursor)} · public holiday</div>}
              {(eventsByDay.get(cursor) ?? []).map((e) => {
                const k = { ...kindOf(e.kind), ...eventTheme(e.kind, projectById.get(e.project_id ?? -1)) };
                return (
                  <a key={e.id} href={`/events?open=${e.id}`} className="day-item" style={{ background: k.panel }}>
                    <span className="chip" style={{ background: k.pill, color: k.accent }}>★ {k.label}</span>
                    <div className="grow">
                      <div style={{ fontWeight: 700 }}>{e.title}</div>
                      <div className="muted small">
                        {timeRange(e) || (e.location ? "" : "All day")}{timeRange(e) && e.location ? " · " : ""}
                        {e.location && <button type="button" className="maps-link" title="Open in Google Maps"
                          onClick={(x) => { x.preventDefault(); x.stopPropagation(); window.open(mapsUrl(e.location)!, "_blank", "noopener,noreferrer"); }}>📍 {e.location}</button>}
                      </div>
                    </div>
                  </a>
                );
              })}
              {cursor >= today && <div className="muted small day-note">Everything you haven&apos;t finished is here, including tasks due later. Tick one off and it moves to the day you finished it.</div>}
              {dayOpen.length === 0 && dayDone.length === 0 && (eventsByDay.get(cursor) ?? []).length === 0 && <div className="empty">All clear for {cursor === today ? "today" : fmtDate(cursor)}. Enjoy it, or add something.</div>}
              {daySections.map((s) => (
                <div key={s.key} className="day-section" data-section={s.key}>
                  <button type="button" className={`day-group${s.key === "overdue" ? " late" : ""}`} aria-expanded={!folded.has(s.key)} onClick={() => toggleFold(s.key)}>
                    <i className={folded.has(s.key) ? "" : "open"} aria-hidden /> {s.label} · {s.tasks.length}
                  </button>
                  {!folded.has(s.key) && s.tasks.map((t) => dayItem(t))}
                </div>
              ))}
              {dayDone.length > 0 && (
                <div className="day-section" data-section="done">
                  <button type="button" className="day-group" aria-expanded={!folded.has("done")} onClick={() => toggleFold("done")}>
                    <i className={folded.has("done") ? "" : "open"} aria-hidden /> Done {cursor === today ? "today" : "this day"} · {dayDone.length}
                  </button>
                  {!folded.has("done") && dayDone.map((t) => dayItem(t))}
                </div>
              )}
            </div>
          ) : (
            <div className={`grid ${view}`}>
              {days.map((d) => {
                const list = byDay.get(d) ?? [];
                const out = view === "month" && d.slice(0, 7) !== cursor.slice(0, 7);
                const show = expanded === d ? list : list.slice(0, maxChips);
                return (
                  <div key={d} className={`cell ${out ? "out" : ""} ${d === today ? "today" : ""} ${dragOver === d ? "drop" : ""} ${holidayLabel(d) ? "holiday" : ""}`}
                    title={holidayLabel(d) || undefined}
                    onDragOver={(e) => { e.preventDefault(); setDragOver(d); }}
                    onDragLeave={() => setDragOver(null)}
                    onDrop={(e) => { e.preventDefault(); setDragOver(null); const id = Number(e.dataTransfer.getData("text/plain")); if (id) moveTask(id, d); }}>
                    <div className="dhead"><span>{WEEKDAY[(toDate(d).getUTCDay() + 6) % 7]}</span><b>{d.slice(8)}</b></div>
                    {holidayLabel(d) && <div className="holiday-name">{holidayLabel(d)}</div>}
                    {(eventsByDay.get(d) ?? []).map(eventChip)}
                    {show.map(chip)}
                    {list.length > show.length && <button className="more" onClick={() => setExpanded(d)}>+{list.length - show.length}</button>}
                    <button className="add-here" title="Add a task or event on this day" onClick={() => setAdding({ date: d })}>+</button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <aside className="side-col">
          <div className="side-resizer" role="separator" aria-orientation="vertical" aria-label="Resize the side column" tabIndex={0} title="Drag to resize · double-click to reset"
            onPointerDown={startResize} onKeyDown={resizeKey} onDoubleClick={() => { setSideW(SIDE_DEFAULT); saveSide(SIDE_DEFAULT); }} />
          <div className="soft-card">
            <h2>At work</h2>
            {doing.length === 0 && <div className="muted small" style={{ marginTop: 12 }}>Nothing in progress. Pick a task and hit “Accept the task”.</div>}
            {doing.map((t) => {
              const c = colorOf(projectById.get(t.project_id ?? -1)?.color);
              return (
                <div key={t.id} className="atwork-item" onClick={() => showPanel(t.id)}>
                  <span className="chip" style={{ background: c.bg, color: c.fg, maxWidth: 210 }}>{t.title}</span>
                  <span className="muted small">{t.estimate || relDue(t.due_date, today)}</span>
                </div>
              );
            })}
          </div>
          {selected ? (
            <TaskDetail task={selected} projects={projects} today={today} onChange={onTaskChange} onEdit={() => setEditing(selected)} />
          ) : (
            <div className="soft-card empty">
              <p>No tasks yet.</p>
              <button className="btn primary" onClick={() => setAdding({ date: null })}>Add your first entries</button>
            </div>
          )}
        </aside>
      </div>

      <button className="fab" onClick={() => setAdding({ date: null })}><PlusIcon size={18} /> Add</button>

      {editing && (
        <TaskEditor key={editing.id} task={editing} projects={projects} today={today}
          onClose={() => setEditing(null)} onSaved={(t) => { setEditing(null); onTaskChange(t); }}
          onConverted={() => setNotice("Converted to an event. Find it on the Events page.")} />
      )}

      {adding && (
        <BulkAdd projects={projects} today={today} defaultDate={adding.date}
          onClose={() => setAdding(null)} onSaved={() => { setAdding(null); load(); }} />
      )}
    </>
  );
}
