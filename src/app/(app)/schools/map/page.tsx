import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { loadSchoolRows } from "@/lib/school-data";
import { STATUS_LABELS } from "@/lib/schools";
import { SCHOOL_STATUSES } from "@/db/enums";
import { Card } from "@/components/ui";
import { SchoolsTabs } from "../tabs";
import { STATUS_COLOR, UsMap } from "./us-map";
import { PageHeader } from "@/components/brand";

export const metadata = { title: "Schools map · Keep Your Kidneys" };

export default async function SchoolsMapPage() {
  const user = await requireUser();
  const rows = await loadSchoolRows(user.householdId, user);
  const unplaced = rows.filter((r) => r.latitude == null || r.longitude == null);
  const used = SCHOOL_STATUSES.filter((s) => rows.some((r) => r.status === s));

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="The list" title="Schools" lede="Where everything is. Click a school to open it." aside={<SchoolsTabs active="map" />} />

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
