import { describe, expect, it } from 'vitest'
import { CURATED_WORKFLOWS_FILE } from './paths.ts'
import { validateWorkflow } from './validate.ts'
import {
  buildWorkflow,
  cleanInline,
  conditionQuestion,
  extractWorkflow,
  loadCuratedWorkflows,
  parseIfElse,
  parseQuestion,
  renderWorkflow,
  startLabel,
  stepLabel,
} from './workflows.ts'

const labels = (workflow: NonNullable<ReturnType<typeof extractWorkflow>>) => workflow.nodes.map((node) => node.label)
const kinds = (workflow: NonNullable<ReturnType<typeof extractWorkflow>>) => workflow.nodes.map((node) => node.kind)

describe('cleanInline and stepLabel', () => {
  it('strips markdown, links, code ticks, and html tags', () => {
    expect(cleanInline('Run **`npm test`** and see [the docs](https://x.y) <br> ![img](a.png) now')).toBe('Run npm test and see the docs now')
    expect(cleanInline('Copy <file> to <dest>')).toBe('Copy file to dest')
  })

  it('cuts at the first sentence, colon, or dash and uses sentence case', () => {
    expect(stepLabel('**Extract text**: run `pdftotext` on each page.')).toBe('Extract text')
    expect(stepLabel('read the input file. Then continue.')).toBe('Read the input file')
    expect(stepLabel('Step 3: Build the project - this takes a while')).toBe('Build the project')
    expect(stepLabel('Keep e.g. the config and stop.')).toBe('Keep e.g. the config and stop')
  })

  it('shortens long labels at a comma or on a word boundary', () => {
    const long = stepLabel('Inspect the installed version and dataset layout before running anything at all', 48)!
    expect(long.length).toBeLessThanOrEqual(48)
    expect(long.endsWith('…')).toBe(true)
    expect(stepLabel('Inspect the installed version and dataset layout, then continue with everything else')).toBe('Inspect the installed version and dataset layout')
  })

  it('drops dangling brackets, connectors, and non-prose', () => {
    expect(stepLabel('Floating shapes (CSS keyframes: float)')).toBe('Floating shapes')
    expect(stepLabel('Tag the result with [Delegated to')).toBe('Tag the result with')
    expect(stepLabel('Check the generated package and')).toBe('Check the generated package')
    expect(stepLabel('`--`')).toBeNull()
    expect(stepLabel('ab')).toBeNull()
  })
})

describe('startLabel', () => {
  it('turns the trigger clause into "User asks to ..."', () => {
    expect(startLabel('Makes decks. Use when the user asks to create a presentation from notes.')).toBe('User asks to create a presentation from notes')
    expect(startLabel('Use this skill when a user wants to build a dashboard.')).toBe('User asks to build a dashboard')
    expect(startLabel('Use whenever the user asks for a spreadsheet.')).toBe('User asks for a spreadsheet')
  })

  it('handles gerund clauses, WHEN lists, and descriptions without a trigger', () => {
    expect(startLabel('Use when working with Excel files.')).toBe('User is working with Excel files')
    expect(startLabel('Prepare AKS clusters. WHEN: create an AKS cluster, scale nodes')).toBe('User asks to create an AKS cluster')
    expect(startLabel('Converts files between formats.')).toBe('Request matches this skill')
    expect(startLabel('WHEN: AKS bin packing, node scaling')).toBe('Request matches this skill')
  })

  it('never exceeds 50 characters', () => {
    const label = startLabel('Use when the user asks to create a very long presentation about quarterly planning for every department in the company.')
    expect(label.length).toBeLessThanOrEqual(50)
  })
})

describe('branch parsing', () => {
  it('turns conditions into short yes/no questions', () => {
    expect(conditionQuestion('the build fails')).toBe('Does the build fail?')
    expect(conditionQuestion('tests are failing')).toBe('Are tests failing?')
    expect(conditionQuestion('the project has a Dockerfile')).toBe('Does the project have a Dockerfile?')
    expect(conditionQuestion('no tests exist')).toBe('No tests exist?')
    const long = conditionQuestion('the repository contains more than one package manifest at the root')
    expect(long.length).toBeLessThanOrEqual(40)
    expect(long.endsWith('?')).toBe(true)
  })

  it('parses "If X, A; otherwise B" and rejects plain conditionals', () => {
    expect(parseIfElse('If the file is a PDF, extract the text; otherwise convert it first.')).toEqual({
      question: 'Is the file a PDF?',
      yes: 'Extract the text',
      no: 'Convert it first',
    })
    expect(parseIfElse('If tests fail, fix them.')).toBeNull()
    expect(parseIfElse('If x, do a; otherwise do b.')).toBeNull()
  })

  it('recognizes a leading yes/no question only', () => {
    expect(parseQuestion('Is a lockfile present? Use it to pin versions.')).toBe('Is a lockfile present?')
    expect(parseQuestion('What is the goal?')).toBeNull()
    expect(parseQuestion('Run the build.')).toBeNull()
  })
})

describe('extractWorkflow', () => {
  const description = 'Converts PDFs. Use when the user asks to extract text from a PDF.'

  it('builds a linear chart from a numbered list under a workflow heading', () => {
    const body = [
      '# PDF tool',
      '',
      '## Workflow',
      '',
      '1. Read the input file and detect its type.',
      '2. **Extract text**: run `pdftotext` on each page.',
      '3. Clean up the output; remove headers and footers.',
      '4. Write the result to `output.md`.',
      '',
      '## Notes',
      '',
      '1. Not a step list',
    ].join('\n')
    const workflow = extractWorkflow({ description, body })!
    expect(labels(workflow)).toEqual([
      'User asks to extract text from a PDF',
      'Read the input file and detect its type',
      'Extract text',
      'Clean up the output',
      'Write the result to output.md',
      'Task complete',
    ])
    expect(kinds(workflow)).toEqual(['start', 'step', 'step', 'step', 'step', 'end'])
    expect(workflow.nodes.map((node) => node.id)).toEqual(['n1', 'n2', 'n3', 'n4', 'n5', 'n6'])
    expect(workflow.edges.map((edge) => `${edge.from}>${edge.to}`)).toEqual(['n1>n2', 'n2>n3', 'n3>n4', 'n4>n5', 'n5>n6'])
    expect(validateWorkflow(workflow)).toEqual([])
  })

  it('builds a chart from "Step N" headings and ignores code fences', () => {
    const body = [
      '### Step 1: Gather requirements',
      'Ask questions.',
      '```',
      '### Step 9: not a heading',
      '```',
      '### Step 2: Draft the outline',
      '### Step 3: Review with the user',
    ].join('\n')
    const workflow = extractWorkflow({ description: 'No trigger here.', body })!
    expect(labels(workflow)).toEqual(['Request matches this skill', 'Gather requirements', 'Draft the outline', 'Review with the user', 'Task complete'])
  })

  it('turns an "If ..., otherwise ..." item into a decision with Yes and No paths', () => {
    const body = [
      '## Steps',
      '1. Read the config file.',
      '2. If the config has a lockfile, run the frozen install; otherwise run a normal install.',
      '3. Run the tests.',
      '4. Publish the package.',
    ].join('\n')
    const workflow = extractWorkflow({ description, body })!
    expect(kinds(workflow)).toEqual(['start', 'step', 'decision', 'step', 'step', 'step', 'step', 'end'])
    const decision = workflow.nodes.find((node) => node.kind === 'decision')!
    expect(decision.label).toBe('Does the config have a lockfile?')
    const outgoing = workflow.edges.filter((edge) => edge.from === decision.id)
    expect(outgoing.map((edge) => edge.label)).toEqual(['No', 'Yes'])
    const target = (label: string) => workflow.nodes.find((node) => node.id === outgoing.find((edge) => edge.label === label)!.to)!.label
    expect(target('Yes')).toBe('Run the frozen install')
    expect(target('No')).toBe('Run a normal install')
    expect(validateWorkflow(workflow)).toEqual([])
  })

  it('turns a leading yes/no question into a decision that skips the next step on No', () => {
    const body = ['## Workflow', '1. Detect the project type.', '2. Is a lockfile present? Use it to pin versions.', '3. Install the dependencies.', '4. Run the build.'].join('\n')
    const workflow = extractWorkflow({ description, body })!
    const byLabel = (label: string) => workflow.nodes.find((node) => node.label === label)!
    const question = byLabel('Is a lockfile present?')
    const edges = workflow.edges.filter((edge) => edge.from === question.id)
    expect(edges.map((edge) => [edge.label, edge.to])).toEqual([
      ['No', byLabel('Run the build').id],
      ['Yes', byLabel('Install the dependencies').id],
    ])
    expect(validateWorkflow(workflow)).toEqual([])
  })

  it('declines questionnaires, concept lists, and rule sets', () => {
    expect(extractWorkflow({ description, body: '## Process\n1. What is your goal?\n2. Who is the audience?\n3. When is the deadline?' })).toBeNull()
    expect(extractWorkflow({ description, body: '## Process\n1. Event Loop\n2. Coroutines\n3. Tasks' })).toBeNull()
    expect(extractWorkflow({ description, body: '## Steps\n1. If A, do x.\n2. If B, do y.\n3. For C, do z.' })).toBeNull()
  })

  it('needs imperative steps for weaker signals such as a Usage list', () => {
    expect(extractWorkflow({ description, body: '## Usage\n1. Notes on pandas\n2. Notes on numpy\n3. Notes on scipy' })).toBeNull()
    expect(extractWorkflow({ description, body: '## Usage\n1. Install the package\n2. Import the module\n3. Call the function' })).not.toBeNull()
  })

  it('declines lists shorter than three or with unreadable labels', () => {
    expect(extractWorkflow({ description, body: '## Workflow\n1. Do one thing\n2. Do another thing' })).toBeNull()
    expect(extractWorkflow({ description, body: '## Workflow\n1. a=b&c=d\n2. Run the build\n3. Ship it' })).toBeNull()
  })

  it('keeps charts within 12 nodes', () => {
    const items = (count: number) => Array.from({ length: count }, (_, index) => `${index + 1}. Run stage ${'x'.repeat(index + 1)}`)
    expect(extractWorkflow({ description, body: ['## Workflow', ...items(10)].join('\n') })?.nodes).toHaveLength(12)
    expect(extractWorkflow({ description, body: ['## Workflow', ...items(11)].join('\n') })).toBeNull()
  })

  it('drops decisions that would break the node budget instead of dropping the chart', () => {
    const body = [
      '## Steps',
      ...Array.from({ length: 8 }, (_, index) => `${index + 1}. Run stage ${'z'.repeat(index + 1)}.`),
      '9. If the cache is warm, skip the rebuild; otherwise rebuild everything.',
    ].join('\n')
    const workflow = extractWorkflow({ description, body })!
    expect(workflow.nodes.some((node) => node.kind === 'decision')).toBe(false)
    expect(workflow.nodes.length).toBeLessThanOrEqual(12)
  })
})

describe('buildWorkflow and renderWorkflow', () => {
  it('chains steps and renders readable text', () => {
    const workflow = buildWorkflow('Request matches this skill', [
      { kind: 'step', label: 'One' },
      { kind: 'step', label: 'Two' },
      { kind: 'step', label: 'Three' },
    ])
    const text = renderWorkflow(workflow)
    expect(text).toContain('n1 (start) Request matches this skill')
    expect(text).toContain('n3 [step] Two')
    expect(text).toContain('-> n3')
    expect(text).toContain('n5 (end) Task complete')
  })
})

describe('curated workflows', () => {
  it('loads the curated file and every entry satisfies the invariants', () => {
    const curated = loadCuratedWorkflows(CURATED_WORKFLOWS_FILE)
    const findSkills = curated['vercel-labs/skills/find-skills']
    expect(findSkills.nodes.filter((node) => node.kind === 'step')).toHaveLength(5)
    expect(findSkills.nodes.filter((node) => node.kind === 'decision')).toHaveLength(3)
  })
})
