import React, { useEffect, useRef, useState } from "react"

interface SkillNode {
  name: string
  group: "Languages" | "Development" | "Databases" | "AI/ML" | "Tools"
  color: string
  x: number
  y: number
  z: number
  links: number[]
}

const RAW_NODES: Omit<SkillNode, "x" | "y" | "z">[] = [
  { name: "Python", group: "AI/ML", color: "#e6b87d", links: [1, 2, 3, 4, 8] },
  { name: "PyTorch", group: "AI/ML", color: "#e06d44", links: [0, 2, 3] },
  { name: "Deep Learning", group: "AI/ML", color: "#e06d44", links: [0, 1, 3] },
  { name: "Computer Vision", group: "AI/ML", color: "#e06d44", links: [0, 1, 2] },
  { name: "Scikit-learn", group: "AI/ML", color: "#e6b87d", links: [0, 8] },
  { name: "React", group: "Development", color: "#7be3ee", links: [6, 7, 13] },
  { name: "Node.js", group: "Development", color: "#7be3ee", links: [5, 7, 9, 10] },
  { name: "Express", group: "Development", color: "#7be3ee", links: [5, 6, 9, 10] },
  { name: "FastAPI", group: "Development", color: "#e6b87d", links: [0, 1, 10, 12] },
  { name: "MongoDB", group: "Databases", color: "#588a7a", links: [6, 7] },
  { name: "PostgreSQL", group: "Databases", color: "#588a7a", links: [6, 7, 8] },
  { name: "C++", group: "Languages", color: "#f5f1e8", links: [12, 13] },
  { name: "Docker", group: "Tools", color: "#7be3ee", links: [8, 14, 15] },
  { name: "JavaScript", group: "Languages", color: "#f5f1e8", links: [5, 6, 7] },
  { name: "Linux", group: "Tools", color: "#588a7a", links: [12, 15] },
  { name: "AWS", group: "Tools", color: "#e6b87d", links: [12, 14] },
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
  const [hoveredName, setHoveredName] = useState<string | null>(null)
  const rotRef = useRef({ x: 0.25, y: 0.4, vx: 0.002, vy: 0.005 })
  const dragRef = useRef({ active: false, lastX: 0, lastY: 0 })
  const projectedRef = useRef<{ name: string; x: number; y: number; r: number }[]>([])

  // Distribute nodes evenly on Fibonacci sphere
  const nodesRef = useRef<SkillNode[]>(
    RAW_NODES.map((n, idx) => {
      const phi = Math.acos(1 - (2 * (idx + 0.5)) / RAW_NODES.length)
      const theta = Math.PI * (1 + Math.sqrt(5)) * idx
      const radius = 115
      return {
        ...n,
        x: radius * Math.sin(phi) * Math.cos(theta),
        y: radius * Math.cos(phi),
        z: radius * Math.sin(phi) * Math.sin(theta),
      }
    })
  )

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    let animId = 0

    const render = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = canvas.clientWidth || 340
      const h = canvas.clientHeight || 340
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr
        canvas.height = h * dpr
      }

      ctx.save()
      ctx.scale(dpr, dpr)
      ctx.clearRect(0, 0, w, h)

      const rot = rotRef.current
      if (!dragRef.current.active && !reducedMotion) {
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
      const glow = ctx.createRadialGradient(cx, cy, 12, cx, cy, 150)
      glow.addColorStop(0, "rgba(123, 227, 238, 0.12)")
      glow.addColorStop(0.6, "rgba(88, 138, 122, 0.06)")
      glow.addColorStop(1, "rgba(4, 19, 26, 0)")
      ctx.fillStyle = glow
      ctx.beginPath()
      ctx.arc(cx, cy, 150, 0, Math.PI * 2)
      ctx.fill()

      const projected = nodesRef.current.map((node, idx) => {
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

      const activeTarget = hoveredName ?? highlightedSkill
      const activeIdx = projected.findIndex((p) => p.node.name === activeTarget)

      // Synaptic links
      for (const p of projected) {
        for (const targetIdx of p.node.links) {
          if (targetIdx <= p.idx) continue
          const q = projected[targetIdx]
          const isLit =
            activeIdx === p.idx || activeIdx === targetIdx
          ctx.beginPath()
          ctx.moveTo(p.sx, p.sy)
          ctx.lineTo(q.sx, q.sy)
          ctx.strokeStyle = isLit
            ? "rgba(230, 184, 125, 0.72)"
            : "rgba(194, 204, 200, 0.14)"
          ctx.lineWidth = isLit ? 1.5 : 0.8
          ctx.stroke()
        }
      }

      // Draw back-to-front
      const sorted = [...projected].sort((a, b) => b.z - a.z)
      const hitAreas: { name: string; x: number; y: number; r: number }[] = []

      for (const item of sorted) {
        const depthAlpha = Math.max(0.28, Math.min(1, (140 - item.z) / 230))
        const isActive = item.node.name === activeTarget
        const radius = (isActive ? 6.5 : 4.2) * item.scale

        ctx.beginPath()
        ctx.arc(item.sx, item.sy, radius, 0, Math.PI * 2)
        ctx.fillStyle = item.node.color
        ctx.globalAlpha = isActive ? 1 : depthAlpha
        ctx.fill()

        ctx.font = `${isActive ? "600 13px" : "500 11px"} "Plus Jakarta Sans", sans-serif`
        ctx.textAlign = "center"
        ctx.fillStyle = isActive ? "#e6b87d" : "#f5f1e8"
        ctx.fillText(item.node.name, item.sx, item.sy - radius - 6)
        ctx.globalAlpha = 1

        hitAreas.push({ name: item.node.name, x: item.sx, y: item.sy, r: 20 })
      }

      projectedRef.current = hitAreas
      ctx.restore()
      if (!reducedMotion && !document.hidden) {
        animId = requestAnimationFrame(render)
      }
    }

    render()
    return () => cancelAnimationFrame(animId)
  }, [hoveredName, highlightedSkill])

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
    <div className="rounded-2xl bg-deep-teal/85 border border-ivory/12 p-4 flex flex-col items-center">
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
