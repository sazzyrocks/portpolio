import React from "react"
import { motion } from "framer-motion"
import { PORTFOLIO_DATA } from "../../data/portfolioData"

export const Experience: React.FC = () => {
  return (
    <section id="experience" className="py-20 sm:py-24 px-5 sm:px-8 border-t border-ivory/10">
      <div className="max-w-5xl mx-auto">
        <div className="mb-12 space-y-2">
          <h2 className="font-serif text-3xl sm:text-5xl text-ivory font-normal tracking-tight">
            Experience
          </h2>
          <p className="text-base text-ivory-muted">
            Applied artificial intelligence and software engineering in industry.
          </p>
        </div>

        <div className="space-y-8">
          {PORTFOLIO_DATA.experience.map((item) => (
            <motion.div
              key={`${item.company}-${item.role}`}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.5, ease: [0.23, 1, 0.32, 1] }}
              className="rounded-2xl bg-deep-teal/85 border border-ivory/12 p-6 sm:p-8 space-y-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-4 border-b border-ivory/10">
                <div>
                  <h3 className="font-serif text-2xl sm:text-3xl text-ivory">
                    {item.role}
                  </h3>
                  <p className="text-base font-medium text-sunlight mt-1">
                    {item.company}
                  </p>
                </div>
                <div className="text-xs font-mono text-ivory-subtle sm:text-right">
                  <div>{item.period}</div>
                  <div>{item.location}</div>
                </div>
              </div>

              <p className="text-base text-ivory-muted leading-relaxed">
                {item.summary}
              </p>

              <ul className="space-y-2.5 text-sm sm:text-base text-ivory-muted">
                {item.contributions.map((point, idx) => (
                  <li key={idx} className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="mt-2 w-1.5 h-1.5 rounded-full bg-sunlight shrink-0"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap gap-2 pt-2">
                {item.stack.map((tech) => (
                  <span
                    key={tech}
                    className="text-xs px-3 py-1 rounded-full bg-ocean/75 text-ivory-muted border border-ivory/10"
                  >
                    {tech}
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
