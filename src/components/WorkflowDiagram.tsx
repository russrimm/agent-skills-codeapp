import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Workflow } from '../domain/types.ts'
import {
  LABEL_FONT_SIZE,
  LABEL_HEIGHT,
  estimateTextWidth,
  layoutWorkflow,
  type LaidOutNode,
  type TextMeasurer,
} from '../domain/workflowLayout.ts'

/** Default zoom, matching the reference design's fitted view. */
const ZOOM = 0.9
const PADDING_X = 24
const PADDING_Y = 32
const POINT = 16

let canvas: CanvasRenderingContext2D | null | undefined

/** Measures text with the page font when a canvas is available, otherwise estimates. */
const measureText: TextMeasurer = (text, fontSize, fontWeight) => {
  if (canvas === undefined) {
    try {
      canvas = document.createElement('canvas').getContext('2d')
    } catch {
      canvas = null
    }
  }
  if (!canvas) return estimateTextWidth(text, fontSize, fontWeight)
  canvas.font = `${fontWeight} ${fontSize}px "Geist Variable", ui-sans-serif, system-ui, sans-serif`
  const width = canvas.measureText(text).width
  return width > 0 ? width : estimateTextWidth(text, fontSize, fontWeight)
}

/** Re-runs layout once the web font is available so node sizes use real glyph widths. */
function useFontsReady(): boolean {
  const [ready, setReady] = useState(() => typeof document === 'undefined' || !document.fonts)
  useEffect(() => {
    if (ready || !document.fonts) return
    let cancelled = false
    Promise.all([document.fonts.load('500 15px "Geist Variable"'), document.fonts.load('600 15px "Geist Variable"')])
      .catch(() => undefined)
      .then(() => {
        if (!cancelled) setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [ready])
  return ready
}

function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T | null>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    setWidth(element.clientWidth)
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return { ref, width }
}

function NodeShape({ node }: { node: LaidOutNode }) {
  const { x, y, width: w, height: h, kind } = node
  if (kind === 'decision') {
    const points = [
      [x, y + h / 2],
      [x + POINT, y + 1],
      [x + w - POINT, y + 1],
      [x + w, y + h / 2],
      [x + w - POINT, y + h - 1],
      [x + POINT, y + h - 1],
    ]
    return <polygon points={points.map((p) => p.join(',')).join(' ')} fill="#171717" stroke="#e17100" strokeWidth={1.6} strokeLinejoin="round" />
  }
  if (kind === 'start') return <rect x={x} y={y} width={w} height={h} rx={h / 2} fill="#48a260" />
  if (kind === 'end') return <rect x={x + 1} y={y + 1} width={w - 2} height={h - 2} rx={(h - 2) / 2} fill="#171717" stroke="#48a260" strokeWidth={2} />
  return <rect x={x + 0.75} y={y + 0.75} width={w - 1.5} height={h - 1.5} rx={10} fill="#262626" stroke="#525252" strokeWidth={1.5} />
}

function NodeText({ node }: { node: LaidOutNode }) {
  const cx = node.x + node.width / 2
  const first = node.y + node.height / 2 - ((node.lines.length - 1) * node.lineHeight) / 2
  return (
    <text
      textAnchor="middle"
      dominantBaseline="central"
      fontSize={node.fontSize}
      fontWeight={node.fontWeight}
      fill={node.kind === 'start' ? '#09090b' : '#fafafa'}
    >
      {node.lines.map((line, index) => (
        <tspan key={`${line}-${index}`} x={cx} y={first + index * node.lineHeight}>
          {line}
        </tspan>
      ))}
    </text>
  )
}

interface WorkflowDiagramProps {
  workflow: Workflow
  title: string
}

export const WorkflowDiagram = memo(function WorkflowDiagram({ workflow, title }: WorkflowDiagramProps) {
  const markerId = useId()
  const fontsReady = useFontsReady()
  const { ref, width: containerWidth } = useElementWidth<HTMLDivElement>()

  // Until the web font is available, canvas measurements would use a fallback font.
  const measure = fontsReady ? measureText : estimateTextWidth
  const layout = useMemo(() => layoutWorkflow(workflow, measure), [workflow, measure])

  const available = Math.max(0, containerWidth - PADDING_X * 2)
  // Center on the first node like the reference design; the lighter side gets empty space.
  const half = Math.max(layout.anchorX, layout.width - layout.anchorX)
  const viewWidth = half * 2
  const scale = viewWidth > 0 && available > 0 ? Math.min(ZOOM, available / viewWidth) : ZOOM
  const svgWidth = viewWidth * scale
  const svgHeight = layout.height * scale

  const outline = useMemo(() => {
    const labels = new Map(workflow.nodes.map((node) => [node.id, node.label]))
    return workflow.edges.map((edge) => `${labels.get(edge.from) ?? edge.from}${edge.label ? `, ${edge.label}` : ''}: ${labels.get(edge.to) ?? edge.to}`)
  }, [workflow])

  return (
    <div
      ref={ref}
      className="rounded-2xl border border-white/10 bg-neutral-900"
      style={{
        backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.1) 1px, transparent 1.4px)',
        backgroundSize: '18px 18px',
      }}
    >
      <div style={{ padding: `${PADDING_Y}px ${PADDING_X}px` }} className="flex justify-center">
        {layout.width > 0 && (
          <svg
            role="img"
            aria-label={`Workflow diagram for ${title}`}
            width={svgWidth}
            height={svgHeight}
            viewBox={`${layout.anchorX - half} 0 ${viewWidth} ${layout.height}`}
            className="block overflow-visible font-sans"
          >
            <defs>
              <marker id={markerId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto">
                <path d="M0 0.5 L10 5 L0 9.5 z" fill="#a1a1a1" />
              </marker>
            </defs>
            <g fill="none" stroke="#a1a1a1" strokeWidth={1.5}>
              {layout.edges.map((edge) => (
                <path key={edge.id} d={edge.path} markerEnd={`url(#${markerId})`} />
              ))}
            </g>
            {layout.nodes.map((node) => (
              <g key={node.id}>
                <NodeShape node={node} />
                <NodeText node={node} />
              </g>
            ))}
            {layout.edges.map((edge) => {
              if (!edge.label || !edge.labelWidth) return null
              return (
                <g key={`${edge.id}-label`} transform={`translate(${edge.labelX} ${edge.labelY})`}>
                  <rect
                    x={-edge.labelWidth / 2}
                    y={-LABEL_HEIGHT / 2}
                    width={edge.labelWidth}
                    height={LABEL_HEIGHT}
                    rx={LABEL_HEIGHT / 2}
                    fill="#0a0a0a"
                  />
                  <text textAnchor="middle" dominantBaseline="central" fontSize={LABEL_FONT_SIZE} fontWeight={600} fill="#fafafa">
                    {edge.label}
                  </text>
                </g>
              )
            })}
          </svg>
        )}
      </div>
      <ol className="sr-only" aria-label={`Workflow transitions for ${title}`}>
        {outline.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ol>
    </div>
  )
})
