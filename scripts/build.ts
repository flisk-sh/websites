// Build the static site into dist/.
//
//   bun scripts/build.ts
//
// Every row is written into the HTML, so the list works and can be read without JavaScript.
// src/app.js then adds search, filters, sorting and the compare view.

import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

export type Site = {
  id: string;
  title: string;
  url: string;
  // The site's own share picture (og:image), loaded from its site and never copied.
  preview?: string;
  // Listed on games.flisk.si as /play/<id>.
  games?: boolean;
  kind: string;
  website: boolean;
  made_with: string[];
  author: string;
  post: string;
  posted: string;
  views: number | null;
  likes: number | null;
  what: string;
  source: string;
  // Works on a phone or tablet, from scripts/check-mobile.ts. Left out when the check could not tell.
  mobile?: boolean;
  mobile_by_hand?: boolean;
};

type Catalog = {
  models: { id: string; name: string; maker: string; released: string; page: string }[];
  kinds: { id: string; name: string }[];
  sources: { id: string; name: string; url: string; licence: string; counts_read: string; listed: string }[];
};

const root = new URL("..", import.meta.url).pathname;
export const SITE_URL = "https://websites.flisk.si";
export const GAMES_URL = "https://games.flisk.si";

export function load(): { sites: Site[]; catalog: Catalog } {
  return {
    sites: JSON.parse(readFileSync(root + "data/sites.json", "utf8")),
    catalog: JSON.parse(readFileSync(root + "data/catalog.json", "utf8")),
  };
}

export function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const full = new Intl.NumberFormat("en");
export const short = (n: number | null) => (n == null ? "" : compact.format(n));
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const day = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}`;
export const host = (url: string) => new URL(url).host.replace(/^www\./, "");

function row(s: Site, c: Catalog): string {
  // A game listed on games.flisk.si is opened there, never on its own site: the title, the picture and a
  // click anywhere on the row all go to its games.flisk.si page. games.flisk.si keeps the referrer.
  const open = s.games ? `${GAMES_URL}/play/${s.id}` : s.url;
  const rel = s.games ? "noopener" : "noopener noreferrer";
  const prev = `<a class="prev" href="${esc(open)}" target="_blank" rel="${rel}" tabindex="-1" aria-hidden="true">${
    s.preview
      ? `<img src="${esc(s.preview)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" width="128" height="72">`
      : `<span class="blank">${esc(s.title)}</span>`
  }</a>`;
  const kind = c.kinds.find((k) => k.id === s.kind)?.name ?? s.kind;
  const models = s.made_with.map((m) => c.models.find((x) => x.id === m)?.name ?? m).join(", ");
  return `
<tr id="${esc(s.id)}" data-kind="${esc(s.kind)}" data-site="${s.website ? 1 : 0}" data-mobile="${s.mobile === false ? 0 : 1}" data-made="${esc(s.made_with.join(" "))}" data-views="${s.views ?? 0}" data-likes="${s.likes ?? 0}" data-date="${esc(s.posted)}">
  <td class="c-site">${prev}<a class="t" href="${esc(open)}" target="_blank" rel="${rel}">${esc(s.title)}</a><span class="host">${esc(host(s.url))}</span><span class="what">${esc(s.what)}</span>${s.games ? `<a class="play" href="${GAMES_URL}/play/${esc(s.id)}" target="_blank" rel="noopener" data-flisk-event="play_on_games">▶ Play on games.flisk.si</a>` : ""}</td>
  <td class="c-kind"><span>${esc(kind)}</span>${s.website ? '<span class="tag">Website</span>' : ""}${s.mobile === false ? '<span class="tag" title="Needs a keyboard or a mouse">Desktop only</span>' : ""}</td>
  <td class="c-made">${esc(models)}</td>
  <td class="c-by"><a href="${esc(s.post)}" target="_blank" rel="noopener noreferrer" title="The post on X">${esc(s.author)}</a></td>
  <td class="c-num" title="${s.views == null ? "" : full.format(s.views) + " views"}"><span class="lbl">Views </span>${short(s.views)}</td>
  <td class="c-num" title="${s.likes == null ? "" : full.format(s.likes) + " likes"}"><span class="lbl">Likes </span>${short(s.likes)}</td>
  <td class="c-date"><time datetime="${esc(s.posted)}">${day(s.posted)}</time></td>
  <td class="c-pick"><label class="pick"><input type="checkbox" value="${esc(s.id)}"><span>Compare</span></label></td>
</tr>`;
}

function chip(group: string, value: string, label: string, count: number, pressed = false): string {
  return `<button type="button" class="chip" data-group="${group}" data-value="${esc(value)}" aria-pressed="${pressed}">${esc(label)} <span class="n">${count}</span></button>`;
}

export function page(sites: Site[], c: Catalog): string {
  const src = c.sources[0];
  const [astra, opus] = c.models;
  const found = c.sources[1];
  const kindChips = c.kinds
    .map((k) => ({ k, n: sites.filter((s) => s.kind === k.id).length }))
    .filter((x) => x.n > 0)
    .map((x) => chip("kind", x.k.id, x.k.name, x.n))
    .join("");
  const modelChips = c.models
    .map((m) => chip("made", m.id, `${m.maker} ${m.name}`, sites.filter((s) => s.made_with.includes(m.id)).length))
    .join("");
  const nSites = sites.filter((s) => s.website).length;
  const nMobile = sites.filter((s) => s.mobile !== false).length;
  const title = "Websites: sites made with AI models, side by side";
  const desc = `${sites.length} live sites people built with ${astra.maker} ${astra.name} and ${opus.maker} ${opus.name}. Filter by model, kind and device, and compare up to four.`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE_URL}/">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Websites">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${SITE_URL}/">
<meta name="twitter:card" content="summary">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#f6f6f4" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0a0a0e" media="(prefers-color-scheme: dark)">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<script>try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}</script>
<link rel="preconnect" href="https://api.fontshare.com">
<link rel="preconnect" href="https://cdn.fontshare.com" crossorigin>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://api.fontshare.com/v2/css?f[]=satoshi@400,500,700&display=swap" rel="stylesheet">
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/style.css">
<script src="/app.js" defer></script>
<script defer data-domain="websites.flisk.si" src="https://flisk.sh/a.js"></script>
</head>
<body>
<a class="skip-link" href="#main">Skip to the list</a>
<script src="https://flisk.si/assets/bar.js" data-product="Websites" data-icon="/favicon.svg" data-accent="#2563eb" data-text="Sites made with AI models, side by side." defer></script>
<header class="site-header">
  <div class="wrap bar">
    <a class="brand" href="/"><img src="/favicon.svg" alt="" width="20" height="20"><span>Websites</span></a>
    <nav class="nav" aria-label="Site">
      <a href="#about">About</a>
      <a class="nav-extra" href="/sites.json">Data</a>
      <a class="nav-extra" href="https://github.com/flisk-sh/websites" rel="noopener">GitHub</a>
      <button type="button" class="theme-toggle" id="theme-toggle" aria-label="Switch between light and dark">Theme</button>
    </nav>
  </div>
</header>

<main id="main" class="wrap">
  <div class="intro">
    <h1>Sites made with AI models</h1>
    <p>Live links people posted, with who made them and how many people saw the post. Open any site, or pick up to four to compare.</p>
  </div>

  <div class="toolbar" role="search">
    <label class="sr" for="q">Search sites</label>
    <input id="q" type="search" placeholder="Search: game, piano, Three.js, a name" autocomplete="off" spellcheck="false">
    <label class="sort"><span class="sr">Sort by</span>
      <select id="sort">
        <option value="views">Most viewed</option>
        <option value="likes">Most liked</option>
        <option value="date">Newest</option>
      </select>
    </label>
  </div>

  <div class="filters">
    <div class="group" role="group" aria-labelledby="g-made"><span class="glabel" id="g-made">Made with</span>${modelChips}</div>
    <div class="group" role="group" aria-labelledby="g-kind"><span class="glabel" id="g-kind">Kind</span>${chip("site", "1", "Websites", nSites)}${kindChips}</div>
    <div class="group" role="group" aria-labelledby="g-dev"><span class="glabel" id="g-dev">Works on</span>${chip("dev", "mobile", "Phone and tablet", nMobile)}${chip("dev", "desktop", "Desktop", sites.length)}</div>
  </div>

  <p class="count" id="count" aria-live="polite">${sites.length} sites</p>

  <div class="table-wrap">
    <table class="cat">
      <thead><tr><th scope="col">Site</th><th scope="col">Kind</th><th scope="col">Made with</th><th scope="col">By</th><th scope="col" class="c-num">Views</th><th scope="col" class="c-num">Likes</th><th scope="col">Posted</th><th scope="col"><span class="sr">Compare</span></th></tr></thead>
      <tbody id="rows">${sites.map((s) => row(s, c)).join("")}
      </tbody>
    </table>
  </div>
  <div class="empty" id="empty" hidden>
    <p>No site matches these filters.</p>
    <button type="button" class="btn" id="clear-filters">Clear filters</button>
  </div>

  <section class="about" id="about" aria-labelledby="about-h">
    <h2 id="about-h">About this list</h2>
    <p>Each site comes from a post on X where its author says which model built it. We link the post next to every site, so you can check it. The list started with <a href="${esc(astra.page)}" rel="noopener">${esc(astra.maker)} ${esc(astra.name)}</a>, released on ${day(astra.released)}, 2026, and now also has <a href="${esc(opus.page)}" rel="noopener">${esc(opus.maker)} ${esc(opus.name)}</a>, released on ${day(opus.released)}.</p>
    <p>For ${esc(astra.name)}, the links, views and likes come from <a href="${esc(src.url)}" rel="noopener">${esc(src.name)}</a> (${esc(src.licence)}). Views and likes were read from X on ${day(src.counts_read)}, so today's numbers are higher. For ${esc(opus.name)}, we searched X and read the numbers on ${day(found.counts_read)}, the day of its release. Sites marked Website have their own pages with a menu, the rest are games, scenes and demos.</p>
    <p>Missing a site, or one is gone? <a href="https://github.com/flisk-sh/websites/issues/new" rel="noopener">Tell us on GitHub</a>. The whole list is free to reuse as <a href="/sites.json">sites.json</a>.</p>
  </section>
</main>

<div class="tray" id="tray" hidden>
  <div class="wrap tray-in">
    <span id="tray-n">0 picked</span>
    <button type="button" class="btn btn-primary" id="open-compare">Compare</button>
    <button type="button" class="btn" id="clear-picks">Clear</button>
  </div>
</div>

<dialog id="compare" aria-labelledby="compare-h">
  <div class="dlg-head">
    <h2 id="compare-h">Compare</h2>
    <button type="button" class="btn" id="close-compare">Close</button>
  </div>
  <div class="dlg-body" id="compare-body"></div>
</dialog>

<footer class="site-footer"><div class="wrap">Websites is part of Flisk. List data: ${esc(src.licence)}.</div></footer>
<script src="https://flisk.si/assets/footer.js" defer></script>
</body>
</html>
`;
}

export function build(out = root + "dist/"): void {
  const { sites, catalog } = load();
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  cpSync(root + "src/", out, { recursive: true });
  writeFileSync(out + "index.html", page(sites, catalog));
  writeFileSync(out + "sites.json", JSON.stringify({ models: catalog.models, kinds: catalog.kinds, sources: catalog.sources, sites }, null, 1) + "\n");
  writeFileSync(out + "robots.txt", `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}/sitemap.xml\n`);
  writeFileSync(
    out + "sitemap.xml",
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${SITE_URL}/</loc></url></urlset>\n`,
  );
  writeFileSync(
    out + "llms.txt",
    `# Websites\n\n> ${sites.length} live sites made with AI models, each with its author's post, views and likes.\n\n- Data as JSON: ${SITE_URL}/sites.json\n- Source list: ${catalog.sources[0].url} (${catalog.sources[0].licence})\n- Claude Opus 5.6 sites come from posts on X, linked next to each site.\n`,
  );
  console.log(`built ${sites.length} sites into ${out}`);
}

if (import.meta.main) build();
