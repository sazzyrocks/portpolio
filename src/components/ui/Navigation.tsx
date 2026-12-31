import React, { useEffect, useState } from "react"
import { motion } from "framer-motion"
import { Menu, X, Compass, Waves } from "lucide-react"
import { SoundController } from "./SoundController"

interface NavigationProps {
  muted: boolean
  underwater: boolean
  freeSwim: boolean
  onToggleSound: () => void
  onToggleFreeSwim: () => void
  onReturnToLake: () => void
}

const LINKS = [
  { id: "about", label: "About" },
  { id: "projects", label: "Projects" },
  { id: "experience", label: "Experience" },
  { id: "skills", label: "Skills" },
  { id: "research", label: "Research" },
  { id: "contact", label: "Contact" },
]

export const Navigation: React.FC<NavigationProps> = ({
  muted,
  underwater,
  freeSwim,
  onToggleSound,
  onToggleFreeSwim,
  onReturnToLake,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [activeId, setActiveId] = useState<string>("")

  useEffect(() => {
    let rafId = 0
    const updateActive = () => {
      const probe = window.scrollY + window.innerHeight * 0.34
      let current = ""
      for (const link of LINKS) {
        const el = document.getElementById(link.id)
        if (el && el.offsetTop <= probe) {
          current = link.id
        }
      }
      setActiveId(current)
    }

    const onScroll = () => {
      cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(updateActive)
    }

    updateActive()
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("resize", onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener("scroll", onScroll)
      window.removeEventListener("resize", onScroll)
    }
  }, [])

  useEffect(() => {
    if (!mobileOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false)
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [mobileOpen])

  const navigateTo = (id: string) => {
    setMobileOpen(false)
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" })
  }

  return (
    <header className="fixed top-0 left-0 right-0 z-[var(--z-nav)] border-b border-ivory/10 bg-abyss/82 backdrop-blur-md">
      <div className="max-w-5xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
        <a
          href="#portfolio-top"
          onClick={(e) => {
            e.preventDefault()
            navigateTo("portfolio-top")
          }}
          className="font-serif text-lg text-ivory hover:text-sunlight transition-colors shrink-0"
        >
          Sajal Porey
        </a>

        <nav aria-label="Portfolio sections" className="hidden md:flex items-center gap-6">
          {LINKS.map((link) => {
            const isActive = activeId === link.id
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => navigateTo(link.id)}
                aria-current={isActive ? "location" : undefined}
                className={`relative cursor-pointer py-2 text-sm transition-colors ${
                  isActive ? "text-ivory font-medium" : "text-ivory-muted hover:text-ivory"
                }`}
              >
                <span>{link.label}</span>
                {isActive && (
                  <motion.span
                    layoutId="nav-active-underline"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    className="absolute left-0 right-0 bottom-0 h-[1.5px] rounded-full bg-sunlight"
                    aria-hidden="true"
                  />
                )}
              </button>
            )
          })}
        </nav>

        <div className="flex items-center gap-2.5">
          <SoundController muted={muted} underwater={underwater} onToggle={onToggleSound} />

          <button
            type="button"
            onClick={onToggleFreeSwim}
            aria-pressed={freeSwim}
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 min-h-10 rounded-full bg-ocean-mid/75 hover:bg-ocean-mid border border-ivory/15 text-xs font-medium text-ivory cursor-pointer transition-colors"
          >
            <Waves className="w-3.5 h-3.5 text-sunlight" />
            <span>{freeSwim ? "Back to portfolio" : "Free swim"}</span>
          </button>

          <button
            type="button"
            onClick={onReturnToLake}
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 min-h-10 rounded-full bg-ocean/75 hover:bg-ocean-mid border border-ivory/15 text-xs font-medium text-ivory cursor-pointer transition-colors"
          >
            <Compass className="w-3.5 h-3.5 text-sunlight" />
            <span>Lake</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-drawer"
            className="md:hidden w-10 h-10 rounded-full bg-ocean border border-ivory/15 flex items-center justify-center text-ivory cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div
          id="mobile-nav-drawer"
          className="md:hidden border-t border-ivory/10 bg-abyss/95 px-5 py-4 space-y-1.5"
        >
          {LINKS.map((link) => {
            const isActive = activeId === link.id
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => navigateTo(link.id)}
                aria-current={isActive ? "location" : undefined}
                className={`block w-full text-left py-2.5 px-3 rounded-xl text-base cursor-pointer transition-colors ${
                  isActive
                    ? "bg-ocean/70 text-sunlight font-medium"
                    : "text-ivory-muted hover:text-ivory"
                }`}
              >
                {link.label}
              </button>
            )
          })}
          <div className="grid grid-cols-2 gap-2 pt-3">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false)
                onToggleFreeSwim()
              }}
              className="min-h-11 rounded-full bg-ocean-mid text-ivory text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Waves className="w-4 h-4 text-sunlight" />
              <span>{freeSwim ? "Portfolio" : "Free swim"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false)
                onReturnToLake()
              }}
              className="min-h-11 rounded-full bg-ocean text-ivory text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Compass className="w-4 h-4 text-sunlight" />
              <span>Surface to lake</span>
            </button>
          </div>
        </div>
      )}
    </header>
  )
}
