import Link from "next/link";
import { geoAlbersUsa, geoPath } from "d3-geo";
import { feature, mesh } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import statesTopo from "us-atlas/states-albers-10m.json";
import type { SchoolStatus } from "@/db/enums";
import type { SchoolRow } from "@/lib/school-data";
import { STATUS_LABELS } from "@/lib/schools";

// us-atlas's states-albers-10m is already projected for a 975x610 canvas with
// geoAlbersUsa().scale(1300).translate([487.5, 305]), so the same projection places schools.
const W = 975;
const H = 610;
const topo = statesTopo as unknown as Topology<{ states: GeometryCollection; nation: GeometryCollection }>;
const path = geoPath();
const statesGeo = feature(topo, topo.objects.states);
const borders = path(mesh(topo, topo.objects.states, (a, b) => a !== b)) ?? "";
const nation = path(mesh(topo, topo.objects.nation)) ?? "";
const project = geoAlbersUsa().scale(1300).translate([W / 2, H / 2]);

export const STATUS_COLOR: Record<SchoolStatus, string> = {
  considering: "var(--muted)",
  applying: "var(--accent)",
  applied: "var(--accent)",
  admitted: "var(--good)",
  committed: "var(--good)",
  waitlisted: "var(--accent)",
  denied: "var(--danger)",
};

type Placed = SchoolRow & { x: number; y: number; labelRight: boolean; labelDy: number };

function place(rows: SchoolRow[]): Placed[] {
  const out: Placed[] = [];
  for (const r of rows) {
    if (r.latitude == null || r.longitude == null) continue;
    const p = project([r.longitude, r.latitude]);
    if (!p) continue;
    const [x, y] = p;
    // nudge labels apart when schools sit close together (e.g. two in one city)
    const near = out.filter((o) => Math.abs(o.x - x) < 120 && Math.abs(o.y - y) < 22);
    const labelRight = x < W - 200;
    out.push({ ...r, x, y, labelRight, labelDy: near.length ? (near.length % 2 ? 18 : -18) * Math.ceil(near.length / 2) : 0 });
  }
  return out;
}

export function UsMap({ rows }: { rows: SchoolRow[] }) {
  const pts = place(rows);
  const R = 15;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Map of the schools">
      <g>
        {statesGeo.features.map((f, i) => (
          <path key={i} d={path(f) ?? ""} className="fill-paper" />
        ))}
        <path d={borders} fill="none" className="stroke-line" strokeWidth={1} />
        <path d={nation} fill="none" className="stroke-line" strokeWidth={1.5} />
      </g>
      <defs>
        <clipPath id="dot">
          <circle r={R - 2} />
        </clipPath>
      </defs>
      {pts.map((p) => (
        <Link key={p.id} href={`/schools/${p.id}`}>
          <g transform={`translate(${p.x},${p.y})`} className="cursor-pointer">
            <title>{`${p.name} · ${[p.city, p.state].filter(Boolean).join(", ")} · ${STATUS_LABELS[p.status]}`}</title>
            <circle r={R + 1} fill={STATUS_COLOR[p.status]} />
            <circle r={R - 2} fill="white" />
            {p.image ? (
              <image
                href={`/schools/${p.id}/image?kind=${p.image}`}
                x={-(R - 2)}
                y={-(R - 2)}
                width={(R - 2) * 2}
                height={(R - 2) * 2}
                clipPath="url(#dot)"
                preserveAspectRatio="xMidYMid meet"
              />
            ) : (
              <text textAnchor="middle" dy="0.35em" fontSize={13} fill="#333">
                {p.name.replace(/^the\s+/i, "").charAt(0)}
              </text>
            )}
            <text
              x={p.labelRight ? R + 6 : -(R + 6)}
              y={p.labelDy}
              dy="0.35em"
              textAnchor={p.labelRight ? "start" : "end"}
              fontSize={14}
              fontWeight={600}
              className="fill-ink"
              paintOrder="stroke"
              stroke="var(--surface)"
              strokeWidth={4}
              strokeLinejoin="round"
            >
              {p.name.replace(/^The\s+/, "").replace(/\s*\(.*\)$/, "")}
            </text>
          </g>
        </Link>
      ))}
    </svg>
  );
}
