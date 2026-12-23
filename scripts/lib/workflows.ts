import { readFileSync } from 'node:fs'
import type { Workflow, WorkflowEdge, WorkflowNode } from '../../src/domain/types.ts'
import { collapseWhitespace, sentenceCase, truncateAtWord } from './util.ts'
import { validateWorkflow } from './validate.ts'

const MAX_NODES = 12
const MAX_DECISIONS = 3
const MIN_STEPS = 3
const STEP_LABEL_MAX = 48
const START_LABEL_MAX = 50
const QUESTION_LABEL_MAX = 40
const DEFAULT_START_LABEL = 'Request matches this skill'
const END_LABEL = 'Task complete'

// Tiered so that a "Workflow" section wins over a weaker "Usage" or "Quick Start" section.
const STRONG_HEADING = /workflow|process|procedure|steps?|phases?|instructions/i
const WEAK_HEADING = /how (?:it|to)|quick ?start|usage/i

const STEP_HEADING = /^(?:step|phase|stage)\s*(\d+)\b\s*[:.)\-–—]?\s*(.*)$/i
const NUMBERED_HEADING = /^(\d{1,2})[.)]\s+(\S.*)$/
// Titles that make a numbered heading list read like a document outline rather than a procedure.
const OUTLINE_TITLE = /^(?:overview|introduction|intro|background|references?|appendix|license|changelog|faq|resources|summary|conclusion|table of contents)$/i

/** Imperative verbs that open a typical procedure step. */
const STEP_VERBS = new Set(
  (
    'add analyze answer append apply ask assemble assess assign audit authenticate avoid back backup begin benchmark bind build bundle calculate call capture ' +
    'check choose clarify classify clean clear clone close collect commit compare compile complete compose compute configure confirm connect consider consult ' +
    'convert copy count create curate debug decide declare define delete deliver deploy derive describe design detect determine develop diagnose diff discover ' +
    'dispatch display document download draft drop edit enable end ensure enter enumerate establish estimate evaluate examine execute exit expand explain explore ' +
    'export extract fetch fill filter find finalize finish fix flag follow format forward gather generate get give go grab handle hand identify implement import ' +
    'improve include inform initialize initiate inspect install instantiate integrate interview invoke isolate iterate keep launch learn let lint list listen ' +
    'load locate lock log look make map mark match measure merge migrate mine mock monitor move name navigate normalize note notify observe open optimize ' +
    'order organize outline output parse pass patch pick pin plan plot populate post prepare present preserve preview print prioritize probe process produce ' +
    'profile promote prompt propose protect provide publish pull push put query rank read rebuild recommend reconcile record refactor refine register reject ' +
    'release reload remember remove rename render reorder repeat replace reply report request research reset resolve respond restart restore restrict retrieve ' +
    'retry return reuse review revise revert rewrite roll run sample save scaffold scan schedule scope score screen search seed select send separate serialize ' +
    'serve set setup share show sign simplify simulate sketch skip snapshot sort split stage start state stop store stress structure study submit summarize ' +
    'supply survey sync tag take target teach tell test think threat trace track train transform translate trigger trim triage troubleshoot tune turn type ' +
    'understand update upgrade upload use validate verify view visualize wait walk warn watch weigh wire wrap write'
  ).split(' '),
)

interface Line {
  text: string
  fenced: boolean
}

interface Heading {
  level: number
  text: string
  line: number
}

interface Item {
  /** Number given in the source, when the item came from a numbered list or heading. */
  number: number
  /** Text with markdown intact, continuation lines joined by spaces and code fences left out. */
  text: string
}

export interface WorkflowInput {
  description: string
  body: string
}

function scanLines(body: string): Line[] {
  let fence: string | null = null
  return body.split(/\r?\n/).map((text) => {
    const marker = text.match(/^ {0,3}(`{3,}|~{3,})/)?.[1]
    if (fence === null) {
      if (marker) {
        fence = marker[0]
        return { text, fenced: true }
      }
      return { text, fenced: false }
    }
    if (marker && marker[0] === fence) fence = null
    return { text, fenced: true }
  })
}

function findHeadings(lines: readonly Line[]): Heading[] {
  const headings: Heading[] = []
  lines.forEach((line, index) => {
    if (line.fenced) return
    const match = line.text.match(/^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/)
    if (match) headings.push({ level: match[1].length, text: match[2], line: index })
  })
  return headings
}

/** Strips markdown so the text reads as plain prose. */
export function cleanInline(text: string): string {
  return collapseWhitespace(
    text
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
      .replace(/<\/?(?:br|b|i|em|strong|code|kbd|p|div|span|a|ul|ol|li|img|details|summary|h[1-6])\b[^>\n]*>/gi, '')
      .replace(/<([A-Za-z][\w-]*)>/g, '$1')
      .replace(/`+([^`]*)`+/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/(^|[\s(])\*([^*\s][^*]*)\*(?=[\s).,;:!?]|$)/g, '$1$2')
      .replace(/(^|[\s(])_([^_\s][^_]*)_(?=[\s).,;:!?]|$)/g, '$1$2')
      .replace(/~~([^~]+)~~/g, '$1')
      .replace(/^\[[ xX]\]\s*/, ''),
  )
}

/** Index of the earliest place where a sentence, clause, or lead-in ends, or -1. */
function firstBreak(text: string): number {
  const patterns = [/(?<!\b(?:e\.g|i\.e|vs|etc))[.!?](?=\s|$)/, /:(?=\s|$)/, /;(?=\s|$)/, /\s[—–]\s/, /\s-\s/]
  const positions = patterns.map((pattern) => text.search(pattern)).filter((position) => position > 0)
  return positions.length > 0 ? Math.min(...positions) : -1
}

/** Drops a trailing "(" or "[" clause that was cut before its closing bracket. */
function dropDanglingParenthesis(text: string): string {
  const open = Math.max(text.lastIndexOf('('), text.lastIndexOf('['))
  if (open <= 0) return text
  const close = text[open] === '(' ? ')' : ']'
  return text.indexOf(close, open) < 0 ? text.slice(0, open).trimEnd() : text
}

/** Cuts at a comma when one is near the limit, otherwise on a word boundary with an ellipsis. */
function shorten(text: string, max: number): string {
  if (text.length <= max) return text
  const comma = text.lastIndexOf(', ', max)
  if (comma > max * 0.55) return dropDanglingParenthesis(text.slice(0, comma))
  const cut = truncateAtWord(text, max)
  const trimmed = dropDanglingParenthesis(cut.slice(0, -1))
  return trimmed === cut.slice(0, -1) ? cut : truncateAtWord(trimmed, max)
}

/** Short node label for a step: markdown removed, cut at the first sentence or colon, sentence case. */
export function stepLabel(raw: string, max = STEP_LABEL_MAX): string | null {
  let text = cleanInline(raw).replace(/^(?:step|phase|stage)\s*\d+\s*[:.)\-–—]?\s*/i, '')
  const cut = firstBreak(text)
  if (cut > 0) text = text.slice(0, cut)
  text = text.replace(/^["'“”‘’\s]+|["'“”‘’:;,.\s-]+$/g, '').replace(/\s+(?:and|or|then|plus|the|a|an|to|with|for|of|in|on|at|by|from|into|via|using)$/i, '')
  text = dropDanglingParenthesis(text)
  if (text.length < 3 || !/\p{L}/u.test(text)) return null
  return sentenceCase(shorten(text, max))
}

/** True when a label reads as prose rather than a command line, URL, or fragment of code. */
function isReadableLabel(label: string): boolean {
  if (/[=&{}|\\<>]/.test(label)) return false
  const visible = label.replace(/\s/g, '')
  const letters = visible.match(/\p{L}/gu)?.length ?? 0
  return letters / visible.length >= 0.75
}

function startsWithVerb(label: string): boolean {
  const first = label.split(/\s+/)[0].toLowerCase().replace(/[^a-z]/g, '')
  return STEP_VERBS.has(first)
}

const AUXILIARY = /^(?:is|are|was|were|does|do|did|can|could|should|will|would|has|have)\b/i

/** Third-person verb to its base form: "fails" to "fail", "passes" to "pass". */
function baseVerb(verb: string): string {
  const lower = verb.toLowerCase()
  if (/(?:ss|sh|ch|x|z)es$/.test(lower)) return lower.slice(0, -2)
  if (/[^aeiou]ies$/.test(lower)) return `${lower.slice(0, -3)}y`
  return lower.replace(/s$/, '')
}

/** Turns a condition such as "the build fails" into a short yes/no question. */
export function conditionQuestion(condition: string, max = QUESTION_LABEL_MAX): string {
  const text = condition.replace(/[?.!\s]+$/, '')
  const subject = text.match(/^(.+?)\s+(is|are|was|were|can|could|should|will|would)\s+(.+)$/i)
  const having = text.match(/^(.+?)\s+(has|have)\s+(.+)$/i)
  const acting = text.match(/^(.+?)\s+(fails?|passes?|exists?|contains?|matches|works?|succeeds?|errors?)\b(.*)$/i)
  let question = `${text}?`
  if (/^(?:no|not|any|none|neither)\b/i.test(text)) question = `${text}?`
  else if (subject) question = `${subject[2]} ${subject[1]} ${subject[3]}?`
  else if (having) question = `${having[2].toLowerCase() === 'has' ? 'Does' : 'Do'} ${having[1]} have ${having[3]}?`
  else if (acting) {
    const auxiliary = /s$/i.test(acting[2]) ? 'Does' : 'Do'
    question = `${auxiliary} ${acting[1]} ${baseVerb(acting[2])}${acting[3]}?`
  }
  question = sentenceCase(question.replace(/\s+/g, ' '))
  if (question.length <= max) return question
  return `${truncateAtWord(question.slice(0, -1), max - 1, '')}?`
}

interface Branch {
  question: string
  yes: string
  no: string
}

/** "If X, do A; otherwise do B." gives a decision with two labeled paths. Plain "If X, do A" is not a clear branch. */
export function parseIfElse(text: string): Branch | null {
  const match = text.match(/^if\s+(.+?),\s*(?:then\s+)?(.+?)[.;]?\s+(?:otherwise|else|if not|or else)\b[,:]?\s*(.+?)[.]?$/i)
  if (!match) return null
  const [, condition, yesText, noText] = match
  if (condition.split(/\s+/).length < 2 || /\b(?:and|or)$/i.test(condition)) return null
  const yes = stepLabel(yesText)
  const no = stepLabel(noText)
  if (!yes || !no) return null
  return { question: conditionQuestion(condition), yes, no }
}

/** The first sentence of an item when it is a yes/no question, as a label of at most 40 characters. */
export function parseQuestion(text: string): string | null {
  const match = text.match(/^([^.!?]{6,90}\?)(?:\s|$)/)
  if (!match || !AUXILIARY.test(match[1])) return null
  const question = sentenceCase(match[1].trim())
  return question.length <= QUESTION_LABEL_MAX ? question : `${truncateAtWord(question.slice(0, -1), QUESTION_LABEL_MAX - 1, '')}?`
}

/** "User asks to ..." label from the description's trigger clause, or a generic label when there is no clear trigger. */
export function startLabel(description: string): string {
  const when = description.match(/\bwhen\s*:\s*["'“]?([^,"'”;.]+)/i)?.[1]
  const clause = description.match(/\b(?:use|invoke|activate|trigger|apply)(?: this skill| it| me)?(?: when| whenever| if)\s+(.+?)(?:[.;!](?=\s|$)|$)/i)?.[1]
  const fallback = description.match(/\bwhen (?:the )?users?\s+(.+?)(?:[.;!](?=\s|$)|$)/i)?.[1]
  const raw = clause ?? (fallback ? `user ${fallback}` : null)
  const text = raw ? cleanInline(raw) : null

  let label: string | null = null
  if (text) {
    const asks = text.match(/^(?:the |a )?users?\s+(?:asks?|wants?|needs?|requests?|would like|is asking|is trying)(?:\s+(?:you|me|the agent|claude))?\s+(to|for|about)\s+(.+)$/i)
    const asked = text.match(/^(?:asked|requested)\s+(to|for|about)\s+(.+)$/i)
    const mentions = text.match(/^(?:the |a )?users?\s+(mentions?|says?|types?|runs?|uploads?|provides?|shares?)\s+(.+)$/i)
    const needs = text.match(/^(?:you|users?|they|someone)\s+(?:need|want|have|wish)\s+to\s+(.+)$/i)
    const gerund = text.match(/^([a-z]+ing)\s+(.+)$/i)
    if (asks) label = `User asks ${asks[1].toLowerCase()} ${asks[2]}`
    else if (asked) label = `User asks ${asked[1].toLowerCase()} ${asked[2]}`
    else if (mentions) label = `User ${mentions[1].replace(/s$/i, '').toLowerCase()}s ${mentions[2]}`
    else if (needs) label = `User asks to ${needs[1]}`
    else if (gerund) label = `User is ${gerund[1].toLowerCase()} ${gerund[2]}`
  } else if (when && startsWithVerb(when.trim())) {
    label = `User asks to ${when.trim()}`
  }
  if (!label) return DEFAULT_START_LABEL
  return shorten(label.replace(/\s+/g, ' ').replace(/[\s,;:.]+$/, ''), START_LABEL_MAX)
}

interface ListState {
  items: Item[]
  base: number
}

/** Numbered lists (top-level items only) inside the line range, in document order. */
function numberedLists(lines: readonly Line[], from: number, to: number): Item[][] {
  const lists: Item[][] = []
  let current: ListState | null = null
  let previousBlank = false
  const close = () => {
    if (current && current.items.length > 0) lists.push(current.items)
    current = null
  }

  for (let index = from; index < to; index++) {
    const { text, fenced } = lines[index]
    if (fenced) continue
    const blank = text.trim() === ''
    const indent = text.length - text.trimStart().length
    const marker = text.match(/^( {0,3})(\d{1,3})[.)]\s+(\S.*)$/)

    if (marker && (current === null || indent < current.base + 2)) {
      if (current === null) current = { items: [], base: indent }
      current.items.push({ number: Number(marker[2]), text: marker[3] })
    } else if (current !== null && !blank) {
      if (indent > current.base) {
        const last = current.items[current.items.length - 1]
        last.text = `${last.text} ${text.trim()}`
      } else if (previousBlank || /^\s*(?:[-*+]|\d+[.)])\s/.test(text)) {
        close()
      } else {
        const last = current.items[current.items.length - 1]
        last.text = `${last.text} ${text.trim()}`
      }
    }
    previousBlank = blank
  }
  close()
  return lists
}

/** Numbered lists of at least three items under headings that match `tier`, in document order. */
function listsUnderHeadings(lines: readonly Line[], headings: readonly Heading[], tier: RegExp): Item[][] {
  const found: Item[][] = []
  for (const [index, heading] of headings.entries()) {
    if (!tier.test(heading.text)) continue
    const end = headings[index + 1]?.line ?? lines.length
    const list = numberedLists(lines, heading.line + 1, end).find((candidate) => candidate.length >= MIN_STEPS)
    if (list) found.push(list)
  }
  return found
}

/** Headings such as "Step 2: Build" or "4. Deploy" at one level, as the longest run in increasing order. */
function itemsFromHeadings(headings: readonly Heading[], kind: 'step' | 'numbered'): Item[] | null {
  let best: Item[] | null = null
  for (const level of new Set(headings.map((heading) => heading.level))) {
    let run: Item[] = []
    const flush = () => {
      if (run.length >= MIN_STEPS && (best === null || run.length > best.length)) best = run
      run = []
    }
    for (const heading of headings) {
      if (heading.level !== level) continue
      const text = cleanInline(heading.text)
      const match = kind === 'step' ? text.match(STEP_HEADING) : text.match(NUMBERED_HEADING)
      if (!match) continue
      const title = match[2] || text
      if (kind === 'numbered' && OUTLINE_TITLE.test(title.trim())) {
        flush()
        continue
      }
      const number = Number(match[1])
      if (run.length > 0 && number <= run[run.length - 1].number) flush()
      run.push({ number, text: title })
    }
    flush()
  }
  return best
}

type Segment =
  | { kind: 'step'; label: string }
  | { kind: 'branch'; question: string; yes: string; no: string; fallback: string }
  | { kind: 'question'; question: string }

function toSegment(item: Item): Segment | null {
  const text = cleanInline(item.text)
  const label = stepLabel(text)
  if (!label) return null
  const branch = parseIfElse(text)
  if (branch) return { kind: 'branch', ...branch, fallback: label }
  const question = parseQuestion(text)
  if (question) return { kind: 'question', question }
  return { kind: 'step', label }
}

function nodeCount(segments: readonly Segment[]): number {
  return 2 + segments.reduce((total, segment) => total + (segment.kind === 'branch' ? 3 : 1), 0)
}

function decisionCount(segments: readonly Segment[]): number {
  return segments.filter((segment) => segment.kind !== 'step').length
}

function plainStep(segment: Segment): Segment {
  if (segment.kind === 'branch') return { kind: 'step', label: segment.fallback }
  if (segment.kind === 'question') return { kind: 'step', label: segment.question }
  return segment
}

/** Drops the latest decisions until the diagram fits the node and decision budget; null when it still does not fit. */
function fitBudget(segments: Segment[]): Segment[] | null {
  const fitted = [...segments]
  // A trailing question has nothing to branch to.
  const last = fitted.length - 1
  if (last >= 0 && fitted[last].kind === 'question') fitted[last] = plainStep(fitted[last])
  while (decisionCount(fitted) > MAX_DECISIONS || nodeCount(fitted) > MAX_NODES) {
    const index = fitted.findLastIndex((segment) => segment.kind !== 'step')
    if (index < 0) return null
    fitted[index] = plainStep(fitted[index])
  }
  return nodeCount(fitted) <= MAX_NODES ? fitted : null
}

interface Built {
  entry: string
  exits: string[]
}

/** Chains segments linearly and wires decisions; ids are n1, n2, ... in creation order. */
export function buildWorkflow(start: string, segments: readonly Segment[]): Workflow {
  const nodes: WorkflowNode[] = []
  const edges: WorkflowEdge[] = []
  const add = (kind: WorkflowNode['kind'], label: string): string => {
    const id = `n${nodes.length + 1}`
    nodes.push({ id, kind, label })
    return id
  }

  const startId = add('start', start)
  const built: Built[] = segments.map((segment) => {
    if (segment.kind === 'step') {
      const id = add('step', segment.label)
      return { entry: id, exits: [id] }
    }
    if (segment.kind === 'question') {
      const id = add('decision', segment.question)
      return { entry: id, exits: [] }
    }
    const decision = add('decision', segment.question)
    const yes = add('step', segment.yes)
    const no = add('step', segment.no)
    return { entry: decision, exits: [yes, no] }
  })
  const endId = add('end', END_LABEL)

  edges.push({ from: startId, to: built[0].entry })
  segments.forEach((segment, index) => {
    const next = built[index + 1]?.entry ?? endId
    const after = built[index + 2]?.entry ?? endId
    const { entry, exits } = built[index]
    if (segment.kind === 'question') {
      edges.push({ from: entry, to: after, label: 'No' }, { from: entry, to: next, label: 'Yes' })
    } else if (segment.kind === 'branch') {
      edges.push({ from: entry, to: exits[1], label: 'No' }, { from: entry, to: exits[0], label: 'Yes' })
    }
    for (const from of exits) edges.push({ from, to: next })
  })

  const order = new Map(nodes.map((node, index) => [node.id, index]))
  const sorted = edges
    .map((edge, index) => ({ edge, index }))
    .sort((a, b) => order.get(a.edge.from)! - order.get(b.edge.from)! || a.index - b.index)
    .map(({ edge }) => edge)
  return { nodes, edges: sorted }
}

interface Candidate {
  items: Item[]
  /** Share of labels that must open with an imperative verb. Explicit "Step N" headings need none. */
  minVerbShare: number
}

/** Candidate step sources from strongest to weakest signal. */
function candidatesFor(lines: readonly Line[], headings: readonly Heading[]): Candidate[] {
  const candidates: Candidate[] = listsUnderHeadings(lines, headings, STRONG_HEADING).map((items) => ({ items, minVerbShare: 0.34 }))
  const stepped = itemsFromHeadings(headings, 'step')
  if (stepped) candidates.push({ items: stepped, minVerbShare: 0 })
  candidates.push(...listsUnderHeadings(lines, headings, WEAK_HEADING).map((items) => ({ items, minVerbShare: 0.6 })))
  const numbered = itemsFromHeadings(headings, 'numbered')
  if (numbered) candidates.push({ items: numbered, minVerbShare: 0.6 })
  return candidates
}

const CONDITIONAL_START = /^(?:if|when|for|unless|in case|whenever)\b/i

function workflowFrom(candidate: Candidate, description: string): Workflow | null {
  const segments = candidate.items.map(toSegment).filter((segment): segment is Segment => segment !== null)
  if (segments.length < candidate.items.length) return null

  const texts = candidate.items.map((item) => cleanInline(item.text))
  // A list made mostly of questions is a questionnaire, and one made mostly of "If ..." / "For ..." lines is a rule set.
  if (texts.filter((text) => /\?/.test(text.slice(0, 120))).length / texts.length >= 0.4) return null
  if (texts.filter((text) => CONDITIONAL_START.test(text)).length / texts.length >= 0.5) return null

  const labels = segments.map((segment) => (segment.kind === 'step' ? segment.label : segment.kind === 'branch' ? segment.fallback : segment.question))
  if (!labels.every(isReadableLabel)) return null
  if (labels.filter(startsWithVerb).length / labels.length < candidate.minVerbShare) return null

  const fitted = fitBudget(segments)
  if (!fitted) return null
  const workflow = buildWorkflow(startLabel(description), fitted)
  const steps = workflow.nodes.filter((node) => node.kind === 'step').length
  return steps >= MIN_STEPS && validateWorkflow(workflow).length === 0 ? workflow : null
}

/**
 * Derives a flowchart from a SKILL.md body when it holds a clear procedure: a
 * numbered list of at least three items under a workflow-like heading, or at
 * least three "Step N" / "Phase N" / "N. Title" headings. Returns null otherwise.
 */
export function extractWorkflow({ description, body }: WorkflowInput): Workflow | null {
  const lines = scanLines(body)
  const headings = findHeadings(lines)
  for (const candidate of candidatesFor(lines, headings)) {
    const workflow = workflowFrom(candidate, description)
    if (workflow) return workflow
  }
  return null
}

/** Plain-text rendering used by the build summary and the README samples. */
export function renderWorkflow(workflow: Workflow): string {
  const marks = { start: '(start)', step: '[step]', decision: '<decision>', end: '(end)' } as const
  const out: string[] = []
  for (const node of workflow.nodes) {
    out.push(`${node.id} ${marks[node.kind]} ${node.label}`)
    for (const edge of workflow.edges.filter((candidate) => candidate.from === node.id)) {
      out.push(`     ${edge.label ? `${edge.label} ` : ''}-> ${edge.to}`)
    }
  }
  return out.join('\n')
}

export type CuratedWorkflows = Readonly<Record<string, Workflow>>

/** Reads curated workflows keyed by skill id and fails loudly when one breaks the invariants. */
export function loadCuratedWorkflows(file: string): CuratedWorkflows {
  const data: unknown = JSON.parse(readFileSync(file, 'utf8'))
  if (typeof data !== 'object' || data === null || Array.isArray(data)) throw new Error(`${file}: expected an object keyed by skill id`)
  const problems = Object.entries(data).flatMap(([id, workflow]) => validateWorkflow(workflow, id))
  if (problems.length > 0) throw new Error(`Invalid curated workflows:\n  ${problems.join('\n  ')}`)
  return data as CuratedWorkflows
}
