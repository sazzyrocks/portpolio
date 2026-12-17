import React from "react"
import { motion, AnimatePresence } from "framer-motion"

interface FishDialogueProps {
  visible: boolean
  onDiveIn: () => void
}

export const FishDialogue: React.FC<FishDialogueProps> = ({ visible, onDiveIn }) => {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -14, scale: 0.95 }}
          transition={{ duration: 0.45, ease: [0.23, 1, 0.32, 1] }}
          className="fixed inset-x-4 bottom-8 sm:bottom-12 md:bottom-auto md:top-[22%] md:right-12 md:left-auto z-30 max-w-sm mx-auto md:mx-0 pointer-events-auto"
          role="dialog"
          aria-label="Greeting from the Koi"
        >
          <div className="relative rounded-3xl bg-ivory/95 text-abyss p-6 sm:p-7 dialogue-shadow border border-sunlight/50">
            {/* Subtle speech tail pointing toward the lake */}
            <div
              aria-hidden="true"
              className="hidden md:block absolute -left-2.5 bottom-10 w-5 h-5 rotate-45 bg-ivory/95 border-l border-b border-sunlight/50"
            />

            <div className="space-y-3 text-base leading-relaxed font-sans">
              <p className="font-serif text-xl sm:text-2xl text-abyss leading-snug">
                Hi, Developer! 👋
              </p>
              <p className="text-deep-teal font-medium">
                Welcome to my little world.
              </p>
              <p className="text-ocean-mid">
                Ready to explore my portfolio?
              </p>
            </div>

            <div className="mt-6">
              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                transition={{ type: "spring", stiffness: 360, damping: 24 }}
                onClick={onDiveIn}
                className="w-full min-h-12 px-6 rounded-full bg-ocean hover:bg-deep-teal text-ivory font-semibold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer shadow-md transition-colors duration-200"
              >
                <span>LET&apos;S DIVE IN</span>
                <span aria-hidden="true">→</span>
              </motion.button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
