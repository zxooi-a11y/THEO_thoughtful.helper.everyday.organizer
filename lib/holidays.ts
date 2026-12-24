// Malaysian public holidays (national + Kuala Lumpur), 2026-2027.
// Source: the list the user supplied on 24 Dec 2026 (PublicHolidays.com.my, Kuala Lumpur, and the official 2027 schedule).
// Dates marked `moves` can still change when the government confirms them. Add or fix a row here and the calendar follows.

export type Holiday = { date: string; name: string; kind: "national" | "kl"; moves?: boolean };

export const HOLIDAYS: Holiday[] = [
  // 2026
  { date: "2026-01-01", name: "New Year's Day", kind: "kl" },
  { date: "2026-02-01", name: "Thaipusam", kind: "kl" },
  { date: "2026-02-01", name: "Federal Territory Day", kind: "kl" },
  { date: "2026-02-02", name: "Thaipusam (replacement)", kind: "kl" },
  { date: "2026-02-03", name: "Federal Territory Day (replacement)", kind: "kl" },
  { date: "2026-02-17", name: "Chinese New Year", kind: "national" },
  { date: "2026-02-18", name: "Chinese New Year (second day)", kind: "national" },
  { date: "2026-03-07", name: "Nuzul Al-Quran", kind: "kl" },
  { date: "2026-03-20", name: "Hari Raya Aidilfitri (additional holiday)", kind: "national" },
  { date: "2026-03-21", name: "Hari Raya Aidilfitri", kind: "national" },
  { date: "2026-03-22", name: "Hari Raya Aidilfitri (second day)", kind: "national" },
  { date: "2026-03-23", name: "Hari Raya Aidilfitri (replacement)", kind: "national" },
  { date: "2026-05-01", name: "Labour Day", kind: "national" },
  { date: "2026-05-27", name: "Hari Raya Haji", kind: "national" },
  { date: "2026-05-31", name: "Wesak Day", kind: "national" },
  { date: "2026-06-01", name: "Agong's Birthday", kind: "national" },
  { date: "2026-06-02", name: "Wesak Day (replacement)", kind: "national" },
  { date: "2026-06-17", name: "Awal Muharram", kind: "national" },
  { date: "2026-08-25", name: "Prophet Muhammad's Birthday", kind: "national" },
  { date: "2026-08-31", name: "Merdeka Day", kind: "national" },
  { date: "2026-09-16", name: "Malaysia Day", kind: "national" },
  { date: "2026-11-08", name: "Deepavali", kind: "national" },
  { date: "2026-11-09", name: "Deepavali (replacement)", kind: "national" },
  { date: "2026-12-25", name: "Christmas Day", kind: "national" },
  // 2027
  { date: "2027-01-01", name: "New Year's Day", kind: "kl" },
  { date: "2027-01-22", name: "Thaipusam", kind: "kl" },
  { date: "2027-02-01", name: "Federal Territory Day", kind: "kl" },
  { date: "2027-02-06", name: "Chinese New Year", kind: "national" },
  { date: "2027-02-07", name: "Chinese New Year (second day)", kind: "national" },
  { date: "2027-02-08", name: "Chinese New Year (replacement)", kind: "national" },
  { date: "2027-02-24", name: "Nuzul Al-Quran", kind: "kl" },
  { date: "2027-03-10", name: "Hari Raya Aidilfitri", kind: "national", moves: true },
  { date: "2027-03-11", name: "Hari Raya Aidilfitri (second day)", kind: "national", moves: true },
  { date: "2027-05-01", name: "Labour Day", kind: "national" },
  { date: "2027-05-17", name: "Hari Raya Haji", kind: "national", moves: true },
  { date: "2027-05-20", name: "Wesak Day", kind: "national" },
  { date: "2027-06-06", name: "Awal Muharram", kind: "national" },
  { date: "2027-06-07", name: "Agong's Birthday", kind: "national" },
  { date: "2027-06-08", name: "Awal Muharram (replacement)", kind: "national" },
  { date: "2027-08-15", name: "Prophet Muhammad's Birthday", kind: "national" },
  { date: "2027-08-16", name: "Prophet Muhammad's Birthday (replacement)", kind: "national" },
  { date: "2027-08-31", name: "Merdeka Day", kind: "national" },
  { date: "2027-09-16", name: "Malaysia Day", kind: "national" },
  { date: "2027-10-28", name: "Deepavali", kind: "national", moves: true },
  { date: "2027-12-25", name: "Christmas Day", kind: "national" },
];

const BY_DATE = new Map<string, Holiday[]>();
for (const h of HOLIDAYS) BY_DATE.set(h.date, [...(BY_DATE.get(h.date) ?? []), h]);

/** Holidays on a YYYY-MM-DD day (empty when it is an ordinary day). */
export function holidaysOn(date: string): Holiday[] {
  return BY_DATE.get(date) ?? [];
}

/** One line for a day: names joined with " · ", or "" for an ordinary day. */
export function holidayLabel(date: string): string {
  return holidaysOn(date).map((h) => h.name).join(" · ");
}
