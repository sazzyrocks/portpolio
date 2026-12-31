import React from "react"
import { motion } from "framer-motion"
import { PORTFOLIO_DATA } from "../../data/portfolioData"

export const About: React.FC = () => {
  const { about } = PORTFOLIO_DATA

  return (
    <section id="about" className="py-20 sm:py-24 px-5 sm:px-8 border-t border-ivory/10 scroll-mt-16">
      <div className="max-w-5xl mx-auto">
        <div className="mb-12 space-y-3">
          <h2 className="font-serif text-3xl sm:text-5xl text-ivory font-normal tracking-tight">
            About Me
          </h2>
          <p className="text-base sm:text-lg text-sunlight font-medium">
            {about.headline}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] gap-12 items-start">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.5, ease: [0.23, 1, 0.32, 1] }}
            className="space-y-5 text-base sm:text-lg text-ivory-muted leading-relaxed"
          >
            {about.paragraphs.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.5, delay: 0.08, ease: [0.23, 1, 0.32, 1] }}
            className="divide-y divide-ivory/12 border-y border-ivory/12"
          >
            {about.focusAreas.map((area) => (
              <div key={area.title} className="py-5 space-y-1.5">
                <h3 className="text-base font-semibold text-ivory">
                  {area.title}
                </h3>
                <p className="text-sm text-ivory-muted leading-relaxed">
                  {area.detail}
                </p>
              </div>
            ))}
          </motion.div>
        </div>
      </div>
    </section>
  )
}
