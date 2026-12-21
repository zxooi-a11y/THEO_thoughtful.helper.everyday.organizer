// What the iPhone widget is allowed to see: upcoming events, and nothing but the bare minimum.
// No notes, location, link or files. Pure, so it is easy to test.
import { colorOf } from "./colors.ts";
import { kindOf, type LifeEvent } from "./events.ts";

export type WidgetEvent = {
  id: number;
  title: string;
  start: string;          // YYYY-MM-DD
  end: string;            // YYYY-MM-DD (same as start for one day)
  startTime: string;      // "HH:MM" or ""
  endTime: string;        // "HH:MM" or ""
  bg: string;             // soft tint of the project (or type) colour, for the date block
  fg: string;             // readable ink on that tint
};

/** Events that are happening now or still to come, soonest first. */
export function widgetEvents(events: LifeEvent[], projects: { id: number; color: string }[], today: string, limit = 8): WidgetEvent[] {
  const color = new Map(projects.map((p) => [p.id, p.color]));
  return events
    .filter((e) => (e.end_date ?? e.start_date) >= today)
    .sort((a, b) => a.start_date.localeCompare(b.start_date) || (a.start_time ?? "").localeCompare(b.start_time ?? "") || a.id - b.id)
    .slice(0, limit)
    .map((e) => {
      const key = e.project_id != null ? color.get(e.project_id) : undefined;
      const k = kindOf(e.kind);
      const c = key ? colorOf(key) : { bg: k.panel, fg: k.accent };
      return {
        id: e.id,
        title: e.title.slice(0, 80),
        start: e.start_date,
        end: e.end_date && e.end_date > e.start_date ? e.end_date : e.start_date,
        startTime: e.start_time ?? "",
        endTime: e.end_time ?? "",
        bg: c.bg,
        fg: c.fg,
      };
    });
}
