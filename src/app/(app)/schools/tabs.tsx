import Link from "next/link";

export function SchoolsTabs({ active }: { active: "table" | "map" }) {
  const tab = (href: string, label: string, on: boolean) => (
    <Link
      href={href}
      className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${on ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"}`}
    >
      {label}
    </Link>
  );
  return (
    <div className="inline-flex gap-1 rounded-xl border border-line bg-paper p-1">
      {tab("/schools", "Table", active === "table")}
      {tab("/schools/map", "Visual", active === "map")}
    </div>
  );
}

/** Square school mark: the stored icon/logo, else the first letter. */
export function SchoolMark({ id, name, image, size = 36 }: { id: string; name: string; image: "icon" | "logo" | null; size?: number }) {
  if (!image) {
    return (
      <span
        className="flex shrink-0 items-center justify-center rounded-lg bg-paper font-display text-muted"
        style={{ width: size, height: size }}
      >
        {name.replace(/^the\s+/i, "").charAt(0)}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- served by our own route; next/image adds nothing here
    <img
      src={`/schools/${id}/image?kind=${image}`}
      alt=""
      width={size}
      height={size}
      className="shrink-0 rounded-lg bg-white object-contain p-0.5"
      style={{ width: size, height: size }}
    />
  );
}
