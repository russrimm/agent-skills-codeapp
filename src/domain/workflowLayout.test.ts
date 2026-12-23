import { describe, expect, it } from 'vitest'
import curated from '../../scripts/data/curated-workflows.json'
import type { Workflow } from './types.ts'
import { countSteps, estimateTextWidth, layoutWorkflow, pointBelowStart, smoothPath, wrapLabel } from './workflowLayout.ts'

const findSkills = curated['vercel-labs/skills/find-skills'] as Workflow

describe('wrapLabel', () => {
  it('wraps long labels at the maximum text width for the node kind', () => {
    const { lines } = wrapLabel('User asks for a skill or how to do X', estimateTextWidth, 'start')
    expect(lines.length).toBeGreaterThan(1)
    expect(lines.join(' ')).toBe('User asks for a skill or how to do X')
  })

  it('lets step labels use more width than start labels', () => {
    const label = 'Identify the domain and the task'
    expect(wrapLabel(label, estimateTextWidth, 'step').lines.length).toBeLessThanOrEqual(wrapLabel(label, estimateTextWidth, 'start').lines.length)
  })

  it('truncates labels that need more than three lines', () => {
    const { lines } = wrapLabel(Array.from({ length: 60 }, () => 'word').join(' '), estimateTextWidth, 'step')
    expect(lines).toHaveLength(3)
    expect(lines[2].endsWith('…')).toBe(true)
  })
})

describe('layoutWorkflow', () => {
  const layout = layoutWorkflow(findSkills)
  const byId = new Map(layout.nodes.map((n) => [n.id, n]))

  it('lays out every node and edge', () => {
    expect(layout.nodes).toHaveLength(findSkills.nodes.length)
    expect(layout.edges).toHaveLength(findSkills.edges.length)
    expect(layout.width).toBeGreaterThan(0)
    expect(layout.height).toBeGreaterThan(0)
  })

  it('places the diagram inside a zero-origin box that contains all nodes', () => {
    for (const node of layout.nodes) {
      expect(node.x).toBeGreaterThanOrEqual(0)
      expect(node.y).toBeGreaterThanOrEqual(0)
      expect(node.x + node.width).toBeLessThanOrEqual(layout.width + 0.01)
      expect(node.y + node.height).toBeLessThanOrEqual(layout.height + 0.01)
    }
  })

  it('flows top to bottom: every edge target is below its source', () => {
    for (const edge of findSkills.edges) {
      const from = byId.get(edge.from)!
      const to = byId.get(edge.to)!
      expect(to.y).toBeGreaterThan(from.y)
    }
  })

  it('keeps nodes on the same rank from overlapping', () => {
    const nodes = layout.nodes
    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        const a = nodes[i]
        const b = nodes[j]
        const overlapX = a.x < b.x + b.width && b.x < a.x + a.width
        const overlapY = a.y < b.y + b.height && b.y < a.y + a.height
        expect(overlapX && overlapY).toBe(false)
      }
    }
  })

  it('draws a path for each edge and positions branch labels near the source', () => {
    for (const edge of layout.edges) {
      expect(edge.path.startsWith('M ')).toBe(true)
      expect(edge.path).toContain(' C ')
    }
    const no = layout.edges.find((e) => e.label === 'No')!
    const source = byId.get(no.from)!
    expect(no.labelY).toBeGreaterThan(source.y + source.height - 1)
  })

  it('handles an empty workflow', () => {
    expect(layoutWorkflow({ nodes: [], edges: [] })).toEqual({ width: 0, height: 0, anchorX: 0, nodes: [], edges: [] })
  })

  it('keeps branches in the order their edges are listed, with the first branch on the left', () => {
    for (const decision of findSkills.nodes.filter((n) => n.kind === 'decision')) {
      const targets = findSkills.edges.filter((e) => e.from === decision.id).map((e) => byId.get(e.to)!)
      const centers = targets.map((t) => t.x + t.width / 2)
      expect(centers[0]).toBeLessThan(centers[1])
    }
  })

  it('fills the pill width when a start label wraps', () => {
    const start = layout.nodes.find((n) => n.kind === 'start')!
    expect(start.lines.length).toBeGreaterThan(1)
    expect(start.width).toBe(212)
  })

  it('reports the horizontal center of the first node', () => {
    const start = layout.nodes[0]
    expect(layout.anchorX).toBeCloseTo(start.x + start.width / 2, 1)
  })
})

describe('curve helpers', () => {
  const points = [
    { x: 0, y: 0 },
    { x: 100, y: 100 },
  ]

  it('builds a vertical-tangent cubic path', () => {
    expect(smoothPath(points)).toBe('M 0 0 C 0 50, 100 50, 100 100')
    expect(smoothPath([])).toBe('')
  })

  it('finds a point a fixed drop below the start and uses the midpoint on short edges', () => {
    const long = pointBelowStart([{ x: 0, y: 0 }, { x: 100, y: 200 }], 20)
    expect(long.y).toBeCloseTo(20, 0)
    const short = pointBelowStart([{ x: 0, y: 0 }, { x: 10, y: 20 }], 20)
    expect(short.y).toBeCloseTo(10, 0)
    expect(pointBelowStart([], 20)).toEqual({ x: 0, y: 0 })
  })
})

describe('countSteps', () => {
  it('counts step and decision nodes like the detail header does', () => {
    expect(countSteps(findSkills)).toEqual({ steps: 5, decisions: 3 })
  })
})
