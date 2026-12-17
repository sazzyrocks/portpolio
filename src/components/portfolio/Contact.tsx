import React, { useState } from "react"
import { Copy, Check, Send, AlertCircle } from "lucide-react"
import { PORTFOLIO_DATA } from "../../data/portfolioData"
import { GitHubIcon } from "../icons/GitHubIcon"
import { LinkedInIcon } from "../icons/LinkedInIcon"

export const Contact: React.FC = () => {
  const { contact } = PORTFOLIO_DATA
  const [copied, setCopied] = useState(false)
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [message, setMessage] = useState("")
  const [status, setStatus] = useState<"idle" | "error" | "sent">("idle")
  const [errorMsg, setErrorMsg] = useState("")

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(contact.email)
      setCopied(true)
      setTimeout(() => setCopied(false), 2400)
    } catch {
      setCopied(false)
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !email.trim() || !message.trim()) {
      setStatus("error")
      setErrorMsg("Please fill out your name, email, and message.")
      return
    }
    if (!email.includes("@") || !email.includes(".")) {
      setStatus("error")
      setErrorMsg("Please provide a valid email address.")
      return
    }
    setStatus("sent")
    setErrorMsg("")
    window.location.href = `mailto:${contact.email}?subject=Portfolio Inquiry from ${encodeURIComponent(
      name
    )}&body=${encodeURIComponent(`${message}\n\nReply to: ${email}`)}`
  }

  return (
    <section id="contact" className="py-20 sm:py-24 px-5 sm:px-8 border-t border-ivory/10">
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
            <div className="p-5 rounded-2xl bg-deep-teal/85 border border-ivory/12 space-y-2.5">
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
                  {copied ? (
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
            </div>

            <div className="flex flex-wrap gap-3">
              <a
                href={contact.github}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 min-h-11 rounded-full bg-deep-teal/85 hover:bg-ocean border border-ivory/15 text-sm font-medium text-ivory transition-colors"
              >
                <GitHubIcon className="w-4 h-4 text-sunlight" />
                <span>GitHub</span>
              </a>
              <a
                href={contact.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 min-h-11 rounded-full bg-deep-teal/85 hover:bg-ocean border border-ivory/15 text-sm font-medium text-ivory transition-colors"
              >
                <LinkedInIcon className="w-4 h-4 text-sunlight" />
                <span>LinkedIn</span>
              </a>
            </div>
          </div>

          {/* Direct Inquiry Form */}
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl bg-deep-teal/85 border border-ivory/12 p-6 sm:p-8 space-y-5"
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
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="w-full px-4 min-h-11 rounded-xl bg-abyss/80 border border-ivory/15 text-ivory placeholder-ivory-subtle text-sm focus-visible:border-sunlight"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="db-email" className="text-sm font-medium text-ivory block">
                Email
              </label>
              <input
                id="db-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-4 min-h-11 rounded-xl bg-abyss/80 border border-ivory/15 text-ivory placeholder-ivory-subtle text-sm focus-visible:border-sunlight"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="db-message" className="text-sm font-medium text-ivory block">
                Message
              </label>
              <textarea
                id="db-message"
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Share a role, project, or collaboration note..."
                className="w-full px-4 py-3 rounded-xl bg-abyss/80 border border-ivory/15 text-ivory placeholder-ivory-subtle text-sm focus-visible:border-sunlight resize-y"
                required
              />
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
