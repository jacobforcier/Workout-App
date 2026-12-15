import { useEffect, useRef } from 'react'

const COLORS = ['#ea580c', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#a855f7', '#ec4899']
const AUTO_CLOSE_MS = 5000

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

/** Full-screen "great job" moment: confetti plus a cheering trainer. Tap anywhere to close. */
export default function Celebration({ name, kidMode, onClose }: { name: string; kidMode: boolean; onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    const t = window.setTimeout(() => closeRef.current(), AUTO_CLOSE_MS)
    navigator.vibrate?.([60, 40, 120])
    return () => window.clearTimeout(t)
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || prefersReducedMotion()) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const w = window.innerWidth
    const h = window.innerHeight
    canvas.width = w * dpr
    canvas.height = h * dpr
    ctx.scale(dpr, dpr)

    // Two bursts from the bottom corners plus a gentle rain from the top.
    const pieces = Array.from({ length: 160 }, (_, i) => {
      const burst = i < 100
      const left = i % 2 === 0
      return {
        x: burst ? (left ? 0 : w) : Math.random() * w,
        y: burst ? h * 0.85 : -20 - Math.random() * h * 0.5,
        vx: burst ? (left ? 1 : -1) * (3 + Math.random() * 7) : (Math.random() - 0.5) * 2,
        vy: burst ? -(10 + Math.random() * 9) : 1 + Math.random() * 2,
        size: 6 + Math.random() * 6,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.3,
        color: COLORS[i % COLORS.length],
        round: Math.random() < 0.3,
      }
    })

    let frame = 0
    let raf = 0
    const tick = () => {
      ctx.clearRect(0, 0, w, h)
      for (const p of pieces) {
        p.vy += 0.28
        p.vx *= 0.99
        p.vy = Math.min(p.vy, 6)
        p.x += p.vx
        p.y += p.vy
        p.rot += p.vr
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rot)
        ctx.fillStyle = p.color
        if (p.round) {
          ctx.beginPath()
          ctx.arc(0, 0, p.size / 2.5, 0, Math.PI * 2)
          ctx.fill()
        } else {
          // Flutter: squash the width as it spins.
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size * Math.abs(Math.cos(p.rot * 2)), p.size / 2)
        }
        ctx.restore()
      }
      frame++
      if (frame < 60 * 6) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Great job"
      className="celebrate-fade fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/70 p-6 backdrop-blur-sm"
      onClick={onClose}
    >
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden />

      <div className="celebrate-pop relative rounded-3xl bg-white px-6 py-3 text-center shadow-xl dark:bg-slate-900">
        <p className="text-3xl font-black text-brand-600 dark:text-brand-500">Great job{name ? `, ${name}` : ''}!</p>
        <p className="font-semibold text-slate-700 dark:text-slate-300">{kidMode ? 'You crushed it! 💪' : 'Workout complete. Nice work. 💪'}</p>
        <span className="absolute -bottom-3 left-1/2 size-6 -translate-x-1/2 rotate-45 bg-white dark:bg-slate-900" aria-hidden />
      </div>

      <Trainer />

      <button
        type="button"
        className="relative mt-2 min-h-12 rounded-2xl bg-brand-600 px-8 text-lg font-bold text-white"
        onClick={(e) => {
          e.stopPropagation()
          onClose()
        }}
      >
        Thanks, coach! 🙌
      </button>
    </div>
  )
}

/** An original cartoon coach pumping a kettlebell overhead. */
function Trainer() {
  return (
    <svg viewBox="0 0 200 230" className="trainer-bounce relative mt-4 h-56 w-48" aria-hidden>
      {/* floor shadow */}
      <ellipse className="trainer-shadow" cx="100" cy="222" rx="48" ry="6" fill="rgb(0 0 0 / 0.3)" />
      <g className="trainer-body">
        {/* legs */}
        <path d="M82 150 L74 205" stroke="#1e293b" strokeWidth="14" strokeLinecap="round" />
        <path d="M118 150 L126 205" stroke="#1e293b" strokeWidth="14" strokeLinecap="round" />
        <ellipse cx="70" cy="210" rx="13" ry="7" fill="#f8fafc" stroke="#334155" strokeWidth="2" />
        <ellipse cx="130" cy="210" rx="13" ry="7" fill="#f8fafc" stroke="#334155" strokeWidth="2" />
        {/* shorts */}
        <path d="M74 138 H126 L124 165 H104 L100 152 L96 165 H76 Z" fill="#1e293b" />
        {/* torso (tank top) */}
        <path d="M72 92 Q100 82 128 92 L126 142 H74 Z" fill="#ea580c" />
        <text x="100" y="124" textAnchor="middle" fontSize="16" fontWeight="900" fill="#fff">KB</text>
        {/* arms + kettlebell, pumping overhead */}
        <g className="trainer-arms">
          <path d="M76 96 Q62 70 86 40" stroke="#f2b98d" strokeWidth="12" strokeLinecap="round" fill="none" />
          <path d="M124 96 Q138 70 114 40" stroke="#f2b98d" strokeWidth="12" strokeLinecap="round" fill="none" />
          <path d="M86 36 Q100 14 114 36" stroke="#334155" strokeWidth="6" fill="none" strokeLinecap="round" />
          <circle cx="100" cy="16" r="17" fill="#334155" />
          <rect x="91" y="2" width="18" height="6" rx="3" fill="#475569" />
          <circle cx="94" cy="12" r="4" fill="#64748b" />
        </g>
        {/* head */}
        <circle cx="100" cy="68" r="19" fill="#f2b98d" />
        <path d="M81 62 Q100 50 119 62" stroke="#ea580c" strokeWidth="6" fill="none" />
        <path d="M82 58 Q86 44 100 46 Q114 44 118 58 Q100 50 82 58 Z" fill="#7c2d12" />
        <circle cx="93" cy="68" r="2.5" fill="#1e293b" />
        <circle cx="107" cy="68" r="2.5" fill="#1e293b" />
        <path d="M91 76 Q100 85 109 76" stroke="#1e293b" strokeWidth="3" fill="#fff" strokeLinecap="round" />
      </g>
      {/* sparkles */}
      <g className="trainer-sparkle" fill="#facc15">
        <path d="M30 60 l4 10 10 4 -10 4 -4 10 -4 -10 -10 -4 10 -4 z" />
        <path d="M168 90 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3 z" />
        <path d="M160 30 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2 z" />
      </g>
    </svg>
  )
}
