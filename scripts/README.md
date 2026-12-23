# Catalog data pipeline

Builds `src/data/catalog.json`, the dataset behind the Agent Skills Catalog UI, from public GitHub
repositories that publish agent skills (`SKILL.md` packages). It is deterministic and uses no LLMs.

```powershell
npx tsx scripts/build-catalog.ts          # fetch (or reuse the cache), build, validate, write
npx tsx scripts/validate-catalog.ts       # validate an existing src/data/catalog.json
npx vitest run scripts                    # unit tests (offline, about one second)
npx tsc -p scripts/tsconfig.json          # type-check the scripts
```

A cold run (all repositories cloned) takes about 40 seconds; a cached run takes about 10.

## Flags

| Flag | Effect |
| --- | --- |
| `--refresh` | Re-fetch every repository and the skills.sh homepage (one request). |
| `--refresh-repos` / `--refresh-installs` | Re-fetch only the repositories, or only the skills.sh homepage. |
| `--offline` | Use the cache only and never touch the network. A repository that is not cached is skipped with a warning. |
| `--out <path>` | Output file. Default `src/data/catalog.json`. |
| `--now <iso>` | Pin `generatedAt`. With a pinned value two runs are byte-identical. |
| `--samples <n>` | Print `n` generated workflows as text, half of them with decisions when there are any. |
| `--explain <id>` | Show how a skill was categorized (repeatable). |

The build writes the file only when the content changed and refuses to write data that fails validation.

## Pipeline

1. **Fetch.** One partial shallow clone per repository into `.cache/repos/<owner>__<repo>`:
   `git clone --depth 1 --filter=blob:none --no-checkout --sparse`, then a non-cone sparse checkout of
   `**/SKILL.md`, so only `SKILL.md` blobs are downloaded even for repositories that weigh hundreds of
   megabytes. Access is anonymous (credential helpers and prompts are disabled), at most four git
   operations run at once, and failures are retried with backoff. A finished clone is moved into place
   with retries because Windows can refuse the rename while antivirus still holds a handle.
2. **Discover.** SKILL.md files in hidden folders, `node_modules`, `fixtures`, `test(s)`, `__tests__`,
   `examples`, and `docs/<locale>` translation mirrors are ignored, as are template placeholders. A
   repository's `include` globs replace those defaults (a matching path bypasses them) and `exclude`
   globs always win.
3. **Parse.** YAML frontmatter via the `yaml` package, with a tolerant line parser when the YAML is
   malformed. Descriptions lose inline-code and bold markers, collapse whitespace, and are capped at 600
   characters on a word boundary (with an ellipsis). The slug is the frontmatter `name` when it is
   slug-like, otherwise the folder name (the repo name for a root SKILL.md). Folders that produce the same
   slug in one repo collapse into the first by path order. Skills without a usable description are skipped.
4. **Merge.** Listings from different repositories merge into one skill when their normalized slug
   (lowercase alphanumerics) matches and the descriptions are identical or similar: token Jaccard of at
   least 0.6 on lowercase word sets without stop words, also checked on the lead of each description
   before a `WHEN:` or `Use when` trigger list. Listings of one repo never merge. The canonical listing is
   chosen by official publisher, then catalog order, then longer description. Same-slug skills that differ
   in meaning stay separate.
5. **Classify.** Each skill gets one category. Keywords from `src/domain/categories.ts` match whole words,
   case-insensitively, and count once per field: 3 for the slug or name, 2 for the topic-bearing parent
   folders, 1 for the description. The highest score wins, ties go to the earlier category, and a score of
   zero means `other`. The boilerplate phrase "this skill" is ignored. Exceptions live in
   `data/category-overrides.json`; use `--explain <id>` to see why a skill landed where it did.
6. **Installs.** `Skill.installs` comes from the skills.sh leaderboard snapshot, matched case-insensitively on
   repo and slug (a canonical listing first, then its merged duplicates). Skills not on the leaderboard get
   `null`.
7. **Workflows.** Curated workflows win. Otherwise a flowchart is generated only when `SKILL.md` holds a
   clear procedure (see below).
8. **Validate and write.** The same `validateCatalog` function powers the build and
   `validate-catalog.ts`.

### Header stats

`listings` counts one per (catalog, repo, slug) after the in-repo collapse; `skills` are the unique skills
after merging; `duplicatesMerged = listings - skills`; `creators` are the distinct repository owners of the
final skills; `catalogs` counts catalogs that contributed at least one listing. Catalogs with no listings
are left out of `sources`.

### Generated workflows

A flowchart is built from a numbered list of at least three items under a workflow-like heading
(`workflow`, `process`, `procedure`, `steps`, `phases`, `instructions`; weaker: `usage`, `quick start`,
`how to`), or from at least three `Step N` / `Phase N` / `N. Title` headings. It is skipped when it
does not look like a procedure: questionnaires, rule sets of "If ..." lines, concept lists, unreadable
labels, or weak signals whose steps are not imperatives. A branch becomes a decision only when an item
reads "If X, A; otherwise B" or opens with a yes/no question; charts are capped at 12 nodes and 3 decisions,
and decisions that would break the budget are flattened. Explicit branches are rare in numbered steps,
so most decisions come from curated entries.

## Configuration

- `data/catalogs.json` lists catalogs in priority order. Each has `id`, `name`, `url`, `description`,
  `license`, and `repos`. A repo is `"owner/name"` or `{ repo, license, include?, exclude?, aliases?, note? }`.
  Use the canonical casing; `aliases` lists former names that the leaderboard may still use.
- `data/category-overrides.json` maps a skill id (`owner/name/slug`) or a `*` pattern to a category id. An exact
  id beats a pattern and a longer pattern beats a shorter one. Entries that match no skill produce a warning.
- `src/domain/publishers.ts` (shared with the UI) decides who is "Official": a repository whose owner is a listed
  first-party publisher, except community collections that such a publisher merely hosts
  (`github/awesome-copilot`). The validator re-checks every skill's flag against these rules, and it also requires
  `slug` and `repo` to be shell-safe because the UI offers `npx skills add <repo> --skill <slug>` for copying.
- `data/curated-workflows.json` maps a skill id to a hand-made `Workflow`. Entries are validated when
  loaded, and they win over generated charts.

**Add a catalog or repository:** add it to `catalogs.json`, run the build, and check the summary table for
the SKILL.md count, what was filtered, and the warnings. Record the license and why the repo belongs.
**Add a curated workflow:** add the skill id to `curated-workflows.json` following the existing entry;
`npx tsx scripts/validate-catalog.ts` and the build both reject broken charts.

## Data sources and attribution

Skill names, descriptions, and the text behind workflow labels belong to their authors. The dataset stores
only short metadata (descriptions capped at 600 characters) and always links back to the source repository;
skill content is not redistributed. To remove a publisher, delete its repository from `catalogs.json`.

| Catalog | Repositories (license) |
| --- | --- |
| Anthropic Skills | anthropics/skills (per skill: Apache-2.0, or source-available for docx, pdf, pptx, xlsx) |
| OpenAI Skills | openai/skills (per skill; no top-level license file) |
| Microsoft Skills | microsoft/azure-skills (MIT), microsoft/skills (MIT) |
| GitHub Awesome Copilot | github/awesome-copilot (MIT) |
| Vercel Skills | vercel-labs/agent-skills (no top-level license file), vercel-labs/skills (MIT), vercel-labs/agent-browser (Apache-2.0) |
| Google Workspace CLI | googleworkspace/cli (Apache-2.0) |
| MiniMax Skills | MiniMax-AI/skills (MIT) |
| Community Collections | alirezarezvani/claude-skills, K-Dense-AI/scientific-agent-skills, wshobson/agents, obra/superpowers, mattpocock/skills, coreyhaines31/marketingskills, addyosmani/agent-skills, emilkowalski/skills (MIT); heygen-com/hyperframes, cloudflare/skills (Apache-2.0); remotion-dev/skills (no top-level license file) |

The last four community repositories broaden business and marketing, engineering-process, Cloudflare, and
interface-design coverage; each is actively maintained, popular on the leaderboard, and permissively licensed
or first-party. The reasons are recorded per repository in `catalogs.json`.

### The skills.sh snapshot

Install counts come from the top-600 all-time leaderboard that the skills.sh homepage embeds in its
Next.js payload (`self.__next_f.push` chunks). The build requests **only** `https://www.skills.sh/`, once, with
a descriptive User-Agent, and caches it in `.cache/skills-sh/`. It never calls `/api/` or `/search` (disallowed by
its `robots.txt`) and never crawls further pages. The parser decodes every chunk, rejoins objects that were
split across chunks, and fails the build when the result does not look like the leaderboard (fewer than 300
entries, or `vercel-labs/skills` `find-skills` below one million installs). The snapshot's capture time and
size are stored in `installsSnapshot`.

## Known limitations

- Categories are keyword-based, so some skills land in a plausible but not ideal category. Fix them with
  `category-overrides.json` or by tuning the keywords.
- Only skills in the top-600 leaderboard have install counts.
- Same-name skills with different descriptions are kept separate on purpose, so few skills are listed in more
  than one catalog.
- Workflow extraction is conservative: roughly a third of the skills get a chart, and labels are short
  excerpts of the source text.
