// Turn a list of Astra posts into data/sites.json.
//
//   bun scripts/import-flowith.ts <astra-sites.json>
//
// The input is the list made from flowith-ai/awesome-gpt-6.3-astra (CC0), one object per live link:
// url, title, category, views, likes, post, author, posted, what, is_website.
// Cover pictures are left out on purpose: they belong to the people who posted them.

import { readFileSync, writeFileSync } from "node:fs";

type In = {
  url: string;
  title: string;
  category: string;
  views: number;
  likes: number;
  post: string;
  author: string;
  posted: string;
  what: string;
  is_website: boolean;
};

const src = process.argv[2];
if (!src) {
  console.error("usage: bun scripts/import-flowith.ts <astra-sites.json>");
  process.exit(1);
}

const items: In[] = JSON.parse(readFileSync(src, "utf8"));

function cleanUrl(raw: string): string {
  const u = new URL(raw);
  for (const k of [...u.searchParams.keys()]) if (k.startsWith("utm_")) u.searchParams.delete(k);
  return u.toString();
}

function slug(url: string): string {
  const u = new URL(url);
  return (u.host.replace(/^www\./, "") + u.pathname + u.hash)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

const seen = new Set<string>();
const sites = items
  .map((i) => {
    const url = cleanUrl(i.url);
    let id = slug(url);
    while (seen.has(id)) id += "-2";
    seen.add(id);
    return {
      id,
      title: i.title.trim(),
      url,
      kind: i.category,
      website: Boolean(i.is_website),
      made_with: ["gpt-6.3-astra"],
      author: i.author,
      post: i.post,
      posted: i.posted.slice(0, 10),
      views: i.views ?? null,
      likes: i.likes ?? null,
      what: i.what.trim(),
      source: "flowith",
    };
  })
  .sort((a, b) => (b.views ?? 0) - (a.views ?? 0));

writeFileSync(new URL("../data/sites.json", import.meta.url), JSON.stringify(sites, null, 1) + "\n");
console.log(`wrote ${sites.length} sites`);
