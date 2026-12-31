import React from "react"
import { motion } from "framer-motion"
import { ArrowDown, Compass } from "lucide-react"
import { PORTFOLIO_DATA } from "../../data/portfolioData"

interface PortfolioHeroProps {
  onReturnToLake: () => void
}

export const PortfolioHero: React.FC<PortfolioHeroProps> = ({ onReturnToLake }) => {
  const { identity } = PORTFOLIO_DATA

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" })
  }

  return (
    <section
      id="portfolio-top"
      className="relative min-h-[82dvh] flex flex-col justify-center pt-28 pb-16 px-5 sm:px-8"
    >
      <div className="max-w-5xl mx-auto w-full space-y-8 hero-readability">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.23, 1, 0.32, 1] }}
          className="space-y-3"
        >
          <p className="text-sm font-medium text-sunlight">
            {identity.name}, {identity.role}
          </p>

          <h1 className="font-serif text-4xl sm:text-6xl lg:text-[4.25rem] font-normal text-ivory leading-[1.06] tracking-tight max-w-4xl">
            {identity.heroLines[0]}
            <br />
            <span className="italic font-light text-ivory/95">{identity.heroLines[1]}</span>
          </h1>
        </motion.div>

        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.1, ease: [0.23, 1, 0.32, 1] }}
          className="text-base sm:text-xl text-ivory-muted leading-relaxed max-w-2xl"
        >
          {identity.subtitle}
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.18, ease: [0.23, 1, 0.32, 1] }}
          className="flex flex-wrap items-center gap-4 pt-2"
        >
          <button
            type="button"
            onClick={() => scrollTo("projects")}
            className="cursor-pointer px-6 min-h-12 rounded-full bg-sunlight hover:bg-sunlight-soft text-abyss font-semibold text-sm inline-flex items-center gap-2 transition-colors duration-200"
          >
            <span>Explore projects</span>
            <ArrowDown className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => scrollTo("contact")}
            className="hud-pill cursor-pointer px-6 min-h-12 rounded-full hover:bg-ocean/80 text-ivory font-medium text-sm transition-colors duration-200"
          >
            Get in touch
          </button>

          <button
            type="button"
            onClick={onReturnToLake}
            className="cursor-pointer px-2 min-h-12 text-ivory-muted hover:text-sunlight underline decoration-ivory/25 hover:decoration-sunlight underline-offset-4 text-sm font-medium inline-flex items-center gap-2 transition-colors duration-200"
          >
            <Compass className="w-4 h-4" />
            <span>Surface to lake</span>
          </button>
        </motion.div>
      </div>
    </section>
  )
}
