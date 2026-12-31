import React, { useEffect, useRef, useState } from "react"
import { Copy, Check, Send, AlertCircle } from "lucide-react"
import { PORTFOLIO_DATA } from "../../data/portfolioData"
import { GitHubIcon } from "../icons/GitHubIcon"
import { LinkedInIcon } from "../icons/LinkedInIcon"

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

interface FieldErrors {
  name?: string
  email?: string
  message?: string
}

export const Contact: React.FC = () => {
  const { contact } = PORTFOLIO_DATA
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle")
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [message, setMessage] = useState("")
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [status, setStatus] = useState<"idle" | "error" | "sent">("idle")
  const [errorMsg, setErrorMsg] = useState("")
  const copyTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
    }
  }, [])

  const clearFieldError = (field: keyof FieldErrors) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
    if (status === "error") {
      setStatus("idle")
      setErrorMsg("")
    }
  }

  const handleCopyEmail = async () => {
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
    try {
      await navigator.clipboard.writeText(contact.email)
      setCopyState("copied")
    } catch {
      setCopyState("failed")
    }
    copyTimerRef.current = window.setTimeout(() => setCopyState("idle"), 2800)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const nextErrors: FieldErrors = {}

    if (!name.trim()) nextErrors.name = "Please enter your name."
    if (!email.trim()) {
      nextErrors.email = "Please enter your email address."
    } else if (!EMAIL_REGEX.test(email.trim())) {
      nextErrors.email = "Please provide a valid email address."
    }
    if (!message.trim()) nextErrors.message = "Please enter a brief message."

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors)
      setStatus("error")
      setErrorMsg("Please review the highlighted fields before sending.")
      return
    }

    setFieldErrors({})
    setStatus("sent")
    setErrorMsg("")
    window.location.href = `mailto:${contact.email}?subject=Portfolio Inquiry from ${encodeURIComponent(
      name.trim()
    )}&body=${encodeURIComponent(`${message.trim()}\n\nReply to: ${email.trim()}`)}`
  }

  return (
    <section id="contact" className="py-20 sm:py-24 px-5 sm:px-8 border-t border-ivory/10 scroll-mt-16">
      <div className="max-w-5xl mx-auto">
        <div className="mb-12 space-y-2">
          <h2 className="font-serif text-3xl sm:text-5xl text-ivory font-normal tracking-tight">
            Contact
          </h2>
          <p className="text-base text-ivory-muted">
            Open to software development roles, AI/ML engineering teams, and research collaborations.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] gap-10 items-start">
          {/* Direct Channels */}
          <div className="space-y-6">
            <div className="underwater-panel p-5 rounded-2xl space-y-2.5">
              <span className="text-sm font-medium text-ivory-subtle block">Email</span>
              <div className="flex items-center justify-between gap-3">
                <a
                  href={`mailto:${contact.email}`}
                  className="text-sm sm:text-base text-ivory hover:text-sunlight transition-colors truncate"
                >
                  {contact.email}
                </a>
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="cursor-pointer px-3.5 min-h-10 rounded-full bg-ocean hover:bg-ocean-mid border border-ivory/15 text-xs font-medium text-ivory inline-flex items-center gap-1.5 shrink-0 transition-colors"
                >
                  {copyState === "copied" ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-sunlight" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              {copyState === "failed" && (
                <p role="alert" className="text-xs text-coral-koi">
                  Could not access clipboard. Select the email address directly to copy it.
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-3">
              <a
                href={contact.github}
                target="_blank"
                rel="noopener noreferrer"
                className="hud-pill inline-flex items-center gap-2 px-5 min-h-11 rounded-full hover:bg-ocean text-sm font-medium text-ivory transition-colors"
              >
                <GitHubIcon className="w-4 h-4 text-sunlight" />
                <span>GitHub</span>
              </a>
              <a
                href={contact.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                className="hud-pill inline-flex items-center gap-2 px-5 min-h-11 rounded-full hover:bg-ocean text-sm font-medium text-ivory transition-colors"
              >
                <LinkedInIcon className="w-4 h-4 text-sunlight" />
                <span>LinkedIn</span>
              </a>
            </div>
          </div>

          {/* Direct Inquiry Form */}
          <form
            onSubmit={handleSubmit}
            className="underwater-panel rounded-2xl p-6 sm:p-8 space-y-5"
            noValidate
          >
            <h3 className="font-serif text-2xl text-ivory">Send a message</h3>

            {status === "error" && (
              <div
                role="alert"
                className="flex items-center gap-2 p-3 rounded-xl bg-coral-koi/15 border border-coral-koi/40 text-ivory text-sm"
              >
                <AlertCircle className="w-4 h-4 text-coral-koi shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {status === "sent" && (
              <div
                role="status"
                className="flex items-center gap-2 p-3 rounded-xl bg-alpine-green/30 border border-muted-sage/50 text-ivory text-sm"
              >
                <Check className="w-4 h-4 text-sunlight shrink-0" />
                <span>Opening your mail client with your draft ready.</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="db-name" className="text-sm font-medium text-ivory block">
                Name
              </label>
              <input
                id="db-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  clearFieldError("name")
                }}
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? "db-name-error" : undefined}
                placeholder="Your name"
                className={`w-full px-4 min-h-11 rounded-xl bg-abyss/80 border text-ivory placeholder-ivory-subtle text-sm focus-visible:border-sunlight ${
                  fieldErrors.name ? "border-coral-koi/70" : "border-ivory/15"
                }`}
                required
              />
              {fieldErrors.name && (
                <p id="db-name-error" className="text-xs text-coral-koi">
                  {fieldErrors.name}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="db-email" className="text-sm font-medium text-ivory block">
                Email
              </label>
              <input
                id="db-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  clearFieldError("email")
                }}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? "db-email-error" : undefined}
                placeholder="you@example.com"
                className={`w-full px-4 min-h-11 rounded-xl bg-abyss/80 border text-ivory placeholder-ivory-subtle text-sm focus-visible:border-sunlight ${
                  fieldErrors.email ? "border-coral-koi/70" : "border-ivory/15"
                }`}
                required
              />
              {fieldErrors.email && (
                <p id="db-email-error" className="text-xs text-coral-koi">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="db-message" className="text-sm font-medium text-ivory block">
                Message
              </label>
              <textarea
                id="db-message"
                rows={4}
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value)
                  clearFieldError("message")
                }}
                aria-invalid={Boolean(fieldErrors.message)}
                aria-describedby={fieldErrors.message ? "db-message-error" : undefined}
                placeholder="Share a role, project, or collaboration note..."
                className={`w-full px-4 py-3 rounded-xl bg-abyss/80 border text-ivory placeholder-ivory-subtle text-sm focus-visible:border-sunlight resize-y ${
                  fieldErrors.message ? "border-coral-koi/70" : "border-ivory/15"
                }`}
                required
              />
              {fieldErrors.message && (
                <p id="db-message-error" className="text-xs text-coral-koi">
                  {fieldErrors.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="cursor-pointer w-full min-h-12 rounded-full bg-sunlight hover:bg-sunlight-soft text-abyss font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
            >
              <span>Send message</span>
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>

        <footer className="mt-20 pt-8 border-t border-ivory/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-ivory-subtle">
          <span>© {new Date().getFullYear()} Sajal Porey. THE DEEP BLUE.</span>
          <span>Built with React Three Fiber, GLSL, GSAP &amp; Web Audio</span>
        </footer>
      </div>
    </section>
  )
}
