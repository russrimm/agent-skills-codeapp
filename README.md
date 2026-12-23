# Agent Skills Catalog

A searchable catalog of agent skills (`SKILL.md` packages for coding agents), built as a
[Power Apps code app](https://learn.microsoft.com/power-apps/developer/code-apps/overview) with React,
TypeScript, and Vite. It recreates an existing application from a screenshot and is ready to publish with the
Power Apps CLI (`pa`).

![Agent Skills Catalog showing the Find Skills skill with its workflow diagram](docs/screenshot.png)

## What it does

- **Search** every skill by name, task, or publisher (press **Ctrl+K**). While you search, results are ranked by
  best match in a flat list; clear the search and the default view returns. A grouping or sort that you pick
  yourself always wins.
- **Browse** 18 categories in the sidebar. The counts follow the current search and filters.
- **Group** by category, publisher, or catalog. **Sort** by most installed, name, or most listed. **Filter** by
  catalog and by creator (the creator menu is searchable).
- **Inspect** a skill: install command with one-click copy, publisher and Official badge, install count, a link
  to the source, and a workflow flowchart for skills that describe a clear procedure.
- **Use it anywhere**: three columns on wide screens, two panes on tablets, and a categories drawer plus a detail
  overlay on phones. Controls are keyboard operable and labeled for screen readers.

The checked-in dataset has 2,092 skills from 9 public catalogs, including skills.sh (see [The data](#the-data)).

## Quick start

You need [Node.js](https://nodejs.org/) 20.19 or later (the current LTS release is recommended).

```powershell
npm install
npm run dev          # http://localhost:5173
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Starts the Vite dev server. |
| `npm run build` | Type-checks the app, the Vite config, and the data scripts, then builds to `dist/`. |
| `npm run preview` | Serves the production build locally. |
| `npm run typecheck` | Runs `tsc -b` for every TypeScript project. |
| `npm run lint` | Runs ESLint (React hooks, React Refresh, and accessibility rules). |
| `npm test` | Runs all unit and component tests once (Vitest, jsdom, Testing Library). |
| `npm run catalog:build` | Rebuilds `src/data/catalog.json`, reusing cloned repositories from `.cache/`. |
| `npm run catalog:refresh` | Same, but fetches every repository and the install-count snapshot again. |
| `npm run catalog:validate` | Validates the existing `src/data/catalog.json` without rebuilding it. |

## Publish as a Power Apps code app

The project was scaffolded from the official
[Vite template](https://github.com/microsoft/PowerAppsCodeApps/tree/main/templates/vite), so it already includes
the `@microsoft/power-apps` package and the `@microsoft/power-apps-vite` plugin (which makes asset paths
relative, as the hosting model requires). The catalog is bundled static JSON, so the app needs no connectors.

**Before you start**

- A Power Platform environment where an admin has turned on **Enable code apps**
  (Power Platform admin center > Manage > Environments > your environment > Settings > Product > Features).
- A Power Apps Premium license (or one of the other options listed in the
  [code apps requirements](https://learn.microsoft.com/power-apps/developer/code-apps/overview#license-end-users-with-power-apps-premium))
  for everyone who runs the app.
- [Node.js](https://nodejs.org/) LTS and Git. The Power Apps CLI is a pinned dev dependency (`@microsoft/power-apps-cli`), so `npm install`
  provides it and you run it as `npx pa ...`. A global install also works:
  `npm install --global @microsoft/power-apps-cli`.

**Publish to your environment**

```powershell
npm install
npx pa auth login                # sign in once; add --device-code on a machine without a browser
npx pa app init --display-name "Agent Skills Catalog" --environment-id <environment-id>
npx pa app run                   # optional: test locally; open the "Local Play" URL in your tenant's browser profile
npm run build
npx pa app push                  # prints the Power Apps URL for the app
npx pa app share --principal user@contoso.com    # optional; add --access edit to let someone edit
```

`pa app init` creates `power.config.json` with your environment ID and the build settings, and the first push adds
the app ID to it. The file holds no credentials, but its values belong to one tenant, so it is listed in
`.gitignore`. A team that deploys to a fixed environment can remove that line and commit the file. Until you run
`pa app init`, the Vite plugin logs a message about the missing `power.config.json`; that is expected.

**Publish a new version, or publish to more than one environment**

With `power.config.json` in place, `npm run build` followed by `npx pa app push` uploads a new version of the same
app. The file is tied to one environment and one app, and `pa app init` refuses to overwrite it. To use a second
environment without losing the first app's ID, keep one config per environment (every `power.config.*.json` file is
git-ignored) and make the one you want active:

```powershell
Rename-Item power.config.json power.config.dev.json    # keep the first environment's config
npx pa auth login --account you@contoso.com            # sign in to the account that owns the second environment
npx pa app init --display-name "Agent Skills Catalog" --environment-id <second-environment-id>
npm run build
npx pa app push                                        # creates the app in the second environment
Copy-Item power.config.json power.config.prod.json     # keep this environment's config too
```

Afterward, pick an environment by copying its file over `power.config.json`
(`Copy-Item power.config.dev.json power.config.json -Force`), and make that environment's account active with
`npx pa auth switch --account <account>` before you run `npx pa app push` or `npx pa app run`.

**Good to know**

- Compiled assets are served from a publicly accessible endpoint, so keep sensitive data out of the app. The
  catalog contains only public metadata.
- To read the skills from Dataverse or SharePoint instead of the bundled file, add the data source with
  `pa app add data-source` (see
  [Add data sources to your code app](https://learn.microsoft.com/power-apps/developer/code-apps/how-to/connect-to-data))
  and replace `loadCatalog` in `src/data/loadCatalog.ts`. The rest of the app depends only on the `CatalogData`
  type in `src/domain/types.ts`.
- Code apps do not support Power Platform Git integration or Power Apps for Windows. See the
  [limitations](https://learn.microsoft.com/power-apps/developer/code-apps/overview#limitations) for the full list.

## The data

`src/data/catalog.json` is generated by a deterministic pipeline (no LLMs) from public GitHub repositories:

| Catalog | Source |
| --- | --- |
| Anthropic Skills | `anthropics/skills` |
| OpenAI Skills | `openai/skills` |
| Microsoft Skills | `microsoft/azure-skills`, `microsoft/skills` |
| GitHub Awesome Copilot | `github/awesome-copilot` |
| Vercel Skills | `vercel-labs/agent-skills`, `vercel-labs/skills`, `vercel-labs/agent-browser` |
| Google Workspace CLI | `googleworkspace/cli` |
| MiniMax Skills | `MiniMax-AI/skills` |
| Community Collections | Eleven independent and product-team repositories |
| skills.sh | Its all-time leaderboard (the top 600 skills), resolved through each skill's GitHub repository |

The pipeline merges skills that appear in more than one catalog, assigns each skill a category from keywords,
reads install counts from a leaderboard snapshot, and extracts a workflow flowchart when the skill documents a
step-by-step procedure. Run `npm run catalog:build` to regenerate the file after editing the sources in
`scripts/data/catalogs.json`.

- **skills.sh** supplies the install counts and the ninth catalog. Its API needs a Vercel OIDC token, so the build
  reads the one page that skills.sh publishes for visitors: the all-time top 600 on its homepage. It requests only
  that homepage, once, and never calls the paths that its `robots.txt` disallows. Each skill on the leaderboard is
  then read from its own GitHub repository. Skills outside the top 600 are not listed and show no count.
- **Official** marks skills that a vendor publishes from its own repository. Community collections are not
  badged, even when a vendor hosts them (for example, `github/awesome-copilot`).
- **Attribution.** Names and descriptions belong to their authors. The dataset stores short metadata only and links
  every skill back to its source; skill content is not redistributed. Sources, licenses, and the full pipeline
  are described in [`scripts/README.md`](scripts/README.md).
- **Safety.** The validator requires every skill's `slug` and `repo` to be shell-safe, because the UI offers an
  `npx skills add` command for copying.

## Project layout

```text
src/
  components/   Header, Sidebar, ResultsPane, FilterBar, SkillList, DetailPane, WorkflowDiagram, AboutDialog, ui/
  domain/       Pure, tested logic: types, categories, search/sort/group (query.ts), publishers, workflow layout
  data/         loadCatalog.ts and the generated catalog.json
  hooks/        useCatalog, useCopy
  test/         Fixtures, plus a dev-only catalog that reproduces the original screenshot
scripts/        The catalog data pipeline and its tests
docs/           README screenshot
```

The dataset is imported lazily, so the application shell is about 144 kB gzipped and the data loads as a separate
chunk (about 400 kB gzipped).

## Design notes

The interface was calibrated against the original screenshot (1675 by 849 CSS pixels at a device pixel ratio of 1.5)
and matches it to within about a pixel or two for most elements.

- **Type:** Geist Variable for text and the platform monospace stack for commands.
- **Color:** Tailwind v4 neutral and zinc palette on a dark surface, brand green `#48a260`, sky blue for the
  verified badge, and amber for decision nodes.
- **Reference state:** in development, open `/?fixture=reference` to load a fixture with the same counts as the
  screenshot (2,085 skills). The fixture is removed from production builds.
- **Flowcharts** are laid out with dagre. Node placement can differ slightly from the original, which centers each
  node under its parent.

## Known limitations

- The original application's data source is unknown, so this dataset is an independent aggregation. The sidebar
  and header counts reflect it (74 creators here, against 396 in the original screenshot).
- The catalog is in English, so skills whose descriptions are written mostly in another script are left out: 27 today,
  mostly Lark's Chinese-language skills. The build summary names each one, and `MIN_LATIN_SHARE` in
  `scripts/lib/language.ts` sets the cutoff.
- skills.sh coverage stops at the top 600 skills on its leaderboard, because the rest of its directory is only
  available through an API that needs a Vercel OIDC token. About 90 leaderboard entries are skipped because their
  skill was renamed or removed since the snapshot (the build summary lists each one).
- Categories come from keywords and are a guide, not a classification you can rely on. Fix an individual skill in
  `scripts/data/category-overrides.json`.
- Generated flowcharts rarely contain decisions, because numbered steps seldom spell out branches. Add a
  hand-made chart to `scripts/data/curated-workflows.json` when a skill deserves one.

## License

The code in this repository is released under the [MIT License](LICENSE). It was scaffolded from the
[Power Apps code apps Vite template](https://github.com/microsoft/PowerAppsCodeApps/tree/main/templates/vite),
which is also MIT licensed (Copyright (c) Microsoft Corporation).

The catalog data (skill names and descriptions) comes from the public repositories listed in
[`scripts/README.md`](scripts/README.md). It remains the property of its authors and is not covered by this
license, so check each source for its terms.
