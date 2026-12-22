/** "Tue, Dec 22, 4:05 PM" in the family's time zone (Central, like the reminders). */
export function when(d: Date): string {
  return d.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" });
}
