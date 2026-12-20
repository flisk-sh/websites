import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("a merge to main deploys through the shared workflow, and a new token starts it again", () => {
  const wf = read(".github/workflows/deploy.yml");
  expect(wf).toContain("branches: [main]");
  expect(wf).toContain("types: [deploy-token-rotated]");
  expect(wf).toContain("uses: flisk-sh/.github/.github/workflows/deploy-worker.yml@");
  expect(wf).toContain("CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}");
});

test("wrangler builds dist/ before every deploy", () => {
  const w = read("wrangler.toml");
  expect(w).toMatch(/\[build\]\s*\ncommand = "bun scripts\/build.ts"/);
  expect(w).toContain('directory = "./dist"');
});
