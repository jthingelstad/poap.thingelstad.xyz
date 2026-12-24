# poap.thingelstad.xyz

**POAP: Proof of a Person.** Jamie Thingelstad's POAP time capsule, 2021 to 2026, live at
https://poap.thingelstad.xyz/. The design is `DESIGN.md` in `jthingelstad/poap-archive`;
read it before changing structure, URLs or data.

- Built with Astro and TypeScript on the nnxyz pattern (`jthingelstad/nnxyz`): S3 and
  CloudFront, GitHub Actions deploying main through OIDC, media published once and
  write-once. `docs/deployment.md` has the operations. Deploys store pages and assets
  as plain bytes and CloudFront compresses them for clients that ask, so a client
  sending no Accept-Encoding gets plain text; never store objects gzip-encoded (they
  went to every client as gzip until 2026-10-25).
- **Data.** `data/` is the export from `poap-archive` (`scripts/export_site_data.py`), the
  only thing the site reads. Regenerate it there and copy it here; never edit it by hand.
  `data/export.json` records the archive commit. `npm run validate:data` checks the
  contract.
- **URLs are fixed** (DESIGN.md section 3): `/drops/<id>/`, `/tokens/<id>/`,
  `/people/<address>/`, `/timeline/<year>/`, `/network/`, `/series/<slug>/`. Kudos and
  cross-links depend on them. `src/lib/data.ts` is the one place they are built.
- **People are named**: primary ENS name where set, shortened address otherwise, as POAP
  showed them (Jamie's decision, 2026-10-17).
- **No POAP Moments.** Moments were an add-on to the protocol that was never fully
  adopted; Jamie left them out entirely (2026-10-17). The export carries none and
  `validate:data` fails if a moment appears.
- **Media.** Drop artwork lives in the web bucket under `art/` (originals, GIF where
  animated) and `raster/` (WebP stills). Pages reference URLs; nothing under those
  prefixes is ever in `dist/`. `tools/validate-site.py` fails the build if a referenced
  key is not in `data/media.json`.
- **No microformats.** `validate:site` also fails any page carrying a class that
  microformats parsers read as a legacy root (`item`, `hentry`, `hreview-aggregate`,
  `hrecipe` and the rest of its list), because such a page parses as an empty object.
- **llms.txt** (`src/pages/llms.txt.ts`) is read by the llmstxt.org parser: prose only
  above the first `##` heading, and every line under a heading exactly one
  `- [name](url): notes` link. `validate:site` fails anything else.
- **Sitemap dates** (2026-10-28, `tools/content-date.mjs`): every sitemap URL and the
  index carry the date of the last commit to `data/` or `content/`, the archive's content;
  template changes and builds do not move it. CI checks out full history for it and a
  shallow clone refuses to build. `validate:site` fails a URL without a valid lastmod.
- **Tinylytics** (`design/tinylytics.md`): one script in the layout, production host
  only, kudos per drop keyed on `/drops/<id>/`. Never send live hits or kudos from QA.
- **Prose is content.** Chapter titles and quotes, series descriptions and the closing
  essay live in `content/` as Markdown, so a word change never touches code.
- **Drops marked `private` are unlisted, not private.** In POAP's data `private: true`
  meant a drop was not listed in POAP's public gallery; its tokens and holders were
  always public on chain. The 15 such drops Jamie made have public pages here on purpose.
  Jamie, 2026-10-17: "Private drops aren't really private. Just not publicly shared."
  Jamie again, 2026-12-24, after a security review raised it: "Private POAPs were not
  private more unlisted. Those are fine Public on site." Not a finding; do not raise it
  again.
- This repo is public. Never commit credentials, `.env` files, or anything from Jamie's
  private POAP notes (kept outside both repos, in `~/Projects/poap-archive-private/` and the
  archive bucket's `private/` prefix).
- Run `npm run lint`, `npm run format:check`, `npm run check`, `npm test`,
  `npm run validate:infra`, `npm run validate:data`, `npm run build`,
  `LOCAL_MEDIA=1 npm run validate:site` and `LOCAL_MEDIA=1 npm run test:ci-browser`
  before pushing. `LOCAL_MEDIA=1` reads artwork from `media/`, which is not in git: run
  `POAP_ARCHIVE=../poap-archive npm run media:build` once first, or leave it off, as CI
  does (plain `npm run validate:site` checks keys against `data/media.json`, and without
  `media/` the `LOCAL_MEDIA=1` form fails every reference). Chromium: `npx playwright install chromium` or
  `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`.
- The site sends a Content-Security-Policy (`infra/site.json`, 2026-12-24): its own files,
  Tinylytics, and each inline script by its hash. `npm run validate:site` fails when a
  built page has an inline script the policy does not name (it prints the hash), a
  `<style>` element or an inline handler. Apply the new hash with `npm run infra:plan`
  and `npm run infra:apply` before the page merges, or browsers refuse the script.
- Infrastructure changes go through reviewed CloudFormation change sets with the
  `cloud-engineer` identity, never through the delivery role. DNS is code: the `poap` CNAME
  and the ACM validation CNAME are records in the `thingelstad.xyz` Route 53 zone stack
  (`config/dns-thingelstad-xyz-stack.yaml` in `projects-sysadmin`), changed by pull
  request and deploy there, never in a console. The `poap-site` distribution uses the shared `edge` web ACL (projects-sysadmin
  `edge-waf` stack; rules count only until tuned).
- "POAP KINGS" is a Clash Royale clan, unrelated to the protocol; its tokens are real
  POAPs and appear as such.
