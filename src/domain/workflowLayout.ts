import dagre from '@dagrejs/dagre'
import type { Workflow, WorkflowNodeKind } from './types.ts'

/** Returns the rendered width of `text` in CSS pixels. */
export type TextMeasurer = (text: string, fontSize: number, fontWeight: number) => number

export interface LaidOutNode {
  id: string
  kind: WorkflowNodeKind
  /** Top-left corner in layout space. */
  x: number
  y: number
  width: number
  height: number
  lines: string[]
  fontSize: number
  fontWeight: number
  lineHeight: number
}

export interface LaidOutEdge {
  id: string
  from: string
  to: string
  label?: string
  /** Width of the label pill; present when `label` is. */
  labelWidth?: number
  /** SVG path data in layout space. */
  path: string
  labelX: number
  labelY: number
}

export interface WorkflowLayout {
  width: number
  height: number
  /** Horizontal center of the first node, used to center the diagram on its starting point. */
  anchorX: number
  nodes: LaidOutNode[]
  edges: LaidOutEdge[]
}

interface Point {
  x: number
  y: number
}

interface NodeStyle {
  fontSize: number
  fontWeight: number
  lineHeight: number
  /** Labels wrap when a line would exceed this width. */
  maxTextWidth: number
  paddingX: number
  paddingY: number
  border: number
  /** When a label wraps, the node fills this width (like a CSS box with max-width). */
  wrappedWidth?: number
}

const NODE_STYLES: Readonly<Record<WorkflowNodeKind, NodeStyle>> = {
  start: { fontSize: 15, fontWeight: 600, lineHeight: 18.75, maxTextWidth: 140, paddingX: 36, paddingY: 10, border: 0, wrappedWidth: 212 },
  step: { fontSize: 15, fontWeight: 500, lineHeight: 20, maxTextWidth: 230, paddingX: 29, paddingY: 9, border: 1 },
  decision: { fontSize: 15, fontWeight: 600, lineHeight: 20, maxTextWidth: 200, paddingX: 30, paddingY: 9, border: 1 },
  end: { fontSize: 15, fontWeight: 500, lineHeight: 20, maxTextWidth: 136, paddingX: 30, paddingY: 9, border: 1, wrappedWidth: 198 },
}

export function nodeStyle(kind: WorkflowNodeKind): NodeStyle {
  return NODE_STYLES[kind]
}

const MAX_LINES = 3
const POINT = 16
const MIN_NODE_WIDTH = 96

/** Branch label ("Yes"/"No") pill metrics, shared with the renderer. */
export const LABEL_FONT_SIZE = 13
export const LABEL_HEIGHT = 21
const LABEL_PADDING = 14

export function labelWidth(label: string, measure: TextMeasurer): number {
  return Math.ceil(measure(label, LABEL_FONT_SIZE, 600)) + LABEL_PADDING
}

/** How far below its source an edge label sits (the middle of short edges), in layout pixels. */
const LABEL_DROP = 20

export interface LayoutOptions {
  nodesep: number
  ranksep: number
  edgesep: number
  ranker?: 'network-simplex' | 'tight-tree' | 'longest-path'
  align?: 'UL' | 'UR' | 'DL' | 'DR'
}

const DEFAULT_OPTIONS: LayoutOptions = { nodesep: 36, ranksep: 40, edgesep: 18 }

/** Rough fallback when no canvas is available (for example in unit tests). */
export const estimateTextWidth: TextMeasurer = (text, fontSize) => text.length * fontSize * 0.54

export function wrapLabel(label: string, measure: TextMeasurer, kind: WorkflowNodeKind): { lines: string[]; width: number } {
  const style = NODE_STYLES[kind]
  const words = label.trim().split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (current && measure(candidate, style.fontSize, style.fontWeight) > style.maxTextWidth) {
      lines.push(current)
      current = word
    } else {
      current = candidate
    }
  }
  if (current) lines.push(current)
  if (lines.length > MAX_LINES) {
    lines.length = MAX_LINES
    lines[MAX_LINES - 1] = `${lines[MAX_LINES - 1].replace(/[\s.,;:]+$/, '')}…`
  }
  const width = Math.max(0, ...lines.map((line) => measure(line, style.fontSize, style.fontWeight)))
  return { lines, width }
}

function nodeSize(kind: WorkflowNodeKind, textWidth: number, lineCount: number): { width: number; height: number } {
  const style = NODE_STYLES[kind]
  const height = lineCount * style.lineHeight + style.paddingY * 2 + style.border * 2
  if (kind === 'decision') return { width: Math.ceil(textWidth + style.paddingX * 2 + POINT * 2), height }
  if (style.wrappedWidth && lineCount > 1) return { width: style.wrappedWidth, height }
  return { width: Math.max(MIN_NODE_WIDTH, Math.ceil(textWidth + style.paddingX * 2 + style.border * 2)), height }
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}

/** Chains vertical-tangent cubic curves through the routed points so edges flow smoothly. */
export function smoothPath(points: readonly Point[]): string {
  const [first, ...rest] = points
  if (!first) return ''
  let d = `M ${round(first.x)} ${round(first.y)}`
  let previous = first
  for (const point of rest) {
    const dy = (point.y - previous.y) / 2
    d += ` C ${round(previous.x)} ${round(previous.y + dy)}, ${round(point.x)} ${round(point.y - dy)}, ${round(point.x)} ${round(point.y)}`
    previous = point
  }
  return d
}

function sampleCurve(points: readonly Point[], samplesPerSegment = 24): Point[] {
  const out: Point[] = []
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i]
    const b = points[i + 1]
    const dy = (b.y - a.y) / 2
    for (let s = i === 0 ? 0 : 1; s <= samplesPerSegment; s += 1) {
      const t = s / samplesPerSegment
      const u = 1 - t
      // Cubic Bezier with control points (a.x, a.y + dy) and (b.x, b.y - dy).
      out.push({
        x: u * u * u * a.x + 3 * u * u * t * a.x + 3 * u * t * t * b.x + t * t * t * b.x,
        y: u * u * u * a.y + 3 * u * u * t * (a.y + dy) + 3 * u * t * t * (b.y - dy) + t * t * t * b.y,
      })
    }
  }
  return out
}

/**
 * Point on the curve `drop` pixels below its start, or the midpoint when the edge is shorter
 * than twice that. Keeps branch labels close to their decision node.
 */
export function pointBelowStart(points: readonly Point[], drop: number): Point {
  const samples = sampleCurve(points)
  const start = samples[0]
  if (!start) return { x: 0, y: 0 }
  const end = samples[samples.length - 1]
  const target = start.y + Math.min(drop, (end.y - start.y) / 2)
  for (let i = 1; i < samples.length; i += 1) {
    if (samples[i].y >= target) {
      const span = samples[i].y - samples[i - 1].y || 1
      const f = (target - samples[i - 1].y) / span
      return {
        x: samples[i - 1].x + (samples[i].x - samples[i - 1].x) * f,
        y: target,
      }
    }
  }
  return end
}

export function countSteps(workflow: Workflow): { steps: number; decisions: number } {
  let steps = 0
  let decisions = 0
  for (const node of workflow.nodes) {
    if (node.kind === 'step') steps += 1
    else if (node.kind === 'decision') decisions += 1
  }
  return { steps, decisions }
}

/**
 * Dagre does not honor the order edges are listed in, so decisions can come out with "No" on the
 * right. Mirror the whole diagram when most branch pairs are reversed.
 */
function shouldMirror(workflow: Workflow, centers: ReadonlyMap<string, number>): boolean {
  const targets = new Map<string, string[]>()
  for (const edge of workflow.edges) {
    const list = targets.get(edge.from) ?? []
    list.push(edge.to)
    targets.set(edge.from, list)
  }
  let ordered = 0
  let reversed = 0
  for (const list of targets.values()) {
    for (let i = 0; i < list.length - 1; i += 1) {
      const delta = (centers.get(list[i + 1]) ?? 0) - (centers.get(list[i]) ?? 0)
      if (delta > 0) ordered += 1
      else if (delta < 0) reversed += 1
    }
  }
  return reversed > ordered
}

export function layoutWorkflow(
  workflow: Workflow,
  measure: TextMeasurer = estimateTextWidth,
  options: Partial<LayoutOptions> = {},
): WorkflowLayout {
  if (workflow.nodes.length === 0) return { width: 0, height: 0, anchorX: 0, nodes: [], edges: [] }

  const settings = { ...DEFAULT_OPTIONS, ...options }
  const graph = new dagre.graphlib.Graph()
  graph.setGraph({
    rankdir: 'TB',
    nodesep: settings.nodesep,
    ranksep: settings.ranksep,
    edgesep: settings.edgesep,
    marginx: 0,
    marginy: 0,
    ...(settings.ranker ? { ranker: settings.ranker } : {}),
    ...(settings.align ? { align: settings.align } : {}),
  })
  graph.setDefaultEdgeLabel(() => ({}))

  const lines = new Map<string, string[]>()
  for (const node of workflow.nodes) {
    const wrapped = wrapLabel(node.label, measure, node.kind)
    lines.set(node.id, wrapped.lines)
    graph.setNode(node.id, nodeSize(node.kind, wrapped.width, wrapped.lines.length))
  }
  for (const edge of workflow.edges) graph.setEdge(edge.from, edge.to)

  dagre.layout(graph)

  const centers = new Map(workflow.nodes.map((node) => [node.id, graph.node(node.id).x]))
  const mirror = shouldMirror(workflow, centers)
  const flipWidth = graph.graph().width ?? 0
  const fx = (x: number) => (mirror ? flipWidth - x : x)

  const placedNodes = workflow.nodes.map((node) => {
    const placed = graph.node(node.id)
    return { node, x: fx(placed.x) - placed.width / 2, y: placed.y - placed.height / 2, width: placed.width, height: placed.height }
  })
  const routedEdges = workflow.edges.map((edge, index) => ({
    edge,
    index,
    points: ((graph.edge(edge.from, edge.to)?.points ?? []) as Point[]).map((p) => ({ x: fx(p.x), y: p.y })),
  }))

  // Curves can bulge past the node bounds, so measure the final extent from both.
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const grow = (x: number, y: number) => {
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
  }
  for (const n of placedNodes) {
    grow(n.x, n.y)
    grow(n.x + n.width, n.y + n.height)
  }
  for (const e of routedEdges) for (const p of sampleCurve(e.points, 8)) grow(p.x, p.y)

  const nodes: LaidOutNode[] = placedNodes.map((n) => {
    const style = NODE_STYLES[n.node.kind]
    return {
      id: n.node.id,
      kind: n.node.kind,
      x: round(n.x - minX),
      y: round(n.y - minY),
      width: n.width,
      height: n.height,
      lines: lines.get(n.node.id) ?? [n.node.label],
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      lineHeight: style.lineHeight,
    }
  })

  const edges: LaidOutEdge[] = routedEdges.map(({ edge, index, points }) => {
    const shifted = points.map((p) => ({ x: p.x - minX, y: p.y - minY }))
    const label = pointBelowStart(shifted, LABEL_DROP)
    return {
      id: `${edge.from}->${edge.to}#${index}`,
      from: edge.from,
      to: edge.to,
      label: edge.label,
      labelWidth: edge.label ? labelWidth(edge.label, measure) : undefined,
      path: smoothPath(shifted),
      labelX: round(label.x),
      labelY: round(label.y),
    }
  })

  const first = nodes[0]
  return {
    width: round(maxX - minX),
    height: round(maxY - minY),
    anchorX: round(first.x + first.width / 2),
    nodes,
    edges,
  }
}
