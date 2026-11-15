import React, { useEffect, useRef } from "react"
import { Sparkles, Layers, Terminal, Cpu } from "lucide-react"

export const HeroVisual: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    let animId: number
    let angleX = 0.4
    let angleY = 0.6
    let targetSpeedX = 0.003
    let targetSpeedY = 0.006

    // Golden ratio for icosahedron vertices
    const phi = (1 + Math.sqrt(5)) / 2
    const baseVertices = [
      [-1, phi, 0],
      [1, phi, 0],
      [-1, -phi, 0],
      [1, -phi, 0],
      [0, -1, phi],
      [0, 1, phi],
      [0, -1, -phi],
      [0, 1, -phi],
      [phi, 0, -1],
      [phi, 0, 1],
      [-phi, 0, -1],
      [-phi, 0, 1],
    ]

    // Scale
    const scale = 58
    const vertices = baseVertices.map(([x, y, z]) => {
      const len = Math.sqrt(x * x + y * y + z * z)
      return [(x / len) * scale, (y / len) * scale, (z / len) * scale]
    })

    // Edges connecting vertices with distance threshold
    const edges: [number, number][] = []
    for (let i = 0; i < vertices.length; i++) {
      for (let j = i + 1; j < vertices.length; j++) {
        const dx = vertices[i][0] - vertices[j][0]
        const dy = vertices[i][1] - vertices[j][1]
        const dz = vertices[i][2] - vertices[j][2]
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz)
        if (dist < scale * 1.15) {
          edges.push([i, j])
        }
      }
    }

    let mouseX = 0
    let mouseY = 0
    let isHovered = false

    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect()
      const x = e.clientX - rect.left - rect.width / 2
      const y = e.clientY - rect.top - rect.height / 2
      mouseX = x / rect.width
      mouseY = y / rect.height
    }

    const handleMouseEnter = () => {
      isHovered = true
    }

    const handleMouseLeave = () => {
      isHovered = false
      mouseX = 0
      mouseY = 0
    }

    canvas.addEventListener("mousemove", handleMouseMove)
    canvas.addEventListener("mouseenter", handleMouseEnter)
    canvas.addEventListener("mouseleave", handleMouseLeave)

    const render = () => {
      const w = canvas.width
      const h = canvas.height
      const cx = w / 2
      const cy = h / 2

      ctx.clearRect(0, 0, w, h)

      // Dynamic rotation with mouse influence
      if (isHovered) {
        angleY += targetSpeedY + mouseX * 0.03
        angleX += targetSpeedX + mouseY * 0.03
      } else {
        angleY += targetSpeedY
        angleX += targetSpeedX
      }

      const cosY = Math.cos(angleY)
      const sinY = Math.sin(angleY)
      const cosX = Math.cos(angleX)
      const sinX = Math.sin(angleX)

      // Project vertices
      const projected = vertices.map(([x, y, z]) => {
        // Rotate Y
        const x1 = x * cosY + z * sinY
        const z1 = -x * sinY + z * cosY
        // Rotate X
        const y2 = y * cosX - z1 * sinX
        const z2 = y * sinX + z1 * cosX

        // Perspective
        const fov = 260
        const p = fov / (fov + z2)
        return {
          x: cx + x1 * p,
          y: cy + y2 * p,
          z: z2,
        }
      })

      // Draw subtle ambient glow ring in center
      const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 110)
      grad.addColorStop(0, "rgba(201, 149, 88, 0.12)")
      grad.addColorStop(1, "rgba(201, 149, 88, 0)")
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(cx, cy, 110, 0, Math.PI * 2)
      ctx.fill()

      // Draw edges
      for (const [i, j] of edges) {
        const v1 = projected[i]
        const v2 = projected[j]
        const avgZ = (v1.z + v2.z) / 2
        const alpha = Math.max(0.12, Math.min(0.85, (avgZ + scale) / (scale * 2)))

        ctx.beginPath()
        ctx.moveTo(v1.x, v1.y)
        ctx.lineTo(v2.x, v2.y)
        ctx.strokeStyle = `rgba(201, 149, 88, ${alpha * 0.65})`
        ctx.lineWidth = 1
        ctx.stroke()
      }

      // Draw vertices
      for (const v of projected) {
        const alpha = Math.max(0.2, Math.min(0.9, (v.z + scale) / (scale * 2)))
        ctx.beginPath()
        ctx.arc(v.x, v.y, 2.2, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(244, 239, 234, ${alpha})`
        ctx.fill()
      }

      animId = requestAnimationFrame(render)
    }

    render()

    return () => {
      cancelAnimationFrame(animId)
      canvas.removeEventListener("mousemove", handleMouseMove)
      canvas.removeEventListener("mouseenter", handleMouseEnter)
      canvas.removeEventListener("mouseleave", handleMouseLeave)
    }
  }, [])

  return (
    <div className="w-full max-w-md rounded-2xl bg-[#121418] border border-[#242732] shadow-2xl overflow-hidden p-6 relative">
      {/* Subtle background glow */}
      <div className="absolute top-0 right-0 w-40 h-40 bg-[#c99558]/5 rounded-full blur-3xl pointer-events-none" />

      {/* Header bar */}
      <div className="flex items-center justify-between pb-4 mb-4 border-b border-[#20232b]">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#c99558]" />
          <span className="text-xs font-mono text-[#f4efea] font-medium">Core Capabilities</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span className="text-[10px] font-mono uppercase text-[#9e9992] tracking-wider">
            Available
          </span>
        </div>
      </div>

      {/* Interactive 3D Canvas */}
      <div className="relative flex flex-col items-center justify-center py-2">
        <canvas
          ref={canvasRef}
          width={280}
          height={200}
          className="cursor-grab active:cursor-grabbing"
          title="Interactive 3D Geometry"
        />
        <span className="text-[10px] font-mono text-[#69655f] tracking-wide mt-1">
          Interactive Vector Field · Drag or Hover
        </span>
      </div>

      {/* Engineering Focus Matrix */}
      <div className="mt-4 pt-4 border-t border-[#20232b] space-y-2.5 text-xs">
        <div className="flex items-center justify-between py-1 px-2.5 rounded-lg bg-[#161820] border border-[#222530]">
          <div className="flex items-center gap-2 text-[#f4efea] font-medium">
            <Cpu className="w-3.5 h-3.5 text-[#c99558]" />
            <span>Full-Stack Systems</span>
          </div>
          <span className="text-[11px] font-mono text-[#9e9992]">React · Node · Python</span>
        </div>

        <div className="flex items-center justify-between py-1 px-2.5 rounded-lg bg-[#161820] border border-[#222530]">
          <div className="flex items-center gap-2 text-[#f4efea] font-medium">
            <Sparkles className="w-3.5 h-3.5 text-[#c99558]" />
            <span>Interactive Graphics</span>
          </div>
          <span className="text-[11px] font-mono text-[#9e9992]">WebGL · Shaders · 3D</span>
        </div>

        <div className="flex items-center justify-between py-1 px-2.5 rounded-lg bg-[#161820] border border-[#222530]">
          <div className="flex items-center gap-2 text-[#f4efea] font-medium">
            <Terminal className="w-3.5 h-3.5 text-[#c99558]" />
            <span>Performance & Tooling</span>
          </div>
          <span className="text-[11px] font-mono text-[#9e9992]">TypeScript · Docker</span>
        </div>
      </div>

      {/* Signature Card Footer */}
      <div className="mt-4 pt-3 border-t border-[#20232b] flex items-center justify-between text-[11px] font-mono text-[#69655f]">
        <span>Precision Engineering</span>
        <span className="text-[#9e9992]">India</span>
      </div>
    </div>
  )
}
