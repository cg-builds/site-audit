# Site Audit

**See it:** [cg-builds.com/tools/site-audit](https://cg-builds.com/tools/site-audit/) · **Try it:** [cg-builds.com/tools/site-audit/try](https://cg-builds.com/tools/site-audit/try/)

Site Audit turns one small business website into a scored audit with evidence and a one page proposal. Code finds the facts and sets the score; a local Ollama model only writes, and a claim checker refuses any sentence that no finding backs up. Every number below comes from a file committed in `results/`, and the tests on real sites were scored against labels frozen before any audit ran.

## Demo

<a href="docs/media/site-audit-reel.mp4"><img src="docs/media/site-audit-cover.png" width="640" alt="Site Audit 30 second reel"></a>

**30 second reel:** [docs/media/site-audit-reel.mp4](docs/media/site-audit-reel.mp4) (desktop, with captions), recorded from the live demo.

**Live demo:** [cg-builds.com/tools/site-audit/try](https://cg-builds.com/tools/site-audit/try/). It has three made up sample audits and an open address box: 5 audits per visitor and 40 in all an hour, and addresses on private networks are refused. It writes with a small model through a gate, so proposals are plainer than in the app.

Every business in the reel and the screenshots is made up (`samples/`, built from `fixtures/`).

| | |
| --- | --- |
| ![Start page: an address box and three made up sample audits](docs/img/home.png) | ![Findings: a score of 80, four problems marked on a phone picture of the home page, the open one with its proof and fix](docs/img/findings.png) |
| ![Proposal: what is wrong and what I would fix, each sentence pointing to its finding, with the proof beside it](docs/img/proposal.png) | ![Findings for a made up auto shop with six problems](docs/img/findings-auto.png) |
| ![Pages: each page the audit read, how it was found and what was checked](docs/img/pages.png) | |

## Tech stack

- **Runtime:** Node.js. `package.json` declares `"engines": { "node": ">=22" }`; the tests and evals in this README ran on Node.js 22.24.0 in the dev image (`Dockerfile.dev`).
- **Languages:** JavaScript as ES modules (`.mjs`, `"type": "module"`), plain HTML and CSS for the app, a shell wrapper for the dev image (`tools/dev`, `tools/check`).
- **Libraries:** four dependencies and no web framework. `playwright` (headless Chromium: renders pages as a phone, takes the screenshots, prints the PDF), `lighthouse` (mobile, median of 3 runs), `axe-core` (accessibility rules) and `better-sqlite3`. The HTTP server, crawler, guard proxy and robots.txt parser use Node built-ins.
- **Storage:** one SQLite file plus a folder of screenshots per audit. The demo keeps both in memory backed temp storage and deletes them after 24 hours.
- **Models and providers:** Ollama only, no paid APIs. The app writes with `qwen3:8b` on a desktop PC; the demo writes with `qwen3:4b` through a gate that limits calls per visitor. The proposal eval compares `qwen3:4b`, `qwen3:8b` and `qwen3.8:27b`.
- **Testing and tooling:** `node:test` (161 tests in `test/*.test.mjs`), a syntax lint (`tools/lint.mjs`), and `tools/check`, which runs both in the dev image and ends with `CHECK: PASS` or `CHECK: FAIL`. Planted flaw fixtures (`fixtures/`) and evals (`eval/`) produce everything in `results/`.
- **Deploy:** Docker. One image (`Dockerfile`) runs the app and the demo, read only, with no capabilities and a seccomp profile (`docker/seccomp.json`) that adds only what Chromium's own sandbox needs.

## Architecture and data flow

`src/audit.mjs` takes an address, checks it with the guard, and reads up to 10 pages: linked pages first, then ones only the sitemap lists, one request a second. Each page is rendered in Chromium as a phone, once with JavaScript and once without, and `src/extract.mjs` pulls out what a visitor would see: titles, headings, links, phone numbers, forms, images, what a click does. Lighthouse and axe-core measure the home page. `src/checks.mjs` runs 80 checks over all of that and returns findings with evidence and a screenshot crop, or stops early with a reason when the site cannot be judged. `src/score.mjs` turns the findings into a score out of 100. The writer asks the model for a proposal that cites finding ids, and `src/claims.mjs` checks every sentence against the findings it cites.

| Step | Component | Files | Input | Output |
| --- | --- | --- | --- | --- |
| 1 | Safety guard | `src/guard.mjs`, `src/proxy.mjs` | Every address, from the crawler and the browser | A checked public address, or a refusal |
| 2 | Crawler | `src/fetcher.mjs`, `src/robots.mjs`, `src/audit.mjs` | Website address | Up to 10 pages (linked ones first, then ones only the sitemap lists), robots.txt, sitemap or sitemap index, certificate details |
| 3 | Renderer | `src/render.mjs`, `src/extract.mjs` | Fetched HTML | What is on each page, with and without JavaScript, as a phone sees it |
| 4 | Measurements | `src/measure.mjs` | Home page | Lighthouse numbers, axe-core violations |
| 5 | Checks | `src/checks.mjs`, `src/blocked.mjs` | Everything above | 80 checks. Findings as JSON: id, category, severity, evidence, screenshot crop. Or a reason why the site could not be judged |
| 6 | Scorer | `src/score.mjs`, `public/score-math.js` | Findings, Lighthouse numbers | One score out of 100 and six category scores |
| 7 | Writer | `src/proposal.mjs` | Findings, no HTML from the site | A one page proposal, every sentence with its finding ids |
| 8 | Claim checker | `src/claims.mjs` | Each sentence and its findings | Accepted, sent back once, or taken out and flagged |
| 9 | App and demo | `src/app.mjs`, `src/store.mjs`, `src/access.mjs`, `src/views.mjs`, `src/pdf.mjs` | Browser requests | The findings marked on a picture of the home page, a score that shows what each fix is worth, the proposal with its proof, page list, saved audits, PDF, spreadsheets (CSV) |

```mermaid
flowchart LR
    url["Website address"] --> guard["1 Guard"]
    guard --> crawl["2 Crawler<br/>10 pages, 1 a second"]
    crawl --> render["3 Renderer<br/>phone view"]
    render --> measure["4 Lighthouse, axe-core"]
    measure --> checks["5 Checks"]
    checks --> score["6 Score card"]
    checks --> writer["7 Writer<br/>Ollama"]
    writer --> claims["8 Claim checker"]
    claims -->|"refused, once"| writer
    claims --> pdf["9 Proposal and PDF"]
    score --> pdf
```

**Patterns in the code:**

- **Code decides, the model writes:** `src/proposal.mjs` sends the model only finding ids, titles and evidence text, never the site's HTML, and the score is computed before the model is called. A sentence with no citation, a number that is not in its findings, a price or a promise is refused by `checkSentence()` in `src/claims.mjs`.
- **One rewrite, then take it out:** `writeProposal()` sends refused sentences back once with the reason. What fails twice is removed and the proposal is flagged, so nothing unsupported is delivered.
- **Check the address, then connect to that address:** `guardedLookup()` in `src/guard.mjs` refuses loopback, LAN, link local, Docker and reserved addresses on every redirect, and the connection uses the address that was checked. Chromium's own requests go through `startGuardProxy()` in `src/proxy.mjs` with the same rule.
- **Gates before checks:** `src/blocked.mjs` and the gate checks (down, suspended, parked, coming soon, forwarded elsewhere) stop the audit with a reason, so a firewall page or a parking page never gets a score that describes the block.
- **One cause, one finding:** checks ask each other (`CHECK_BY_ID`) so a dead menu is reported once, not as a dead menu plus several dead buttons.
- **Same formula in two places:** `public/score-math.js` is the scorer's formula for the browser, so ticking a fix in the app shows the score it would reach.
- **Planted flaw fixtures:** `fixtures/sites.mjs` builds 67 made up business sites on local ports, each with known flaws or none, and `eval/fixtures.mjs` scores every check against `fixtures/labels.json`.

### What it checks

The list started from [HubSpot's website audit guide](https://blog.hubspot.com/marketing/website-audit), then grew by comparing with what a commercial crawler ([Ahrefs Site Audit](https://ahrefs.com/site-audit)) reports, and with the kinds of flaws found on real sites. Every check is something code can prove from outside, with the evidence saved.

| Area | Checks |
| --- | --- |
| Can customers find you | noindex on the home page or a main page, robots.txt blocks, AI assistants kept out, sitemap missing, for another address or listing pages that are gone, pages no link leads to, titles (missing, builder default, too short, shared by several pages), descriptions, two titles or descriptions on one page, main headings, share tags, links to moved pages, canonical tags, LocalBusiness schema (missing, unreadable, social pages not listed), text that needs a script, very little text, vague links, messy addresses |
| Can customers reach you | tap to call, phone, placeholder phone, email, placeholder email, a call or email link that goes to another number or address than the one shown, two phone numbers with no word on which to call, contact form (missing, empty without a script, too long), booking link, no call to action |
| Works on phones | viewport tag, sideways scrolling, text size, tap targets |
| Speed | main content over 4 seconds, page weight, big images, script weight, slow server, layout shift |
| Broken things | site down, suspended, parked, coming soon, forwarded elsewhere, certificate, https missing or not forced, links to the old http address, long forwarding chains, insecure parts on a secure page, broken links, missing photos, dead menu, single dead buttons and menu items, a map that shows an error, template text |
| Accessibility | alt text (missing, or only a file name), contrast, form labels, mouse only buttons, videos without captions or controls, other axe-core rules |
| Trust and privacy | privacy policy, cookie notice when trackers are found, old copyright year |

Left out on purpose:

- **Needs private data:** traffic, drop off points, conversion rates, keyword rankings, backlinks, social media statistics.
- **Needs judgment:** design taste, content quality, competitor strengths, whether an offer is good.

### When a site cannot be judged

A firewall, a "prove you are human" page, a password page, a dropped connection or an almost empty page stops the audit with the reason. There is no score, no findings and no proposal, because they would describe the block and not the business. The tool does not try to get past a block. If only some pages refuse, every check that says something is missing is skipped. A site is called down only after a second try, and a link is called broken only on HTTP 404 or 410. When one cause explains several findings, only the cause is reported.

### How the score works

| Category | Points | Based on |
| --- | --- | --- |
| Can customers find you | 25 | the checks listed above |
| Can customers reach you | 25 | the checks listed above |
| Works on phones | 15 | viewport tag, text size, sideways scrolling, tap targets |
| Speed | 15 | Lighthouse performance, rounded to the nearest 10 |
| Broken things | 10 | certificate, https, broken links and photos, dead menus and buttons, map errors, template text |
| Accessibility | 10 | Lighthouse accessibility |
| Trust and privacy | not scored | listed only, because what is required depends on the business |

Each finding takes a fixed share of its category (`COST` in `src/score.mjs`). Ticking a fix in the app runs the same formula (`public/score-math.js`) without that finding. Speed and accessibility findings have no box to tick, because those numbers are measured. A site that is down, suspended, parked, still a coming soon page or forwarded elsewhere scores 0.

### Crawling other people's sites safely

- Only http and https, only ports 80, 443, 8080 and 8443. A host that resolves to a loopback, LAN, link local, Docker or reserved address is refused, on every redirect too, and the connection goes to the address that was checked.
- The browser's own requests (images, scripts, frames) go through a local proxy with the same guard. Chromium runs in its own sandbox, in a read only container with no capabilities.
- One page request a second, 15 seconds each, robots.txt respected, and a user agent that names the tool. If robots.txt shuts out every crawler, only the page the person typed is read, and checks that would need the other pages are listed as skipped.
- A rendered page also loads its own images, styles and scripts, and Lighthouse opens the home page 3 more times, as a visitor's browser would.

## Results

### Planted flaws and timing

| Metric | Result | Conditions | Source and command |
| --- | --- | --- | --- |
| Precision | 100%, 0 false alarms | 67 made up sites, 105 planted flaws, 80 checks | `results/fixtures/summary.json`, `tools/dev npm run eval:fixtures` |
| Recall | 100%, 105 of 105 found | as above | `results/fixtures/summary.json` |
| Clean sites with a finding | 0 of 18 | Several are built to look suspicious (a shop that asks for offers, tabs, scroll links, slideshow dots, another business's number on a tips page) | `results/fixtures/summary.json` |
| Sites that cannot be judged | 3 of 3 recognised, 0 judged wrongly as blocked | a firewall page, a "checking your browser" page, an empty page | `results/fixtures/summary.json` |
| Time per audit, fixtures | 25.7 s median, 27.7 s slowest | 25 audits (5 sites, 5 runs each), Intel Core i7-8750H, 6 CPUs given to the container | `results/stability/summary.json`, `tools/dev npm run eval:stability` |
| Score spread, fixtures | 0 points, same findings every run | 5 sites, 5 runs each | `results/stability/summary.json` |
| Time per audit, live site | 47.9 s median, 48.5 s slowest | cg-builds.com (my own site), 10 pages, 5 runs | `results/stability-live/summary.json`, `tools/dev node eval/stability.mjs --live cg-builds.com --out results/stability-live` |
| Score spread, live site | 0 points, same findings every run | cg-builds.com, 5 runs | `results/stability-live/summary.json` |

### Proposal writing

Every flawed fixture audit (46 sites), seeds 41, 42 and 43, so 138 proposals per model. "Unsupported" is a sentence the claim checker (`src/claims.mjs`) refuses. A refused sentence gets one rewrite; what fails twice is taken out and the proposal is flagged for a look, so nothing unsupported is delivered. Models ran on Ollama on a desktop PC. The third model, `qwen3.8:27b`, is being rerun on the current code; its row is added when that run ends.

| Model | Sentences | Unsupported, first draft | Unsupported, after one rewrite | Delivered | Proposals flagged | Median time | Source and command |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `qwen3:4b` | 922 | 59 (6.4%) | 13 (1.4%) | 0 | 12 of 138 | 1.4 s | `results/proposals/summary.json`, `tools/dev npm run eval:proposal` |
| `qwen3:8b` | 1077 | 64 (5.9%) | 30 (2.8%) | 0 | 21 of 138 | 2.0 s | as above |

### Real sites

Real small business sites in New York's Hudson Valley, found through Yellow Pages listings. **The labels were made in a browser by an AI session, not by a person:** each home page was opened on a desktop and a phone screen, and every visible flaw was written down before any audit ran, then frozen (sha256 kept in the private data folder). A labelled flaw counts as caught when one of the checks named for it fires. A second look, also by an AI session, went over every miss and every visible finding the labels did not expect. Site lists, labels and per site results stay private; `results/` holds totals only and names no business.

| Run | Code | Sites (flawed, clean) | Labelled flaws caught | False alarms | Source |
| --- | --- | --- | --- | --- | --- |
| First run, **the result on record** | `c889d84`, before any of these sites was read | 22 (16, 6) | 9 of 16 flaws that have a check (1 more was on a site that could not be audited; 6 flaws had no check) | 0 from the visible flaw checks. The phone check (`phones.no_viewport`) was wrong on all 7 sites it fired on, 4 of them clean | `results/real-sites/` |
| Rerun of the same 22 sites, **a fix check only** | after the fixes the first run called for | 22 (16, 6) | 13 of 16 | 0 | `results/real-sites-rerun/` |
| Fair test 1, new sites | `0f9450a`, frozen before the sites were picked | 20 (12, 8) | 5 of 8 (5 flaws had no check) | 5 wrong visible findings, 1 of them on a clean site (2 dead buttons, a dead menu, a call link, a placeholder email), and the phone check wrong on 3 sites, 2 of them clean | `results/fresh-sites/` |
| Fair test 2, new sites | `05bedc3`, after fixes for test 1 | 20 (12, 8) | 8 of 10 (2 flaws had no check) | 2 wrong, both on clean sites (an open tab and a logo link called dead buttons) | `results/fresh-sites-2/` |
| Fair test 3, new sites | `4f0e9f0`, after fixes for test 2 | 21 (12, 9) | 8 of 14 by the labels. One label was a mistake (a number the labels missed), so 8 of 13 real flaws, 3 of them on sites that could not be audited: 8 of the 10 the audit could judge | 4 wrong, 1 of them on a clean site (slideshow dots, a menu of scroll links, a .net forwarding to the same name at .com, a motel's number on a page of tips) | `results/fresh-sites-3/` |
| Fair test 4, new sites | `2995304`, after fixes for test 3 | 21 (10, 11) | 9 of 16, 2 of them on a site that refused the audit: 9 of the 14 the audit could judge | 1 wrong, on a flawed site (a builder's address forwarding to the same site on the builder's other domain), and none on the 11 clean sites | `results/fresh-sites-4/` |

Each fair test used sites in towns no earlier run had used, and each site was audited once with the crawl limits as built. Between tests, every wrong finding and every simple miss got a planted fixture first, then a fix; a fixture for each stays in `fixtures/`, so the fixture numbers above include them. Each folder's README and `summary.md` list the misses and false alarms with the reason found on the second look.

What these numbers do not say:

- The fixture sites and the checks were written together, by the same builder, and almost every check has only one or two planted cases. 100% there means the checks do what they say, not that they are right on 100% of real sites.
- The real site tests are small (20 to 22 sites each) and were labelled by an AI session, not by a person. A label can be wrong: one in fair test 3 was. Flaws a visitor cannot see (a noindex tag, missing schema) were not labelled, so findings like those are not scored either way.
- Only the latest fair test ran on the code in this repo. Each earlier one ran on the commit named in its row.
- "Unsupported" is what the claim checker refuses. It catches missing citations, numbers from nowhere, prices, promises and problems the audit did not find. It can miss a vague or slightly stretched sentence, and it can refuse a fair one. "0 delivered" is true by design, because refused sentences are taken out.
- Speed is measured on one server and will differ from Google PageSpeed.

## Quickstart

### Prerequisites

- Docker. The host needs no Node.js: `tools/dev` runs any command in the dev image (`Dockerfile.dev`, Node.js 22 with Chromium), with the repo mounted at `/app`.
- For proposals, an Ollama server with `qwen3:8b` or another model, reachable from the container. Audits, scores and the evals other than `eval:proposal` run without one.

### Configure

Settings are environment variables. Nothing reads a `.env` file.

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `OLLAMA_URL` | No | `http://127.0.0.1:11434`, demo `http://127.0.0.1:8793` | Where the writing model is |
| `WRITER_MODEL` | No | `qwen3:8b`, demo `qwen3:4b` | Writing model |
| `ACCESS_TEAM_DOMAIN` | Yes for the app, not for the demo | none | Cloudflare Access team; the app refuses requests without a valid token |
| `ACCESS_AUD` | No | pinned on first use | Access application the token must be for |
| `PUBLIC_HOSTS` | No | none | Host names the app answers on |
| `DEMO_MODE` | No | off | `1` starts the demo: samples, an open address box with 5 audits per visitor and 40 in all an hour, a 24 hour sweep |
| `DATA_DIR`, `PORT`, `BIND` | No | `data`, 8794 (demo 8795), `127.0.0.1` | Storage and address |
| `CHROMIUM_SANDBOX` | No | on | `0` only on a machine that cannot run Chromium's sandbox |

### Run

Audit one site and open the report. Verified: writes `index.html`, the screenshots and `result.json`.

```bash
tools/dev node src/cli.mjs example.com --html results/tmp/example
```

The demo, as it runs on cg-builds.com (three made up samples and the open address box):

```bash
docker build -t site-audit . && docker run --rm --init -p 127.0.0.1:8795:8795 -e DEMO_MODE=1 -e PORT=8795 -e BIND=0.0.0.0 -e HOME=/tmp --security-opt seccomp=docker/seccomp.json site-audit
```

### Evals

```bash
tools/dev npm run eval:fixtures                      # results/fixtures
tools/dev npm run eval:stability                     # results/stability
tools/dev node eval/stability.mjs --live cg-builds.com --out results/stability-live   # only on a site you own
tools/dev node eval/proposal.mjs --collect           # audit the flawed fixtures once, save the inputs
DEV_DOCKER_ARGS="-e OLLAMA_URL=http://<ollama host>:11434" tools/dev npm run eval:proposal   # finished runs are skipped
tools/dev node eval/proposal.mjs --report            # rebuild the tables from the JSONL only
tools/dev node eval/real.mjs --data <folder> --out <folder>   # score real site results against frozen labels
```

### Test

Verified: lint plus 161 tests pass, about 2 minutes in the dev image.

```bash
tools/check
```

## Known limitations

- Broken links are found only among the pages the crawl reads (10 at most). Links to other sites are not checked.
- The words the checks look for are English, and phone numbers are read in the US format.
- A site that blocks bots or needs a login gets no score. A new kind of block page that looks like a normal site could still be missed, so look at the screenshot before you trust a surprising result.
- Phrases, trackers, cookie notices, parking pages and builder titles are matched against lists of known ones. A wording the lists do not know is missed: fair test 4 missed a host's "upload your website" page this way.
- A button is called dead when its link goes nowhere and clicking it changes nothing on the page. Up to 4 such buttons are clicked to make sure; a script that answers only after a longer wait can still cause a false alarm.
- Tap to call is judged for the whole site: a number that is plain text on one page is not flagged when another page has a call link.
- Two phone numbers side by side are taken as offered on purpose, even with no word on which to call.
- A map error is seen only when Google Maps shows one of its known messages in English.
- No outdated design score: that needs a vision model and is a judgment code cannot verify.

## License

MIT, see [LICENSE](LICENSE).
