import React from "react"
import { motion, AnimatePresence } from "framer-motion"

interface LoadingScreenProps {
  visible: boolean
  onSkipToPortfolio: () => void
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  visible,
  onSkipToPortfolio,
}) => {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.7, ease: [0.23, 1, 0.32, 1] }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-abyss text-ivory px-6"
        >
          <div className="max-w-md w-full text-center space-y-6">
            <h1 className="font-serif text-3xl sm:text-4xl font-normal text-ivory">
              Entering the Alpine Lake
            </h1>
            <div className="h-0.5 w-48 mx-auto bg-ocean rounded-full overflow-hidden">
              <motion.div
                initial={{ x: "-100%" }}
                animate={{ x: "100%" }}
                transition={{ repeat: Infinity, duration: 1.4, ease: "easeInOut" }}
                className="h-full w-1/2 bg-sunlight"
              />
            </div>
            <p className="text-sm text-ivory-muted">
              Preparing mountains, interactive water, and 3D shaders…
            </p>
            <button
              type="button"
              onClick={onSkipToPortfolio}
              className="cursor-pointer whitespace-nowrap text-xs font-medium text-ivory-subtle hover:text-sunlight underline underline-offset-4 transition-colors"
            >
              Skip intro
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
