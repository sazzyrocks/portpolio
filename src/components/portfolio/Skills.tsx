import React from "react"
import { motion } from "framer-motion"
import { PORTFOLIO_DATA } from "../../data/portfolioData"

export const Skills: React.FC = () => {
  return (
    <section id="skills" className="py-20 sm:py-24 px-5 sm:px-8 border-t border-ivory/10">
      <div className="max-w-5xl mx-auto">
        <div className="mb-12 space-y-2">
          <h2 className="font-serif text-3xl sm:text-5xl text-ivory font-normal tracking-tight">
            Technical Skills
          </h2>
          <p className="text-base text-ivory-muted">
            Core languages, frameworks, databases, machine learning tools, and cloud infrastructure.
          </p>
        </div>

        <div className="divide-y divide-ivory/12 border-y border-ivory/12">
          {PORTFOLIO_DATA.skills.map((group, idx) => (
            <motion.div
              key={group.category}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-40px" }}
              transition={{ duration: 0.4, delay: idx * 0.05, ease: [0.23, 1, 0.32, 1] }}
              className="py-6 grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-4 items-baseline"
            >
              <h3 className="text-sm font-semibold text-sunlight">
                {group.category}
              </h3>
              <div className="flex flex-wrap gap-2.5">
                {group.items.map((item) => (
                  <span
                    key={item}
                    className="px-3.5 py-1.5 rounded-full bg-deep-teal/90 border border-ivory/12 text-sm text-ivory font-medium"
                  >
                    {item}
                  </span>
                ))}
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}
