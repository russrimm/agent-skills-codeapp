# Catalog data pipeline

Builds `src/data/catalog.json`, the dataset behind the Agent Skills Catalog UI, from public GitHub
repositories that publish agent skills (`SKILL.md` packages). It is deterministic and uses no LLMs.

```powershell
npx tsx scripts/build-catalog.ts          # fetch (or reuse the cache), build, validate, write
npx tsx scripts/validate-catalog.ts       # validate an existing src/data/catalog.json
npx vitest run scripts                    # unit tests (offline, about two seconds)
npx tsc -p scripts/tsconfig.json          # type-check the scripts
```

A cold run (about ninety repositories cloned) takes under a minute (48 s measured); a cached run takes about 10
seconds. The summary ends with the time each phase took.

## Flags

| Flag | Effect |
| --- | --- |
| `--refresh` | Re-fetch every repository and the skills.sh homepage (one request). |
| `--refresh-repos` / `--refresh-installs` | Re-fetch only the repositories (configured ones and those found through the skills.sh leaderboard), or only the skills.sh homepage. |
| `--offline` | Use the cache only and never touch the network. A repository that is not cached is skipped with a warning; without a cached skills.sh homepage the skills.sh catalog is left out and install counts are empty. |
| `--out <path>` | Output file. Default `src/data/catalog.json`. |
| `--now <iso>` | Pin `generatedAt`. With a pinned value two runs are byte-identical. |
| `--samples <n>` | Print `n` generated workflows as text, half of them with decisions when there are any. |
| `--explain <id>` | Show how a skill was categorized (repeatable). |

The build writes the file only when the content changed and refuses to write data that fails validation.

## Pipeline

1. **Snapshot.** The skills.sh homepage is loaded from the cache (or fetched once, see below) and its
   leaderboard is parsed. It comes first because it supplies install counts and names the extra repositories that
   the skills.sh catalog needs.
2. **Fetch.** One partial shallow clone per repository into `.cache/repos/<owner>__<repo>`: the configured
   repositories plus every repository on the leaderboard that no catalog lists:
   `git clone --depth 1 --filter=blob:none --no-checkout --sparse`, then a non-cone sparse checkout of
   `**/SKILL.md`, so only `SKILL.md` blobs are downloaded even for repositories that weigh hundreds of
   megabytes. Access is anonymous (credential helpers and prompts are disabled), at most four git
   operations run at once, and failures are retried with backoff, except a clone that git refuses for a
   missing, private, or renamed repository, which cannot succeed. A finished clone is moved into place
   with retries because Windows can refuse the rename while antivirus still holds a handle.
3. **Discover.** SKILL.md files in hidden folders, `node_modules`, `fixtures`, `test(s)`, `__tests__`,
   `examples`, and `docs/<locale>` translation mirrors are ignored, as are template placeholders. A
   repository's `include` globs replace those defaults (a matching path bypasses them) and `exclude`
   globs always win.
4. **Parse.** YAML frontmatter via the `yaml` package, with a tolerant line parser when the YAML is
   malformed. Descriptions lose inline-code and bold markers, collapse whitespace, and are capped at 600
   characters on a word boundary (with an ellipsis). The slug is the frontmatter `name` when it is
   slug-like, otherwise the folder name (the repo name for a root SKILL.md). Folders that produce the same
   slug in one repo collapse into the first by path order. Skills without a usable description are skipped, and
   so are skills whose description is written mostly in another script (fewer than 80% of its letters are Latin),
   because the catalog is in English; the build summary names each leaderboard skill it skips for that reason.
5. **Expand the leaderboard.** Every leaderboard entry becomes a listing of the `skills-sh` catalog:
   - An entry in a repository that another catalog lists copies the listing already discovered there
     (description, folder, body, branch, repo size), found by exact slug and then by the normalized slug the
     merge step uses. Former repository names (`aliases`) and any casing match.
   - An entry in any other repository takes the skill from that repository's own discovery, using the default
     rules. Only skills that the leaderboard names are kept; the rest of such a repository is not listed.
   - A leaderboard-confirmed skill may bypass the repository's `include`/`exclude` globs and the hidden-folder
     rule (a skill that only ships under `.claude/skills/`). It never bypasses the test, fixture, example,
     dependency, and translation rules, or the placeholder and missing-description filters.
   - Entries that cannot be found are skipped, counted, and listed with a reason in the build summary:
     the skill was renamed or removed since the snapshot, the repository could not be cloned (not found,
     private, or renamed), or the skill only exists in an ignored folder or is filtered out. A skipped entry
     never fails the build.
6. **Merge.** Listings from different repositories merge into one skill when their normalized slug
   (lowercase alphanumerics) matches and the descriptions are identical or similar: token Jaccard of at
   least 0.6 on lowercase word sets without stop words, also checked on the lead of each description
   before a `WHEN:` or `Use when` trigger list. The same skill (same repo and slug) listed by several catalogs,
   the skills.sh copies above, always merges, whatever the descriptions say. Different skills of one repo never
   merge. The canonical listing is chosen by official publisher, then catalog order, then longer description,
   so a skills.sh copy never outranks its original. `catalogs` lists the canonical listing's catalog first,
   then the others in `catalogs.json` order. Same-slug skills that differ in meaning stay separate.
7. **Classify.** Each skill gets one category. Keywords from `src/domain/categories.ts` match whole words,
   case-insensitively, and count once per field: 3 for the slug or name, 2 for the topic-bearing parent
   folders, 1 for the description. The highest score wins, ties go to the earlier category, and a score of
   zero means `other`. The boilerplate phrase "this skill" is ignored. Exceptions live in
   `data/category-overrides.json`; use `--explain <id>` to see why a skill landed where it did.
8. **Installs.** `Skill.installs` comes from the skills.sh leaderboard snapshot, matched case-insensitively on
   repo and slug (a canonical listing first, then its merged duplicates). Skills not on the leaderboard get
   `null`.
9. **Workflows.** Curated workflows win. Otherwise a flowchart is generated only when `SKILL.md` holds a
   clear procedure (see below).
10. **Validate and write.** The same `validateCatalog` function powers the build and
    `validate-catalog.ts`.

### Header stats

`listings` counts one per (catalog, repo, slug) after the in-repo collapse, so every skills.sh copy is a
listing; `skills` are the unique skills after merging; `duplicatesMerged = listings - skills`; `creators` are the
distinct repository owners of the final skills; `catalogs` counts catalogs that contributed at least one
listing. Catalogs with no listings are left out of `sources`.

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
  One catalog may set `"leaderboard": true` instead of listing repos. It is filled from the skills.sh snapshot
  (`repos` stays empty), it must be the last catalog so that its copies never outrank the originals, and it is
  left out of the output when no snapshot is available. Every other catalog needs at least one repo.
- `data/category-overrides.json` maps a skill id (`owner/name/slug`) or a `*` pattern to a category id. An exact
  id beats a pattern and a longer pattern beats a shorter one. Entries that match no skill produce a warning.
- `src/domain/publishers.ts` (shared with the UI) decides who is "Official": a repository whose owner is a listed
  first-party publisher, except community collections that such a publisher merely hosts
  (`github/awesome-copilot`). The validator re-checks every skill's flag against these rules, and it also requires
  `slug` and `repo` to be shell-safe because the UI offers `npx skills add <repo> --skill <slug>` for copying.
  Leaderboard sources are lowercase, so a publisher that only the leaderboard knows shows its lowercase login
  until it has an entry there (an owner that a catalog already spells differently adopts that spelling).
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
| skills.sh | The repositories behind leaderboard entries that no other catalog lists (about seventy today), each under its own license; a skill's source link leads to it |

The last four community repositories broaden business and marketing, engineering-process, Cloudflare, and
interface-design coverage; each is actively maintained, popular on the leaderboard, and permissively licensed
or first-party. The reasons are recorded per repository in `catalogs.json`.

### skills.sh policy and limits

[skills.sh](https://skills.sh/) is the open directory of agent skills. The build uses it for two things: install
counts, and the `skills-sh` catalog, which lists the skills of its all-time leaderboard.

- **One request.** The build requests **only** `https://www.skills.sh/`, once, with a descriptive User-Agent, and
  caches it in `.cache/skills-sh/` (`home.html` and `home.meta.json`). It never requests `/official`, `/trending`,
  the sitemap, or per-skill pages, and it never calls `/api/`, `/search`, `/internal/`, or `/debug-security/`,
  which its `robots.txt` disallows. Later runs read the cache; `--refresh-installs` is the only way to repeat the
  request.
- **Why not the API.** The API needs a Vercel OIDC token that this project does not have, and `robots.txt` disallows
  `/api/` anyway. The homepage already embeds the top-600 all-time leaderboard in its Next.js payload
  (`self.__next_f.push` chunks), which is all the catalog needs. The parser decodes every chunk, rejoins objects
  that were split across chunks, and fails the build when the result does not look like the leaderboard (fewer
  than 300 entries, or `vercel-labs/skills` `find-skills` below one million installs). The capture time and entry
  count are stored in `installsSnapshot`.
- **Everything else is GitHub.** Each leaderboard entry names a GitHub repository and skill. The skill itself is read
  from an anonymous partial clone of that repository (no token, no GitHub API), so descriptions, folders, and
  workflows come from the repository, never from skills.sh.
- **Limits.** Only the top 600 skills are listed; skills outside the leaderboard are not. The snapshot is a point in
  time, so entries whose skill was renamed or removed since (the leaderboard counts all-time installs under old
  names) are skipped and reported in the build summary. Skills in a repository that the leaderboard lists, but that
  are not on the leaderboard themselves, are not added. `repoSkillCount` is the size of the whole repository.
- **Attribution.** Skill content belongs to the authors, and every skill links to its source repository. The catalog
  credits skills.sh as the source of the ranking and the install counts; it reuses nothing else from the site.
  The site's terms say that skill content belongs to its authors, and that for its public API reasonable use,
  including caching, is encouraged. This project does not use the API; a single cached request for the public
  homepage keeps the load negligible.

## Known limitations

- Categories are keyword-based, so some skills land in a plausible but not ideal category. Fix them with
  `category-overrides.json` or by tuning the keywords.
- Descriptions written mostly in another script (Chinese, Japanese, Korean, Russian, Arabic) are left out because
  the catalog is in English: 27 skills today, 23 of them Lark's. The test looks at script, not language, so it
  cannot detect another Latin-script language; none occurs in the current sources. The cutoff is `MIN_LATIN_SHARE`
  in `scripts/lib/language.ts`. Letters flatter English (a Chinese character is a whole word), which is why the
  cutoff is 80%: mostly Chinese descriptions that name English products score 0.5 to 0.65, and English ones with a
  few Chinese trigger words score 0.93 or more.
- Only skills in the top-600 leaderboard have install counts, and installs are not summed across duplicates.
- The skills.sh copies make a skill appear in two catalogs. Other duplicates stay rare because same-name skills
  with different descriptions are kept separate on purpose.
- Workflow extraction is conservative: roughly a third of the skills get a chart, and labels are short
  excerpts of the source text.
