import React from "react"
import { motion } from "framer-motion"
import { PORTFOLIO_DATA } from "../../data/portfolioData"

export const Research: React.FC = () => {
  const { research } = PORTFOLIO_DATA

  return (
    <section id="research" className="py-20 sm:py-24 px-5 sm:px-8 border-t border-ivory/10">
      <div className="max-w-5xl mx-auto">
        <div className="mb-12 space-y-2">
          <h2 className="font-serif text-3xl sm:text-5xl text-ivory font-normal tracking-tight">
            Research
          </h2>
          <p className="text-base text-ivory-muted">
            Inquiry, experimentation, and selected technical research work.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,0.78fr)_minmax(0,1.22fr)] gap-10 items-start">
          {/* Research Interests */}
          <div className="rounded-2xl bg-deep-teal/80 border border-ivory/12 p-6 space-y-4">
            <h3 className="font-serif text-2xl text-ivory">
              Research Interests
            </h3>
            <ul className="space-y-3 text-sm sm:text-base text-ivory-muted">
              {research.interests.map((interest) => (
                <li key={interest} className="flex items-start gap-2.5">
                  <span
                    aria-hidden="true"
                    className="mt-2 w-1.5 h-1.5 rounded-full bg-muted-sage shrink-0"
                  />
                  <span>{interest}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Selected Technical Research Work */}
          <div className="space-y-6">
            {research.selectedWork.map((paper, idx) => (
              <motion.article
                key={paper.title}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-40px" }}
                transition={{ duration: 0.45, delay: idx * 0.08, ease: [0.23, 1, 0.32, 1] }}
                className="rounded-2xl bg-deep-teal/85 border border-ivory/12 p-6 sm:p-7 space-y-3"
              >
                <span className="text-sm font-medium text-sunlight block">
                  {paper.domain}
                </span>
                <h3 className="font-serif text-2xl text-ivory leading-snug">
                  {paper.title}
                </h3>
                <p className="text-sm sm:text-base text-ivory-muted leading-relaxed">
                  {paper.abstract}
                </p>
                <div className="flex flex-wrap gap-2 pt-2">
                  {paper.keywords.map((kw) => (
                    <span
                      key={kw}
                      className="text-xs px-2.5 py-0.5 rounded-full bg-ocean/75 text-ivory-muted border border-ivory/10"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              </motion.article>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
