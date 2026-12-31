import React, { useEffect, useState } from "react"

interface DepthZone {
  id: string
  label: string
  depth: number
}

const ZONES: DepthZone[] = [
  { id: "portfolio-top", label: "Surface Reef", depth: 6 },
  { id: "about", label: "Sunlit Kelp", depth: 16 },
  { id: "projects", label: "Artifact Trench", depth: 28 },
  { id: "experience", label: "Current Drift", depth: 40 },
  { id: "skills", label: "Neural Sphere", depth: 50 },
  { id: "research", label: "Deep Study", depth: 60 },
  { id: "contact", label: "Abyssal Floor", depth: 68 },
]

export const DepthGauge: React.FC = () => {
  const [depthMeters, setDepthMeters] = useState<number>(6)
  const [activeId, setActiveId] = useState<string>("portfolio-top")

  useEffect(() => {
    let rafId = 0
    const update = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
      const progress = Math.max(0, Math.min(1, window.scrollY / maxScroll))
      setDepthMeters(Math.round(6 + progress * 62))

      let current = ZONES[0].id
      const probe = window.scrollY + window.innerHeight * 0.38
      for (const z of ZONES) {
        const el = document.getElementById(z.id)
        if (el && el.offsetTop <= probe) {
          current = z.id
        }
      }
      setActiveId(current)
    }

    const onScroll = () => {
      cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(update)
    }

    update()
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("resize", onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener("scroll", onScroll)
      window.removeEventListener("resize", onScroll)
    }
  }, [])

  const scrollToZone = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" })
  }

  return (
    <aside
      aria-label="Underwater depth navigation"
      className="hidden xl:flex fixed right-6 top-1/2 -translate-y-1/2 z-[var(--z-gauge)] flex-col items-end gap-2"
    >
      <div className="hud-pill px-3 py-1.5 rounded-full text-xs font-medium tabular-nums text-sunlight">
        -{depthMeters}m
      </div>

      <nav aria-label="Depth zones" className="flex flex-col items-end gap-0.5 py-1.5">
        {ZONES.map((z) => {
          const isActive = z.id === activeId
          return (
            <button
              key={z.id}
              type="button"
              onClick={() => scrollToZone(z.id)}
              aria-current={isActive ? "location" : undefined}
              className="group flex items-center gap-2.5 cursor-pointer min-h-8 pl-2"
            >
              <span
                className={`text-xs transition-opacity duration-200 ${
                  isActive
                    ? "text-ivory font-medium opacity-100"
                    : "text-ivory-subtle opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
                }`}
              >
                {z.label}
              </span>
              <span
                aria-hidden="true"
                className={`block w-6 h-1.5 rounded-full origin-right transition-transform duration-200 ${
                  isActive
                    ? "scale-x-100 bg-sunlight"
                    : "scale-x-45 bg-ivory/30 group-hover:scale-x-75 group-hover:bg-ivory/70"
                }`}
              />
            </button>
          )
        })}
      </nav>
    </aside>
  )
}
