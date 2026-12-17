import React from "react"
import { Volume2, VolumeX } from "lucide-react"

interface SoundControllerProps {
  muted: boolean
  underwater: boolean
  onToggle: () => void
}

export const SoundController: React.FC<SoundControllerProps> = ({
  muted,
  underwater,
  onToggle,
}) => {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={muted ? "Unmute lake ambience" : "Mute lake ambience"}
      aria-pressed={!muted}
      className="inline-flex items-center gap-2 px-3.5 min-h-10 rounded-full bg-deep-teal/80 hover:bg-ocean border border-ivory/20 text-ivory text-xs font-medium backdrop-blur-md cursor-pointer transition-colors duration-200"
    >
      {muted ? (
        <VolumeX className="w-4 h-4 text-ivory-muted" />
      ) : (
        <Volume2 className="w-4 h-4 text-sunlight" />
      )}
      <span className="hidden sm:inline">
        {muted ? "Sound off" : underwater ? "Underwater audio" : "Lake audio"}
      </span>
    </button>
  )
}
