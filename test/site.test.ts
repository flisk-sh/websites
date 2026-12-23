import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build, esc, load, page } from "../scripts/build";

const { sites, catalog } = load();

describe("data", () => {
  test("every site has a live https link, a post on X and a model we know", () => {
    const models = new Set(catalog.models.map((m) => m.id));
    const kinds = new Set(catalog.kinds.map((k) => k.id));
    const sources = new Set(catalog.sources.map((s) => s.id));
    for (const s of sites) {
      expect(new URL(s.url).protocol).toBe("https:");
      expect(s.post).toMatch(/^https:\/\/x\.com\/[^/]+\/status\/\d+$/);
      expect(s.author).toMatch(/^@\S+$/);
      expect(s.made_with.length).toBeGreaterThan(0);
      for (const m of s.made_with) expect(models.has(m)).toBe(true);
      expect(kinds.has(s.kind)).toBe(true);
      expect(sources.has(s.source)).toBe(true);
      expect(s.posted).toMatch(/^2026-\d\d-\d\d$/);
      expect(s.title.length).toBeLessThanOrEqual(80);
    }
  });

  test("ids and links are unique, and no tracking tags are left in links", () => {
    expect(new Set(sites.map((s) => s.id)).size).toBe(sites.length);
    expect(new Set(sites.map((s) => s.url)).size).toBe(sites.length);
    for (const s of sites) expect(s.url).not.toContain("utm_");
  });

  test("no cover pictures are copied: they belong to the people who posted them", () => {
    const raw = readFileSync(new URL("../data/sites.json", import.meta.url), "utf8");
    expect(raw).not.toContain("twimg.com");
    expect(raw).not.toContain('"cover"');
  });

  test("the copy has no em-dashes", () => {
    const html = page(sites, catalog);
    expect(html).not.toContain("—");
    for (const s of sites) expect(s.title + s.what).not.toContain("—");
  });
});

describe("page", () => {
  const html = page(sites, catalog);

  test("every site is in the HTML, so the list works without JavaScript", () => {
    for (const s of sites) {
      expect(html).toContain(`id="${esc(s.id)}"`);
      // A game opens on games.flisk.si, every other site on its own address.
      expect(html).toContain(s.games ? `href="https://games.flisk.si/play/${s.id}"` : `href="${esc(s.url)}"`);
    }
  });

  test("there is a Made with filter for OpenAI GPT-6.3 Astra, counting every Astra site", () => {
    const n = sites.filter((s) => s.made_with.includes("gpt-6.3-astra")).length;
    expect(html).toMatch(new RegExp(`data-group="made" data-value="gpt-6.3-astra"[^>]*>OpenAI GPT-6.3 Astra <span class="n">${n}</span>`));
  });

  test("there is a Made with filter for Anthropic Claude Opus 5.6, counting every Opus 5.6 site", () => {
    const n = sites.filter((s) => s.made_with.includes("claude-opus-5-6")).length;
    expect(n).toBeGreaterThan(0);
    expect(html).toMatch(new RegExp(`data-group="made" data-value="claude-opus-5-6"[^>]*>Anthropic Claude Opus 5.6 <span class="n">${n}</span>`));
  });

  test("links to other people's sites open safely", () => {
    const outside = html.match(/<a [^>]*target="_blank"[^>]*>/g) ?? [];
    expect(outside.length).toBeGreaterThanOrEqual(sites.length * 2);
    for (const a of outside) {
      // Our own games.flisk.si keeps the referrer, so its analytics can see visits came from here.
      if (a.includes('href="https://games.flisk.si/')) expect(a).toContain('rel="noopener"');
      else expect(a).toContain('rel="noopener noreferrer"');
    }
  });

  test("it loads the shared Flisk bar and footer", () => {
    expect(html).toContain('src="https://flisk.si/assets/bar.js"');
    expect(html).toContain('src="https://flisk.si/assets/footer.js"');
  });

  test("text from the list is escaped", () => {
    expect(esc(`<img src=x onerror="a">`)).toBe("&lt;img src=x onerror=&quot;a&quot;&gt;");
  });
});

test("build writes the site and an open copy of the data", () => {
  const out = mkdtempSync(join(tmpdir(), "websites-")) + "/";
  try {
    build(out);
    const data = JSON.parse(readFileSync(out + "sites.json", "utf8"));
    expect(data.sites.length).toBe(sites.length);
    expect(data.models[0].name).toBe("GPT-6.3 Astra");
    expect(readFileSync(out + "robots.txt", "utf8")).toContain("https://websites.flisk.si/sitemap.xml");
    expect(readFileSync(out + "app.js", "utf8")).toContain("MAX_PICKS");
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

describe("analytics", () => {
  test("the list and the 404 page load the Flisk Analytics tracker for websites.flisk.si", () => {
    const tag = '<script defer data-domain="websites.flisk.si" src="https://flisk.sh/a.js"></script>';
    expect(page(sites, catalog)).toContain(tag);
    expect(readFileSync(new URL("../src/404.html", import.meta.url), "utf8")).toContain(tag);
  });
});

describe("previews and games.flisk.si", () => {
  test("a preview is the site's own https picture, and every game is on games.flisk.si", () => {
    for (const s of sites) {
      if (s.preview !== undefined) expect(new URL(s.preview).protocol).toBe("https:");
      if (s.kind === "games") expect(s.games).toBe(true);
    }
  });

  test("a game row shows its preview and a counted Play on games.flisk.si button", () => {
    const html = page(sites, catalog);
    const g = sites.find((s) => s.games && s.preview)!;
    expect(html).toContain(`referrerpolicy="no-referrer"`);
    expect(html).toContain(`src="${esc(g.preview!)}"`);
    expect(html).toContain(`href="https://games.flisk.si/play/${g.id}" target="_blank" rel="noopener" data-flisk-event="play_on_games">▶ Play on games.flisk.si</a>`);
    const other = sites.find((s) => !s.games)!;
    const row = html.slice(html.indexOf(`<tr id="${other.id}"`), html.indexOf("</tr>", html.indexOf(`<tr id="${other.id}"`)));
    expect(row).not.toContain("games.flisk.si/play");
  });
});

describe("device filter", () => {
  const html = page(sites, catalog);

  test("there is a Works on group with Phone and tablet and Desktop", () => {
    const n = sites.filter((s) => s.mobile !== false).length;
    expect(html).toMatch(new RegExp(`data-group="dev" data-value="mobile"[^>]*>Phone and tablet <span class="n">${n}</span>`));
    expect(html).toMatch(new RegExp(`data-group="dev" data-value="desktop"[^>]*>Desktop <span class="n">${sites.length}</span>`));
  });

  test("desktop-only sites are marked in the row and hidden from the phone filter", () => {
    const off = sites.filter((s) => s.mobile === false);
    expect(off.length).toBeGreaterThan(0);
    for (const s of off) {
      const row = html.match(new RegExp(`<tr id="${esc(s.id)}"[\\s\\S]*?</tr>`))![0];
      expect(row).toContain('data-mobile="0"');
      expect(row).toContain("Desktop only");
    }
    const unknown = sites.find((s) => s.mobile === undefined);
    if (unknown) expect(html).toMatch(new RegExp(`<tr id="${esc(unknown.id)}"[^>]*data-mobile="1"`));
  });

  test("the checker: touch controls mean phone, keyboard-only games mean desktop", async () => {
    const { judge } = await import("../scripts/check-mobile");
    const vp = '<meta name="viewport" content="width=device-width">';
    expect(judge(vp, ["addEventListener('touchstart',f)"], "games")).toBe(true);
    expect(judge(vp, ["addEventListener('keydown',f);addEventListener('pointerdown',g)"], "games")).toBe(false);
    expect(judge(vp, ["addEventListener('pointerdown',g)"], "3d")).toBe(true);
    expect(judge(vp, ["addEventListener('keydown',closeOnEsc)"], "ui")).toBe(true);
    expect(judge("", [], "games")).toBe(null);
  });
});

test("every site has a preview: its own picture, or a title card like games.flisk.si", () => {
  const html = page(sites, catalog);
  for (const s of sites) {
    const row = html.match(new RegExp(`<tr id="${esc(s.id)}"[\\s\\S]*?</tr>`))![0];
    expect(row).toContain('class="prev"');
    if (!s.preview) expect(row).toContain(`<span class="blank">${esc(s.title)}</span>`);
    else expect(row).not.toContain('class="blank"');
  }
});

test("a click anywhere on a row opens the site, and the other links stay on top", () => {
  const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
  expect(css).toContain(".cat tbody tr { position: relative; cursor: pointer; }");
  expect(css).toContain('.c-site .t::after { content: ""; position: absolute; inset: 0; }');
  expect(css).toContain(".c-site .prev, .c-site .play, .c-by a, .pick { position: relative; z-index: 1; }");
});

test("a game on games.flisk.si never links to its own site: title, picture and row all open games.flisk.si", () => {
  const html = page(sites, catalog);
  for (const s of sites.filter((x) => x.games)) {
    const row = html.match(new RegExp(`<tr id="${esc(s.id)}"[\\s\\S]*?</tr>`))![0];
    expect(row).not.toContain(`href="${esc(s.url)}"`);
    expect(row).toContain(`<a class="t" href="https://games.flisk.si/play/${s.id}" target="_blank" rel="noopener">`);
    expect(row).toContain(`<a class="prev" href="https://games.flisk.si/play/${s.id}"`);
  }
  const other = sites.find((x) => !x.games)!;
  expect(html).toContain(`<a class="t" href="${esc(other.url)}" target="_blank" rel="noopener noreferrer">`);
});

describe("typeface", () => {
  const LINK = '<link rel="stylesheet" href="https://flisk.si/assets/fonts/flisk-sans.css?v=1">';
  const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");

  test("the list and the 404 page link the Flisk Sans stylesheet, and no other font host is loaded", () => {
    const pages = [page(sites, catalog), readFileSync(new URL("../src/404.html", import.meta.url), "utf8")];
    for (const html of pages) {
      expect(html).toContain(LINK);
      expect(html).not.toMatch(/fontshare|fonts\.googleapis|fonts\.gstatic/);
    }
  });

  test("the stylesheet puts Flisk Sans first, with headlines at 450", () => {
    expect(css).toMatch(/--font-body: "Flisk Sans"/);
    expect(css).not.toMatch(/Satoshi|JetBrains|DM Sans/);
    expect(css).toMatch(/h1, h2 \{ font-weight: 450;[^}]*letter-spacing: -0\.016em/);
  });

  test("the page says GitHub gets the visitor's IP address for the font", () => {
    expect(page(sites, catalog)).toMatch(/Flisk Sans loads from GitHub[^<]*IP address/);
  });
});
