import React, { useEffect, useRef } from "react"

export const BackgroundCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext("2d")
    if (!ctx) return

    let animationFrameId: number
    let width = (canvas.width = window.innerWidth)
    let height = (canvas.height = window.innerHeight)

    const handleResize = () => {
      if (!canvas) return
      width = canvas.width = window.innerWidth
      height = canvas.height = window.innerHeight
    }

    window.addEventListener("resize", handleResize)

    // Subtle ambient dust motes (no harsh connecting lines)
    const particleCount = window.innerWidth < 768 ? 20 : 40
    const particles = Array.from({ length: particleCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.2,
      vy: (Math.random() - 0.5) * 0.2,
      radius: Math.random() * 1.2 + 0.4,
      alpha: Math.random() * 0.25 + 0.08,
    }))

    let mouseX = -1000
    let mouseY = -1000
    let smoothMouseX = -1000
    let smoothMouseY = -1000

    const handleMouseMove = (e: MouseEvent) => {
      mouseX = e.clientX
      mouseY = e.clientY
    }

    const handleMouseLeave = () => {
      mouseX = -1000
      mouseY = -1000
    }

    window.addEventListener("mousemove", handleMouseMove)
    window.addEventListener("mouseleave", handleMouseLeave)

    const render = () => {
      ctx.clearRect(0, 0, width, height)

      // Smooth mouse follow
      if (mouseX > -500) {
        if (smoothMouseX < -500) {
          smoothMouseX = mouseX
          smoothMouseY = mouseY
        } else {
          smoothMouseX += (mouseX - smoothMouseX) * 0.05
          smoothMouseY += (mouseY - smoothMouseY) * 0.05
        }

        // Draw soft cursor ambient spotlight
        const spotGrad = ctx.createRadialGradient(
          smoothMouseX,
          smoothMouseY,
          0,
          smoothMouseX,
          smoothMouseY,
          320
        )
        spotGrad.addColorStop(0, "rgba(201, 149, 88, 0.045)")
        spotGrad.addColorStop(1, "rgba(201, 149, 88, 0)")
        ctx.fillStyle = spotGrad
        ctx.beginPath()
        ctx.arc(smoothMouseX, smoothMouseY, 320, 0, Math.PI * 2)
        ctx.fill()
      }

      // Update and draw floating stardust
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i]
        p.x += p.vx
        p.y += p.vy

        if (p.x < 0) p.x = width
        if (p.x > width) p.x = 0
        if (p.y < 0) p.y = height
        if (p.y > height) p.y = 0

        ctx.beginPath()
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(201, 149, 88, ${p.alpha})`
        ctx.fill()
      }

      animationFrameId = requestAnimationFrame(render)
    }

    render()

    return () => {
      window.removeEventListener("resize", handleResize)
      window.removeEventListener("mousemove", handleMouseMove)
      window.removeEventListener("mouseleave", handleMouseLeave)
      cancelAnimationFrame(animationFrameId)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-0 opacity-60"
      aria-hidden="true"
    />
  )
}
