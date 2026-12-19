import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Grip, Maximize2, Minimize2, Minus, X } from 'lucide-react'
import { IconButton } from './ui'

type Bounds = { x: number; y: number; width: number; height: number }

export type FloatingWindowBounds = Partial<Bounds>

function constrain(rect: Bounds, host: HTMLElement) {
  const width = Math.min(host.clientWidth, Math.max(365, rect.width))
  const height = Math.min(host.clientHeight, Math.max(250, rect.height))
  return {
    width, height,
    x: Math.max(0, Math.min(rect.x, host.clientWidth - width)),
    y: Math.max(0, Math.min(rect.y, host.clientHeight - height)),
  }
}

interface Props {
  title: string
  layer: number
  minimized: boolean
  focus: () => void
  minimize: () => void
  close: () => void
  children: ReactNode
  className?: string
  bodyClassName?: string
  initialBounds?: FloatingWindowBounds
  closeLabel?: string
}

export function FloatingWindow({ title, layer, minimized, focus, minimize, close, children,
  className = '', bodyClassName = '', initialBounds, closeLabel = 'Close editor' }: Props) {
  const ref = useRef<HTMLElement>(null)
  const [maximized, maximize] = useState(false)
  const [rect, setRect] = useState<Bounds>()
  const offset = useRef((layer % 6) * 26)
  const drag = useRef<{ x: number; y: number; rect: Bounds; resize: boolean } | null>(null)
  const initialWidth = initialBounds?.width ?? 650
  const initialHeight = initialBounds?.height
  const initialX = initialBounds?.x
  const initialY = initialBounds?.y
  useLayoutEffect(() => {
    const host = ref.current!.parentElement!
    const adjust = () => setRect(current => constrain(current ?? {
      x: initialX ?? host.clientWidth - initialWidth - 24 - offset.current,
      y: initialY ?? 18 + offset.current,
      width: initialWidth,
      height: initialHeight ?? Math.min(690, host.clientHeight - 40),
    }, host))
    adjust()
    const observer = new ResizeObserver(adjust)
    observer.observe(host)
    return () => observer.disconnect()
  }, [initialHeight, initialWidth, initialX, initialY])

  function start(event: PointerEvent, resize = false) {
    if (!rect || maximized || event.button !== 0 || (event.target as Element).closest('button')) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { x: event.clientX, y: event.clientY, rect, resize }
  }

  function move(event: PointerEvent) {
    const origin = drag.current
    if (!origin) return
    const dx = event.clientX - origin.x
    const dy = event.clientY - origin.y
    const { x, y, width, height } = origin.rect
    const host = ref.current!.parentElement!
    setRect(constrain(origin.resize
      ? { x, y, width: Math.min(width + dx, host.clientWidth - x), height: Math.min(height + dy, host.clientHeight - y) }
      : { x: x + dx, y: y + dy, width, height }, host))
  }

  const geometry = maximized ? { inset: 0 } : { left: rect?.x, top: rect?.y, width: rect?.width, height: rect?.height }
  return <section role="dialog" aria-label={title} ref={ref} hidden={minimized} className={`floating ${className}`.trim()}
    style={{ ...geometry, zIndex: 30 + layer }} onPointerDownCapture={focus} onFocusCapture={focus}
    onPointerMove={move} onLostPointerCapture={() => { drag.current = null }}>
    <header onPointerDown={event => start(event)}>
      <Grip /><strong className="truncate">{title}</strong>
      <IconButton label="Minimize" icon={Minus} onClick={minimize} />
      <IconButton label={maximized ? 'Restore' : 'Maximize'} icon={maximized ? Minimize2 : Maximize2}
        onClick={() => maximize(!maximized)} />
      <IconButton label={closeLabel} icon={X} onClick={close} />
    </header>
    <div className={`editor-body ${bodyClassName}`.trim()}>{children}</div>
    {!maximized && <span className="resize-corner" onPointerDown={event => start(event, true)} />}
  </section>
}
