import React, { useState } from "react"
import { motion } from "framer-motion"
import { PORTFOLIO_DATA } from "../../data/portfolioData"
import { SkillsOrb } from "./SkillsOrb"

export const Skills: React.FC = () => {
  const [selectedSkill, setSelectedSkill] = useState<string | null>(null)

  return (
    <section id="skills" className="py-20 sm:py-24 px-5 sm:px-8 border-t border-ivory/10 scroll-mt-16">
      <div className="max-w-5xl mx-auto">
        <div className="mb-12 space-y-2">
          <h2 className="font-serif text-3xl sm:text-5xl text-ivory font-normal tracking-tight">
            Technical Skills
          </h2>
          <p className="text-base text-ivory-muted">
            Core languages, frameworks, databases, machine learning tools, and cloud infrastructure.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)] gap-10 items-center">
          <div className="divide-y divide-ivory/12 border-y border-ivory/12">
            {PORTFOLIO_DATA.skills.map((group, idx) => (
              <motion.div
                key={group.category}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-40px" }}
                transition={{ duration: 0.4, delay: idx * 0.05, ease: [0.23, 1, 0.32, 1] }}
                className="py-5 grid grid-cols-1 sm:grid-cols-[160px_1fr] gap-3 items-baseline"
              >
                <h3 className="text-sm font-semibold text-sunlight">
                  {group.category}
                </h3>
                <div className="flex flex-wrap gap-2">
                  {group.items.map((item) => {
                    const isSelected = selectedSkill === item
                    return (
                      <button
                        key={item}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedSkill(isSelected ? null : item)}
                        onMouseEnter={() => setSelectedSkill(item)}
                        className={`cursor-pointer px-3.5 py-1.5 rounded-full border text-sm font-medium transition-colors duration-150 ${
                          isSelected
                            ? "bg-sunlight text-abyss border-sunlight"
                            : "bg-deep-teal/90 border-ivory/12 text-ivory hover:border-sunlight/50"
                        }`}
                      >
                        {item}
                      </button>
                    )
                  })}
                </div>
              </motion.div>
            ))}
          </div>

          <SkillsOrb
            highlightedSkill={selectedSkill}
            onSelectSkill={setSelectedSkill}
          />
        </div>
      </div>
    </section>
  )
}
