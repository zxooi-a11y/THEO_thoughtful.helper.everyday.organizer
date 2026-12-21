import { listEvents } from "@/lib/eventsRepo";
import { listProjects } from "@/lib/repo";
import { handle, ok, todayFrom } from "@/lib/http";
import { widgetEvents } from "@/lib/widgetFeed";

export const dynamic = "force-dynamic";

/**
 * Read-only feed for the iPhone widget. It is NOT behind the passcode (a widget can't sign in),
 * so it only carries the bare minimum: title, dates, times and colours. Delete this file to switch it off.
 */
export const GET = handle(async (req: Request) => {
  const today = todayFrom(new URL(req.url).searchParams.get("today"));
  const [events, projects] = await Promise.all([listEvents({ from: today }), listProjects()]);
  const res = ok({ events: widgetEvents(events, projects, today) });
  res.headers.set("cache-control", "no-store");
  return res;
});
