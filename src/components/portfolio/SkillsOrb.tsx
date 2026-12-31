import React, { useEffect, useMemo, useRef, useState } from "react"
import { PORTFOLIO_DATA } from "../../data/portfolioData"
import { useReducedMotion } from "../../hooks/useReducedMotion"

interface SkillNode {
  name: string
  group: string
  colorVar: string
  x: number
  y: number
  z: number
  links: number[]
}

const GROUP_COLOR_VAR: Record<string, string> = {
  Languages: "--orb-ivory",
  Development: "--color-glacial",
  Databases: "--orb-sage",
  "AI/ML": "--orb-coral",
  Tools: "--orb-sunlight",
}

const SKILL_EDGES: [string, string][] = [
  ["C", "C++"],
  ["C++", "Python"],
  ["C++", "Linux"],
  ["JavaScript", "React"],
  ["JavaScript", "Node.js"],
  ["JavaScript", "Express"],
  ["React", "Node.js"],
  ["Node.js", "Express"],
  ["Node.js", "MongoDB"],
  ["Node.js", "PostgreSQL"],
  ["Express", "MongoDB"],
  ["Express", "PostgreSQL"],
  ["Python", "FastAPI"],
  ["Python", "PyTorch"],
  ["Python", "Scikit-learn"],
  ["Python", "Deep Learning"],
  ["Python", "Computer Vision"],
  ["FastAPI", "PostgreSQL"],
  ["FastAPI", "Docker"],
  ["PyTorch", "Deep Learning"],
  ["PyTorch", "Computer Vision"],
  ["Deep Learning", "Computer Vision"],
  ["Scikit-learn", "FastAPI"],
  ["Git", "Docker"],
  ["Git", "Linux"],
  ["Docker", "Linux"],
  ["Docker", "AWS"],
  ["Linux", "AWS"],
]

interface SkillsOrbProps {
  highlightedSkill: string | null
  onSelectSkill: (name: string | null) => void
}

export const SkillsOrb: React.FC<SkillsOrbProps> = ({
  highlightedSkill,
  onSelectSkill,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const reducedMotion = useReducedMotion()
  const [hoveredName, setHoveredName] = useState<string | null>(null)

  const hoveredRef = useRef<string | null>(null)
  const highlightedRef = useRef<string | null>(null)
  const rotRef = useRef({ x: 0.25, y: 0.4, vx: 0.002, vy: 0.0045 })
  const dragRef = useRef({ active: false, lastX: 0, lastY: 0 })
  const projectedRef = useRef<{ name: string; x: number; y: number; r: number }[]>([])
  const drawOnceRef = useRef<(() => void) | null>(null)

  hoveredRef.current = hoveredName
  highlightedRef.current = highlightedSkill

  // Derive every node directly from PORTFOLIO_DATA.skills on a Fibonacci sphere
  const nodes = useMemo<SkillNode[]>(() => {
    const flat = PORTFOLIO_DATA.skills.flatMap((group) =>
      group.items.map((name) => ({ name, group: group.category }))
    )
    const indexByName = new Map(flat.map((item, idx) => [item.name, idx]))
    const links: number[][] = flat.map(() => [])

    for (const [a, b] of SKILL_EDGES) {
      const ia = indexByName.get(a)
      const ib = indexByName.get(b)
      if (ia === undefined || ib === undefined) continue
      if (!links[ia].includes(ib)) links[ia].push(ib)
      if (!links[ib].includes(ia)) links[ib].push(ia)
    }

    const radius = 112
    return flat.map((item, idx) => {
      const phi = Math.acos(1 - (2 * (idx + 0.5)) / flat.length)
      const theta = Math.PI * (1 + Math.sqrt(5)) * idx
      return {
        name: item.name,
        group: item.group,
        colorVar: GROUP_COLOR_VAR[item.group] ?? "--orb-ivory",
        x: radius * Math.sin(phi) * Math.cos(theta),
        y: radius * Math.cos(phi),
        z: radius * Math.sin(phi) * Math.sin(theta),
        links: links[idx],
      }
    })
  }, [])

  // Repaint on selection/hover changes even when reduced motion is active
  useEffect(() => {
    drawOnceRef.current?.()
  }, [hoveredName, highlightedSkill])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const styles = getComputedStyle(document.documentElement)
    const readVar = (name: string) => styles.getPropertyValue(name).trim()

    const palette = {
      ivory: readVar("--orb-ivory"),
      sunlight: readVar("--orb-sunlight"),
      glowInner: readVar("--color-orb-glow-inner"),
      glowMid: readVar("--color-orb-glow-mid"),
      glowOuter: readVar("--color-orb-glow-outer"),
      link: readVar("--color-orb-link"),
      linkActive: readVar("--color-orb-link-active"),
      fontSans: readVar("--orb-font-sans"),
      byVar: new Map(
        Object.values(GROUP_COLOR_VAR).map((v) => [v, readVar(v)])
      ),
    }

    let animId = 0
    let disposed = false

    const renderFrame = (advanceRotation: boolean) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = canvas.clientWidth || 340
      const h = canvas.clientHeight || 340
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr)
        canvas.height = Math.round(h * dpr)
      }

      ctx.save()
      ctx.scale(dpr, dpr)
      ctx.clearRect(0, 0, w, h)

      const rot = rotRef.current
      if (advanceRotation && !dragRef.current.active && !reducedMotion) {
        rot.y += rot.vy
        rot.x += rot.vx * 0.4
      }

      const cosY = Math.cos(rot.y)
      const sinY = Math.sin(rot.y)
      const cosX = Math.cos(rot.x)
      const sinX = Math.sin(rot.x)
      const cx = w / 2
      const cy = h / 2

      // Soft abyssal glow behind orb
      const glow = ctx.createRadialGradient(cx, cy, 12, cx, cy, 148)
      glow.addColorStop(0, palette.glowInner)
      glow.addColorStop(0.6, palette.glowMid)
      glow.addColorStop(1, palette.glowOuter)
      ctx.fillStyle = glow
      ctx.beginPath()
      ctx.arc(cx, cy, 148, 0, Math.PI * 2)
      ctx.fill()

      const projected = nodes.map((node, idx) => {
        const x1 = node.x * cosY + node.z * sinY
        const z1 = -node.x * sinY + node.z * cosY
        const y2 = node.y * cosX - z1 * sinX
        const z2 = node.y * sinX + z1 * cosX
        const p = 320 / (320 + z2)
        return {
          idx,
          node,
          sx: cx + x1 * p,
          sy: cy + y2 * p,
          z: z2,
          scale: p,
        }
      })

      const activeTarget = hoveredRef.current ?? highlightedRef.current
      const activeIdx = projected.findIndex((p) => p.node.name === activeTarget)

      // Synaptic links
      for (const p of projected) {
        for (const targetIdx of p.node.links) {
          if (targetIdx <= p.idx) continue
          const q = projected[targetIdx]
          const isLit = activeIdx === p.idx || activeIdx === targetIdx
          ctx.beginPath()
          ctx.moveTo(p.sx, p.sy)
          ctx.lineTo(q.sx, q.sy)
          ctx.strokeStyle = isLit ? palette.linkActive : palette.link
          ctx.lineWidth = isLit ? 1.5 : 0.8
          ctx.stroke()
        }
      }

      // Draw back-to-front
      const sorted = [...projected].sort((a, b) => b.z - a.z)
      const hitAreas: { name: string; x: number; y: number; r: number }[] = []

      for (const item of sorted) {
        const depthAlpha = Math.max(0.3, Math.min(1, (140 - item.z) / 230))
        const isActive = item.node.name === activeTarget
        const radius = (isActive ? 6.5 : 4.2) * item.scale

        ctx.beginPath()
        ctx.arc(item.sx, item.sy, radius, 0, Math.PI * 2)
        ctx.fillStyle = palette.byVar.get(item.node.colorVar) ?? palette.ivory
        ctx.globalAlpha = isActive ? 1 : depthAlpha
        ctx.fill()

        ctx.font = `${isActive ? "600 13px" : "500 11px"} ${palette.fontSans}`
        ctx.textAlign = "center"
        ctx.fillStyle = isActive ? palette.sunlight : palette.ivory
        ctx.fillText(item.node.name, item.sx, item.sy - radius - 6)
        ctx.globalAlpha = 1

        hitAreas.push({ name: item.node.name, x: item.sx, y: item.sy, r: 20 })
      }

      projectedRef.current = hitAreas
      ctx.restore()
    }

    drawOnceRef.current = () => renderFrame(false)

    const tick = () => {
      if (disposed || document.hidden) return
      renderFrame(true)
      if (!reducedMotion) {
        animId = requestAnimationFrame(tick)
      }
    }

    const onVisibilityChange = () => {
      cancelAnimationFrame(animId)
      if (!document.hidden && !reducedMotion && !disposed) {
        animId = requestAnimationFrame(tick)
      }
    }

    renderFrame(false)
    if (!reducedMotion && !document.hidden) {
      animId = requestAnimationFrame(tick)
    }
    document.addEventListener("visibilitychange", onVisibilityChange)

    return () => {
      disposed = true
      drawOnceRef.current = null
      cancelAnimationFrame(animId)
      document.removeEventListener("visibilitychange", onVisibilityChange)
    }
  }, [nodes, reducedMotion])

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const lx = e.clientX - rect.left
    const ly = e.clientY - rect.top

    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.lastX
      const dy = e.clientY - dragRef.current.lastY
      dragRef.current.lastX = e.clientX
      dragRef.current.lastY = e.clientY
      rotRef.current.y += dx * 0.008
      rotRef.current.x += dy * 0.008
      if (reducedMotion) drawOnceRef.current?.()
      return
    }

    let found: string | null = null
    for (const h of projectedRef.current) {
      if (Math.hypot(lx - h.x, ly - h.y) <= h.r) {
        found = h.name
        break
      }
    }
    setHoveredName(found)
  }

  const handlePointerUp = () => {
    dragRef.current.active = false
  }

  const handleClick = () => {
    if (hoveredName) {
      onSelectSkill(highlightedSkill === hoveredName ? null : hoveredName)
    }
  }

  return (
    <div className="underwater-panel rounded-2xl p-4 flex flex-col items-center">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          dragRef.current.active = false
          setHoveredName(null)
        }}
        onClick={handleClick}
        aria-label="Interactive 3D skill constellation sphere. Drag to rotate or click a node."
        className="w-full max-w-[340px] h-[320px] cursor-grab active:cursor-grabbing"
      />
      <p className="text-xs text-ivory-subtle mt-1">
        Drag to rotate or hover a skill node
      </p>
    </div>
  )
}
