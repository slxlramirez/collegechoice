import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { loadSchoolRows } from "@/lib/school-data";
import { STATUS_LABELS } from "@/lib/schools";
import { SCHOOL_STATUSES } from "@/db/enums";
import { Card } from "@/components/ui";
import { SchoolsTabs } from "../tabs";
import { STATUS_COLOR, UsMap } from "./us-map";

export const metadata = { title: "Schools map · College Choice" };

export default async function SchoolsMapPage() {
  const user = await requireUser();
  const rows = await loadSchoolRows(user.householdId, user);
  const unplaced = rows.filter((r) => r.latitude == null || r.longitude == null);
  const used = SCHOOL_STATUSES.filter((s) => rows.some((r) => r.status === s));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl">Schools</h1>
          <p className="mt-1 text-muted">Where everything is. Click a school to open it.</p>
        </div>
        <SchoolsTabs active="map" />
      </div>

      <Card padded={false} className="p-2 sm:p-4">
        <UsMap rows={rows} />
      </Card>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted">
        {used.map((s) => (
          <span key={s} className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full" style={{ background: STATUS_COLOR[s] }} />
            {STATUS_LABELS[s]}
          </span>
        ))}
        {unplaced.length > 0 && (
          <span>
            Not on the map yet (still being looked up):{" "}
            {unplaced.map((r, i) => (
              <span key={r.id}>
                {i > 0 && ", "}
                <Link href={`/schools/${r.id}`} className="text-brand hover:underline">
                  {r.name}
                </Link>
              </span>
            ))}
          </span>
        )}
      </div>
    </div>
  );
}
