// Check which sites work on a phone or tablet and write the answer into data/sites.json as `mobile`.
//
//   bun scripts/check-mobile.ts          # check sites that have no answer yet
//   bun scripts/check-mobile.ts --all    # check every site again
//
// It reads each site's HTML and its own scripts, the way a phone would get them, and looks for a mobile
// viewport tag and for touch, pointer and keyboard input (see judge). This is a guess from the code, not a
// test on a phone. A site that cannot be read keeps no answer (`mobile` is left out), and the page shows it
// under both device filters rather than hiding it.
// Pages that draw their controls in a framework we cannot see into can be marked by hand: set `mobile` to
// true or false and add "mobile_by_hand": true, and this script leaves them alone.

import { readFileSync, writeFileSync } from "node:fs";

const file = new URL("../data/sites.json", import.meta.url).pathname;
const UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const MAX_SCRIPTS = 8;
const MAX_BYTES = 4_000_000;

const TOUCH = /touchstart|touchmove|touchend|ontouchstart|maxTouchPoints|TouchEvent|nipplejs|virtual-?joystick|\bjoystick\b/i;
const POINTER = /pointerdown|pointermove/i;
const KEYS = /keydown|keyup|keypress/i;

async function get(url: string): Promise<{ text: string; url: string } | null> {
  try {
    const r = await fetch(url, { headers: { "user-agent": UA, accept: "*/*" }, redirect: "follow", signal: AbortSignal.timeout(15_000) });
    if (!r.ok) return null;
    const buf = await r.arrayBuffer();
    return { text: new TextDecoder().decode(buf.slice(0, MAX_BYTES)), url: r.url };
  } catch {
    return null;
  }
}

// true: works on a phone. false: desktop only. null: could not tell.
// Games and 3D scenes need real touch input (touch events or an on-screen joystick): most of them also listen to
// pointer events only to turn the camera, and still need the keyboard to move. Other pages work on a phone unless
// they show nothing a phone can use.
export function judge(html: string, scripts: string[], kind = ""): boolean | null {
  const viewport = /<meta[^>]+name=["']?viewport["']?[^>]*width=device-width/i.test(html) ||
    /<meta[^>]+content=["'][^"']*width=device-width[^"']*["'][^>]*name=["']?viewport/i.test(html);
  const code = html + "\n" + scripts.join("\n");
  const touch = TOUCH.test(code);
  const pointer = POINTER.test(code);
  const keys = KEYS.test(code);
  if (touch) return true;
  if (kind === "games" || kind === "3d") {
    if (keys) return false;
    return pointer ? true : null;
  }
  if (pointer || viewport) return true;
  return keys ? false : null;
}

async function check(url: string, kind: string): Promise<boolean | null> {
  const page = await get(url);
  if (!page) return null;
  const base = new URL(page.url);
  const srcs = [...page.text.matchAll(/<script[^>]+src=["']([^"']+)["']/gi)]
    .map((m) => { try { return new URL(m[1], base); } catch { return null; } })
    .filter((u): u is URL => !!u && u.host === base.host)
    .slice(0, MAX_SCRIPTS);
  const modules = [...page.text.matchAll(/<link[^>]+rel=["']modulepreload["'][^>]+href=["']([^"']+)["']/gi)]
    .map((m) => new URL(m[1], base))
    .filter((u) => u.host === base.host)
    .slice(0, MAX_SCRIPTS);
  const scripts = (await Promise.all([...srcs, ...modules].map((u) => get(u.href)))).map((s) => s?.text ?? "");
  return judge(page.text, scripts, kind);
}

if (import.meta.main) {
  const all = process.argv.includes("--all");
  const sites = JSON.parse(readFileSync(file, "utf8"));
  const todo = sites.filter((s: any) => !s.mobile_by_hand && (all || s.mobile === undefined));
  let done = 0;
  for (let i = 0; i < todo.length; i += 8) {
    await Promise.all(todo.slice(i, i + 8).map(async (s: any) => {
      const ok = await check(s.url, s.kind);
      if (ok === null) delete s.mobile; else s.mobile = ok;
      console.log(`${++done}/${todo.length} ${ok === null ? "?" : ok ? "phone" : "desktop"}  ${s.kind}  ${s.url}`);
    }));
  }
  writeFileSync(file, JSON.stringify(sites, null, 1) + "\n");
}
