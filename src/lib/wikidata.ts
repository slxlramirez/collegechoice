import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

// Facts and a logo for a school from Wikipedia/Wikidata, without any API key:
// official website (P856), coordinates (P625), IPEDS id (P1771), logo (P154) or seal (P158).
// Wikimedia asks automated clients to identify themselves; we use the app's name and URL.

const UA = "CollegeChoice/1.0 (https://collegechoice.orangepulley.com)";
const MAX_IMAGE_BYTES = 1_000_000;
const IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
]);

export type WikidataSchool = {
  qid: string;
  title: string;
  description: string;
  website: string | null;
  latitude: number | null;
  longitude: number | null;
  ipedsId: string | null;
  logoFile: string | null;
  sealFile: string | null;
  city: string | null;
  state: string | null; // two-letter code
};

const STATE_CODES: Record<string, string> = {
  Alabama: "AL",
  Alaska: "AK",
  Arizona: "AZ",
  Arkansas: "AR",
  California: "CA",
  Colorado: "CO",
  Connecticut: "CT",
  Delaware: "DE",
  Florida: "FL",
  Georgia: "GA",
  Hawaii: "HI",
  Idaho: "ID",
  Illinois: "IL",
  Indiana: "IN",
  Iowa: "IA",
  Kansas: "KS",
  Kentucky: "KY",
  Louisiana: "LA",
  Maine: "ME",
  Maryland: "MD",
  Massachusetts: "MA",
  Michigan: "MI",
  Minnesota: "MN",
  Mississippi: "MS",
  Missouri: "MO",
  Montana: "MT",
  Nebraska: "NE",
  Nevada: "NV",
  "New Hampshire": "NH",
  "New Jersey": "NJ",
  "New Mexico": "NM",
  "New York": "NY",
  "North Carolina": "NC",
  "North Dakota": "ND",
  Ohio: "OH",
  Oklahoma: "OK",
  Oregon: "OR",
  Pennsylvania: "PA",
  "Rhode Island": "RI",
  "South Carolina": "SC",
  "South Dakota": "SD",
  Tennessee: "TN",
  Texas: "TX",
  Utah: "UT",
  Vermont: "VT",
  Virginia: "VA",
  Washington: "WA",
  "West Virginia": "WV",
  Wisconsin: "WI",
  Wyoming: "WY",
  "District of Columbia": "DC",
  "Washington, D.C.": "DC",
  "Puerto Rico": "PR",
};
const US_STATE = "Q35657";

type Entity = {
  claims: Claims;
  labels?: { en?: { value: string } };
  descriptions?: { en?: { value: string } };
};

async function getEntities(ids: string[]): Promise<Record<string, Entity>> {
  const data = await getJson<{ entities: Record<string, Entity> }>(
    `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids.join("|")}&props=claims|labels|descriptions&languages=en&format=json`,
  );
  return data.entities;
}

/** City and state from "located in" (P131), walking up until a U.S. state turns up. */
async function cityAndState(
  claims: Claims,
): Promise<{ city: string | null; state: string | null }> {
  let city: string | null = null;
  let next = (claims.P131 ?? [])
    .map(
      (c) => (c.mainsnak.datavalue?.value as { id?: string } | undefined)?.id,
    )
    .filter(Boolean) as string[];
  for (let depth = 0; depth < 4 && next.length; depth++) {
    const ents = await getEntities(next.slice(0, 3));
    const up: string[] = [];
    for (const e of Object.values(ents)) {
      const label = e.labels?.en?.value ?? "";
      const kinds = (e.claims.P31 ?? []).map(
        (c) => (c.mainsnak.datavalue?.value as { id?: string } | undefined)?.id,
      );
      if (kinds.includes(US_STATE) && STATE_CODES[label])
        return { city, state: STATE_CODES[label] };
      if (!city && depth === 0 && label) city = label.replace(/,.*$/, "");
      for (const c of e.claims.P131 ?? []) {
        const id = (c.mainsnak.datavalue?.value as { id?: string } | undefined)
          ?.id;
        if (id) up.push(id);
      }
    }
    next = up;
  }
  return { city, state: null };
}

// Websites are typed in by family members, so fetches of them must never reach this server's own
// services (other apps listen on localhost here) or private networks. Every hop is checked.
function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v.startsWith("::ffff:")) return isPrivateAddress(v.slice(7));
    return (
      v === "::1" ||
      v === "::" ||
      v.startsWith("fc") ||
      v.startsWith("fd") ||
      v.startsWith("fe80")
    );
  }
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    a >= 224
  );
}

async function assertPublic(url: URL): Promise<void> {
  if (url.protocol !== "https:" && url.protocol !== "http:")
    throw new Error("not http(s)");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addrs = isIP(host)
    ? [{ address: host }]
    : await lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivateAddress(a.address)))
    throw new Error("not a public address");
}

/** fetch() for outside URLs: public addresses only, redirects followed by hand (max 4) and each checked. */
async function safeFetch(
  input: string | URL,
  headers: Record<string, string>,
): Promise<Response> {
  let url = new URL(input);
  for (let hop = 0; hop < 5; hop++) {
    await assertPublic(url);
    const res = await fetch(url, {
      headers: { "User-Agent": UA, ...headers },
      redirect: "manual",
      signal: AbortSignal.timeout(15_000),
    });
    const loc = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && loc) {
      url = new URL(loc, url);
      continue;
    }
    return res;
  }
  throw new Error("too many redirects");
}

async function getJson<T>(url: string): Promise<T> {
  const res = await safeFetch(url, { Accept: "application/json" });
  if (!res.ok) throw new Error(`${res.status} from ${new URL(url).host}`);
  return (await res.json()) as T;
}

type Claims = Record<
  string,
  { mainsnak: { datavalue?: { value: unknown } } }[]
>;

function claim<T>(claims: Claims, prop: string): T | null {
  const v = claims[prop]?.[0]?.mainsnak?.datavalue?.value;
  return (v as T) ?? null;
}

const LOOKS_LIKE_SCHOOL =
  /universit|college|institute|school|academy|polytechnic/i;

/** Finds the school on Wikipedia, then reads its Wikidata entry. Null if nothing school-like matches. */
export async function lookupSchool(
  name: string,
): Promise<WikidataSchool | null> {
  const q = name.replace(/\s*\([^)]*\)\s*/g, " ").trim(); // "UTSA (…)" -> plain name
  const search = await getJson<{ query: { search: { title: string }[] } }>(
    `https://en.wikipedia.org/w/api.php?action=query&list=search&srlimit=3&format=json&srsearch=${encodeURIComponent(q)}`,
  );
  for (const { title } of search.query.search) {
    const pages = await getJson<{
      query: {
        pages: Record<string, { pageprops?: { wikibase_item?: string } }>;
      };
    }>(
      `https://en.wikipedia.org/w/api.php?action=query&prop=pageprops&ppprop=wikibase_item&redirects=1&format=json&titles=${encodeURIComponent(title)}`,
    );
    const qid = Object.values(pages.query.pages)[0]?.pageprops?.wikibase_item;
    if (!qid) continue;
    const e = (await getEntities([qid]))[qid];
    if (!e) continue;
    const description = e.descriptions?.en?.value ?? "";
    // must be a school, not e.g. a person or a city of the same name
    if (!LOOKS_LIKE_SCHOOL.test(description) && !LOOKS_LIKE_SCHOOL.test(title))
      continue;
    const coord = claim<{ latitude: number; longitude: number }>(
      e.claims,
      "P625",
    );
    const place = await cityAndState(e.claims).catch(() => ({
      city: null,
      state: null,
    }));
    return {
      ...place,
      qid,
      title,
      description,
      website: claim<string>(e.claims, "P856"),
      latitude: coord?.latitude ?? null,
      longitude: coord?.longitude ?? null,
      ipedsId: claim<string>(e.claims, "P1771"),
      logoFile: claim<string>(e.claims, "P154"),
      sealFile: claim<string>(e.claims, "P158"),
    };
  }
  return null;
}

export type Image = { contentType: string; data: Buffer; sourceUrl: string };

/** Downloads an image (PNG/JPEG/GIF/WebP only, at most 1 MB). SVGs are never stored. */
export async function downloadImage(url: string): Promise<Image | null> {
  try {
    const res = await safeFetch(url, {});
    if (!res.ok) return null;
    const type = (res.headers.get("content-type") ?? "")
      .split(";")[0]
      .trim()
      .toLowerCase();
    if (!IMAGE_TYPES.has(type)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0 || buf.length > MAX_IMAGE_BYTES) return null;
    return { contentType: type, data: buf, sourceUrl: url };
  } catch {
    return null;
  }
}

/** A Commons file rendered as a PNG/JPEG at the given width (SVG logos come back rasterized). */
export function commonsFileUrl(file: string, width = 320): string {
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file.replace(/ /g, "_"))}?width=${width}`;
}

/** The site's square icon: apple-touch-icon or the largest <link rel=icon>, else /apple-touch-icon.png. */
export async function fetchSiteIcon(website: string): Promise<Image | null> {
  let base: URL;
  try {
    base = new URL(website);
  } catch {
    return null;
  }
  const candidates: { href: string; size: number }[] = [];
  try {
    const res = await safeFetch(base, { Accept: "text/html" });
    if (res.ok) {
      const html = (await res.text()).slice(0, 300_000);
      for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
        const tag = m[0];
        const rel = /\brel=["']?([^"'>]+)/i.exec(tag)?.[1]?.toLowerCase() ?? "";
        if (!/(apple-touch-icon|icon)/.test(rel)) continue;
        const href = /\bhref=["']?([^"'\s>]+)/i.exec(tag)?.[1];
        if (!href || href.endsWith(".svg") || href.startsWith("data:"))
          continue;
        const size = Number(
          /\bsizes=["']?(\d+)x\d+/i.exec(tag)?.[1] ??
            (rel.includes("apple") ? 180 : 32),
        );
        candidates.push({
          href: new URL(href, res.url || base).toString(),
          size,
        });
      }
    }
  } catch {
    // fall through to the conventional path
  }
  candidates.sort((a, b) => b.size - a.size);
  candidates.push({
    href: new URL("/apple-touch-icon.png", base).toString(),
    size: 180,
  });
  for (const c of candidates.filter((c) => c.size >= 64)) {
    const img = await downloadImage(c.href);
    if (img) return img;
  }
  return null;
}
