# Websites

A list of live sites made with AI models, at [websites.flisk.si](https://websites.flisk.si). Each site links the post where its author says which model built it, with the views and likes that post got.

It starts with the 108 live links people posted for OpenAI GPT-6.3 Astra. Filter by model, by kind or to real websites only, search, sort, and pick up to four sites to compare side by side. A filtered view is a link you can share, for example `?made=gpt-6.3-astra&websites=1`.

It is made like [cmd.flisk.si](https://cmd.flisk.si): one table, one toolbar, light and dark, and a card per site on a phone.

## Data

| File | What it holds |
| --- | --- |
| `data/sites.json` | One object per site: `id`, `title`, `url`, `kind`, `website`, `made_with`, `author`, `post`, `posted`, `views`, `likes`, `what`, `source`; optional `preview` (the site's own `og:image`, loaded from its site, never copied) and `games` (listed on [games.flisk.si](https://games.flisk.si) as `/play/<id>`) |
| `data/catalog.json` | The models, the kinds and the source lists, with their licences |

The links, views and likes come from [flowith-ai/awesome-gpt-6.3-astra](https://github.com/flowith-ai/awesome-gpt-6.3-astra) (CC0). Views and likes were read from X on 2026-12-14. Cover pictures are not copied: they belong to the people who posted them.

To refresh the list from a new export:

```bash
bun scripts/import-flowith.ts path/to/astra-sites.json
```

To add a site by hand, add an object to `data/sites.json` with a link to the post where the author names the model.

## Build and test

Needs [Bun](https://bun.sh).

```bash
bun test
bun scripts/build.ts   # writes dist/
```

The site is static files on Cloudflare (free plan, no Worker code). To publish:

```bash
bun scripts/build.ts && bunx wrangler@4 deploy
```

CI runs the tests and the build on every push and pull request.

## Licence

The code is MIT. The list data is CC0, like its source.
