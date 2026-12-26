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
    const onScroll = () => {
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

    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  const scrollToZone = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" })
  }

  return (
    <aside
      aria-label="Underwater depth navigation"
      className="hidden xl:flex fixed right-6 top-1/2 -translate-y-1/2 z-30 flex-col items-end gap-2.5"
    >
      <div className="px-3 py-1.5 rounded-full bg-deep-teal/85 border border-ivory/15 text-xs font-medium tabular-nums text-sunlight backdrop-blur-md">
        -{depthMeters}m
      </div>

      <nav className="flex flex-col items-end gap-1.5 py-2">
        {ZONES.map((z) => {
          const isActive = z.id === activeId
          return (
            <button
              key={z.id}
              type="button"
              onClick={() => scrollToZone(z.id)}
              className="group flex items-center gap-2.5 cursor-pointer py-0.5"
            >
              <span
                className={`text-xs transition-colors ${
                  isActive
                    ? "text-ivory font-medium"
                    : "text-ivory-subtle opacity-0 group-hover:opacity-100"
                }`}
              >
                {z.label}
              </span>
              <span
                aria-hidden="true"
                className={`block w-5 h-1.5 rounded-full origin-right transition-transform duration-200 ${
                  isActive
                    ? "scale-x-100 bg-sunlight"
                    : "scale-x-40 bg-ivory/30 group-hover:scale-x-75 group-hover:bg-ivory/65"
                }`}
              />
            </button>
          )
        })}
      </nav>
    </aside>
  )
}
