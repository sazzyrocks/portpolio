import React, { useEffect, useRef, useState } from "react"
import { motion } from "framer-motion"
import { ArrowUpRight, ExternalLink, X } from "lucide-react"
import { PORTFOLIO_DATA, type ProjectItem } from "../../data/portfolioData"
import { GitHubIcon } from "../icons/GitHubIcon"

interface ProjectCardProps {
  project: ProjectItem
  index: number
  lead?: boolean
  onInspect: (project: ProjectItem) => void
}

const ProjectCard: React.FC<ProjectCardProps> = ({
  project,
  index,
  lead = false,
  onInspect,
}) => {
  const hasLeadMedia = lead && Boolean(project.image)

  return (
    <motion.article
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.45, delay: index * 0.06, ease: [0.23, 1, 0.32, 1] }}
      className={`underwater-panel rounded-2xl p-6 sm:p-7 ${
        lead ? "md:col-span-2" : ""
      } ${
        hasLeadMedia
          ? "grid grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] gap-6 lg:gap-8 items-stretch"
          : "flex flex-col justify-between"
      }`}
    >
      {hasLeadMedia && project.image && (
        <div className="media-frame aspect-16/10 lg:aspect-auto lg:min-h-[260px] rounded-xl overflow-hidden bg-abyss/80">
          <img
            src={project.image}
            alt={`${project.title} preview`}
            className="w-full h-full object-cover"
            loading="eager"
            decoding="async"
          />
        </div>
      )}

      <div className="flex flex-col justify-between min-w-0">
        <div className="space-y-4">
          {!hasLeadMedia && project.image && (
            <div className="media-frame aspect-16/10 rounded-xl overflow-hidden bg-abyss/80">
              <img
                src={project.image}
                alt={`${project.title} preview`}
                className="w-full h-full object-cover"
                loading="lazy"
                decoding="async"
              />
            </div>
          )}

          <div className={lead && !hasLeadMedia ? "lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-8 lg:items-start space-y-4 lg:space-y-0" : "space-y-4"}>
            <div className="space-y-2.5">
              <span className="text-xs font-medium tracking-wide text-sunlight block">
                {project.category}
              </span>
              <h3 className={`font-serif text-ivory ${lead ? "text-3xl sm:text-4xl" : "text-2xl sm:text-3xl"}`}>
                {project.title}
              </h3>
              <p className="text-sm sm:text-base text-ivory-muted leading-relaxed">
                {project.summary}
              </p>
            </div>

            <div className="space-y-4">
              <div className={`grid gap-3 py-3 border-y border-ivory/10 ${project.highlights.length >= 3 ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2"}`}>
                {project.highlights.map((h) => (
                  <div key={h.label} className="min-w-0">
                    <span className="text-xs text-ivory-subtle block">{h.label}</span>
                    <span className="text-xs sm:text-sm font-medium text-ivory tabular-nums">
                      {h.value}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {project.stack.map((tech) => (
                  <span
                    key={tech}
                    className="text-xs px-2.5 py-0.5 rounded-full bg-ocean/70 text-ivory-muted border border-ivory/10"
                  >
                    {tech}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="pt-5 mt-6 border-t border-ivory/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {project.githubUrl && (
              <a
                href={project.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`View ${project.title} on GitHub`}
                className="w-10 h-10 rounded-full bg-ocean/70 hover:bg-ocean-mid border border-ivory/12 flex items-center justify-center text-ivory transition-colors"
              >
                <GitHubIcon className="w-4 h-4" />
              </a>
            )}
            {project.liveUrl && (
              <a
                href={project.liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Open live demo for ${project.title}`}
                className="w-10 h-10 rounded-full bg-ocean/70 hover:bg-ocean-mid border border-ivory/12 flex items-center justify-center text-sunlight transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
          </div>

          <button
            type="button"
            onClick={() => onInspect(project)}
            className="cursor-pointer inline-flex items-center gap-1.5 text-sm font-medium text-sunlight hover:text-sunlight-soft transition-colors"
          >
            <span>Architecture</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </motion.article>
  )
}

export const Projects: React.FC = () => {
  const [selectedProject, setSelectedProject] = useState<ProjectItem | null>(null)
  const dialogRef = useRef<HTMLDialogElement | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (selectedProject) {
      if (!dialog.open) dialog.showModal()
    } else if (dialog.open) {
      dialog.close()
    }
  }, [selectedProject])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    const onClose = () => setSelectedProject(null)
    dialog.addEventListener("close", onClose)

    let pressedOutside = false
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect()
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
    }

    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e)
    }
    const onUp = (e: PointerEvent) => {
      if (!("closedBy" in HTMLDialogElement.prototype) && pressedOutside && isOutside(e)) {
        dialog.close()
      }
      pressedOutside = false
    }

    dialog.addEventListener("pointerdown", onDown)
    dialog.addEventListener("pointerup", onUp)
    return () => {
      dialog.removeEventListener("close", onClose)
      dialog.removeEventListener("pointerdown", onDown)
      dialog.removeEventListener("pointerup", onUp)
    }
  }, [])

  return (
    <section id="projects" className="py-20 sm:py-24 px-5 sm:px-8 border-t border-ivory/10 scroll-mt-16">
      <div className="max-w-5xl mx-auto space-y-16">
        {/* Featured AI/ML & Software Projects (Asymmetric editorial grid) */}
        <div>
          <div className="mb-10 space-y-2">
            <h2 className="font-serif text-3xl sm:text-5xl text-ivory font-normal tracking-tight">
              Featured Projects
            </h2>
            <p className="text-base text-ivory-muted">
              Applied AI, deep learning research, and automated intelligence platforms.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {PORTFOLIO_DATA.featuredProjects.map((project, idx) => (
              <ProjectCard
                key={project.id}
                project={project}
                index={idx}
                lead={idx === 0}
                onInspect={setSelectedProject}
              />
            ))}
          </div>
        </div>

        {/* Other Projects (Asymmetric lead showcase + 2-column row) */}
        <div>
          <div className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-4 border-b border-ivory/10">
            <h2 className="font-serif text-2xl sm:text-3xl text-ivory font-normal">
              Other Projects
            </h2>
            <span className="text-sm text-ivory-subtle">
              3D Graphics, Developer Tooling &amp; Audio Security
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {PORTFOLIO_DATA.otherProjects.map((project, idx) => (
              <ProjectCard
                key={project.id}
                project={project}
                index={idx}
                lead={idx === 0}
                onInspect={setSelectedProject}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Native Accessible Modal Dialog */}
      <dialog
        ref={dialogRef}
        {...({ closedby: "any" } as Record<string, string>)}
        aria-labelledby="deep-blue-dialog-title"
        className="editorial-dialog w-[calc(100%-2rem)] max-w-2xl"
      >
        {selectedProject && (
          <div className="underwater-panel rounded-2xl bg-deep-teal text-ivory p-6 sm:p-8 space-y-6">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-ivory/12">
              <div className="min-w-0">
                <span className="text-xs font-medium tracking-wide text-sunlight block mb-1.5">
                  {selectedProject.category}
                </span>
                <h2 id="deep-blue-dialog-title" className="font-serif text-3xl text-ivory">
                  {selectedProject.title}
                </h2>
              </div>
              <button
                type="button"
                autoFocus
                onClick={() => setSelectedProject(null)}
                aria-label="Close project details"
                className="w-10 h-10 rounded-full bg-ocean hover:bg-ocean-mid border border-ivory/15 flex items-center justify-center text-ivory cursor-pointer transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-sm sm:text-base text-ivory-muted leading-relaxed">
              <div>
                <h3 className="text-sm font-semibold text-ivory mb-1.5">
                  System Architecture
                </h3>
                <p>{selectedProject.architecture}</p>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                {selectedProject.stack.map((s) => (
                  <span
                    key={s}
                    className="text-xs px-3 py-1 rounded-full bg-ocean text-ivory border border-ivory/12"
                  >
                    {s}
                  </span>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-ivory/12 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-ivory-subtle">Press Esc or click outside to close</span>
              <div className="flex items-center gap-3">
                {selectedProject.githubUrl && (
                  <a
                    href={selectedProject.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 min-h-10 rounded-full bg-ocean hover:bg-ocean-mid text-ivory border border-ivory/15 text-sm font-medium inline-flex items-center gap-2 transition-colors"
                  >
                    <GitHubIcon className="w-4 h-4" />
                    <span>GitHub</span>
                  </a>
                )}
                {selectedProject.liveUrl && (
                  <a
                    href={selectedProject.liveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-5 min-h-10 rounded-full bg-sunlight hover:bg-sunlight-soft text-abyss text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                  >
                    <span>Live demo</span>
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}
              </div>
            </div>
          </div>
        )}
      </dialog>
    </section>
  )
}
