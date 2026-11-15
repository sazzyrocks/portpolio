import React from "react"
import { motion } from "framer-motion"
import { ArrowDown, ArrowUpRight, Sparkles, Send } from "lucide-react"
import { PORTFOLIO_DATA } from "../data/portfolioData"
import { scrollToElement } from "../lib/scroll"
import { HeroVisual } from "./HeroVisual"

export const Hero: React.FC = () => {
  const { profile } = PORTFOLIO_DATA

  return (
    <section id="hero" className="relative min-h-[92vh] flex flex-col justify-center pt-28 pb-16 px-4 sm:px-6">
      <div className="max-w-6xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
        {/* Left Column: Editorial Headline & Narrative */}
        <div className="lg:col-span-7 flex flex-col items-start">
          {/* Metadata pill */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-mono uppercase tracking-widest bg-[#15171d] border border-[#272b35] text-[#c99558] mb-6"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Creative Technologist · Full-Stack Engineer</span>
          </motion.div>

          {/* Main Editorial Headline */}
          <motion.h1
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.08 }}
            className="text-4xl sm:text-6xl lg:text-7xl font-serif font-normal tracking-tight text-[#f4efea] leading-[1.08] mb-6"
          >
            Engineering digital realities with{" "}
            <span className="text-[#c99558] font-serif underline decoration-[#c99558]/40 underline-offset-8">
              artistic vision
            </span>
            .
          </motion.h1>

          {/* Lead Narrative */}
          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.16 }}
            className="text-base sm:text-lg text-[#9e9992] max-w-xl font-sans leading-relaxed mb-8"
          >
            I am <strong className="text-[#f4efea] font-medium">Sajal Porey</strong> (
            <span className="font-mono text-xs text-[#c99558]">@sazzyrocks</span>). Crafting
            responsive full-stack systems, real-time interactive graphics, and tactile digital interfaces
            with an uncompromising focus on speed and craft.
          </motion.p>

          {/* Actions with Spring Physics */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.22 }}
            className="flex flex-wrap items-center gap-4 mb-12"
          >
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              transition={{ type: "spring", stiffness: 400, damping: 20 }}
              onClick={() => scrollToElement("projects")}
              className="cursor-pointer px-6 py-3 rounded-full bg-[#c99558] hover:bg-[#dfb27c] text-[#0b0c0e] font-sans font-semibold text-sm flex items-center gap-2 shadow-lg shadow-[#c99558]/10 focus-visible:outline-2 focus-visible:outline-[#c99558]"
            >
              <span>View Projects</span>
              <ArrowDown className="w-4 h-4" />
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              transition={{ type: "spring", stiffness: 400, damping: 20 }}
              onClick={() => scrollToElement("contact")}
              className="cursor-pointer px-5 py-3 rounded-full bg-[#15171d] hover:bg-[#1f222b] text-[#f4efea] border border-[#272b35] hover:border-[#c99558]/50 font-sans font-medium text-sm flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-[#c99558]"
            >
              <Send className="w-3.5 h-3.5 text-[#c99558]" />
              <span>Get in Touch</span>
            </motion.button>

            <motion.a
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              transition={{ type: "spring", stiffness: 400, damping: 20 }}
              href={profile.github}
              target="_blank"
              rel="noopener noreferrer"
              className="cursor-pointer px-4 py-3 rounded-full bg-[#15171d] hover:bg-[#1f222b] text-[#9e9992] hover:text-[#f4efea] border border-[#272b35] font-mono text-xs flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-[#c99558]"
            >
              <span>GitHub</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </motion.a>
          </motion.div>

          {/* Metrics Row */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="grid grid-cols-3 gap-6 pt-6 border-t border-[#20232b] w-full max-w-lg"
          >
            {profile.stats.map((stat, i) => (
              <div key={i} className="flex flex-col">
                <div className="flex items-baseline gap-1">
                  <span className="font-serif text-2xl sm:text-3xl font-normal text-[#f4efea]">
                    {stat.value}
                  </span>
                  {stat.suffix && (
                    <span className="font-mono text-xs text-[#c99558]">{stat.suffix}</span>
                  )}
                </div>
                <span className="text-[11px] font-sans text-[#9e9992] tracking-wide mt-1">
                  {stat.label}
                </span>
              </div>
            ))}
          </motion.div>
        </div>

        {/* Right Column: High-Craft Interactive Geometry & Architecture */}
        <div className="lg:col-span-5 flex justify-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.18 }}
            className="w-full flex justify-center"
          >
            <HeroVisual />
          </motion.div>
        </div>
      </div>
    </section>
  )
}
