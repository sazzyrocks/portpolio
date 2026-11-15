import React from "react"
import { motion } from "framer-motion"
import { Eye, Server, Cpu, CheckCircle } from "lucide-react"
import { PORTFOLIO_DATA } from "../data/portfolioData"
import { SectionHeader } from "./SectionHeader"

const ICONS = {
  Eye: Eye,
  Server: Server,
  Cpu: Cpu,
}

export const SkillsMatrix: React.FC = () => {
  return (
    <section id="skills" className="py-24 px-4 sm:px-6 border-t border-[#1e2129]">
      <div className="max-w-6xl mx-auto">
        {/* Reusable Section Header */}
        <SectionHeader
          eyebrow="03 · Technical Stack"
          title="Core technologies & engineering capabilities"
        />

        {/* 3 Categories Matrix */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {PORTFOLIO_DATA.skillCategories.map((category, idx) => {
            const Icon = ICONS[category.iconName as keyof typeof ICONS] || Cpu

            return (
              <motion.div
                key={idx}
                whileHover={{ y: -3 }}
                transition={{ type: "spring", stiffness: 350, damping: 24 }}
                className="bg-[#121418] border border-[#222530] hover:border-[#c99558]/40 rounded-2xl p-6 sm:p-7 flex flex-col justify-between transition-colors"
              >
                <div>
                  <div className="flex items-center gap-3 mb-6">
                    <div className="w-10 h-10 rounded-xl bg-[#181a22] border border-[#272b36] flex items-center justify-center text-[#c99558]">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-sans font-semibold text-lg text-[#f4efea]">
                        {category.title}
                      </h3>
                      <p className="text-xs text-[#9e9992]">{category.subtitle}</p>
                    </div>
                  </div>

                  {/* Skills List without Arbitrary Percentages */}
                  <div className="space-y-4">
                    {category.skills.map((skill, sIdx) => (
                      <div
                        key={sIdx}
                        className="p-3 rounded-xl bg-[#161820] border border-[#20232b] space-y-1 hover:border-[#2f3442] transition-colors"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[#f4efea] font-sans">
                            {skill.name}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#9e9992] font-sans leading-relaxed">
                          {skill.note}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-[#1e2128] flex items-center gap-2 text-xs font-mono text-[#69655f]">
                  <CheckCircle className="w-3.5 h-3.5 text-[#c99558]" />
                  <span>Production-tested capabilities</span>
                </div>
              </motion.div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
