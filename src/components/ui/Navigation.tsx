import React, { useState } from "react"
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

  const navigateTo = (id: string) => {
    setMobileOpen(false)
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" })
  }

  return (
    <header className="fixed top-0 left-0 right-0 z-40 border-b border-ivory/10 bg-abyss/80 backdrop-blur-md">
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
          {LINKS.map((link) => (
            <button
              key={link.id}
              type="button"
              onClick={() => navigateTo(link.id)}
              className="cursor-pointer text-sm text-ivory-muted hover:text-ivory transition-colors"
            >
              {link.label}
            </button>
          ))}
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
            className="md:hidden w-10 h-10 rounded-full bg-ocean border border-ivory/15 flex items-center justify-center text-ivory cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-ivory/10 bg-abyss/95 px-5 py-4 space-y-2">
          {LINKS.map((link) => (
            <button
              key={link.id}
              type="button"
              onClick={() => navigateTo(link.id)}
              className="block w-full text-left py-2.5 text-base text-ivory-muted hover:text-ivory cursor-pointer"
            >
              {link.label}
            </button>
          ))}
          <div className="grid grid-cols-2 gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false)
                onToggleFreeSwim()
              }}
              className="py-2.5 rounded-full bg-ocean-mid text-ivory text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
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
              className="py-2.5 rounded-full bg-ocean text-ivory text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Compass className="w-4 h-4 text-sunlight" />
              <span>Surface to Lake</span>
            </button>
          </div>
        </div>
      )}
    </header>
  )
}
