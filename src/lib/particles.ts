/**
 * particles.ts — a tiny canvas particle helper for the session-end celebrations
 * (ported from the FX class in mocks/session-end-animations.html).
 *
 * The canvas is expected to cover the viewport (`fixed inset-0`), so every
 * coordinate is a viewport pixel (what getBoundingClientRect returns). The rAF
 * loop only runs while particles are alive. Colours come from theme tokens
 * (CSS custom properties), never hard-coded palette values.
 */

type Shape = 'circle' | 'spark' | 'ring'

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  g: number
  drag: number
  life: number
  age: number
  size: number
  color: string
  shape: Shape
  rot: number
  vr: number
  /** Ring only: how far the radius grows. */
  grow: number
  /** Ring only: stroke width. */
  lw: number
}

export interface BurstOptions {
  speed?: [number, number]
  size?: [number, number]
  life?: [number, number]
  gravity?: number
  shapes?: Shape[]
  colors?: string[]
}

export interface ParticleSystem {
  burst(x: number, y: number, count: number, options?: BurstOptions): void
  ring(x: number, y: number, color: string, max?: number, life?: number): void
  clear(): void
  destroy(): void
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)]

/**
 * Resolve a theme token (a bare `H S% L%` triple stored in a CSS variable) into a
 * canvas colour. Falls back to the foreground token when a theme lacks it.
 */
export function tokenColor(token: string): string {
  const style = getComputedStyle(document.documentElement)
  const value =
    style.getPropertyValue(`--${token}`).trim() || style.getPropertyValue('--foreground').trim()
  return value ? `hsl(${value})` : 'currentColor'
}

/** The brand gradient stops (+ the light tip colour) as canvas colours. */
export function brandColors(): string[] {
  return ['brand-gradient-from', 'brand-gradient-via', 'brand-gradient-to', 'cta-learn-tip'].map(
    tokenColor,
  )
}

function getContext2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  try {
    return canvas.getContext('2d')
  } catch {
    return null
  }
}

/** Creates a particle system on `canvas`, or a silent no-op one if 2D is unavailable. */
export function createParticles(canvas: HTMLCanvasElement): ParticleSystem {
  const ctx = getContext2d(canvas)
  if (!ctx || typeof requestAnimationFrame === 'undefined') {
    return { burst() {}, ring() {}, clear() {}, destroy() {} }
  }
  const c2d = ctx

  let particles: Particle[] = []
  let raf = 0
  let last = 0
  let w = 0
  let h = 0
  let fitDpr = 0

  function fit() {
    const dpr = window.devicePixelRatio || 1
    const nw = window.innerWidth
    const nh = window.innerHeight
    if (nw === w && nh === h && dpr === fitDpr) return
    w = nw
    h = nh
    fitDpr = dpr
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    c2d.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  function add(p: Partial<Particle>) {
    fit()
    particles.push({
      x: 0, y: 0, vx: 0, vy: 0, g: 0, drag: 0, life: 1, age: 0, size: 4,
      color: 'white', shape: 'circle', rot: 0, vr: 0, grow: 0, lw: 3,
      ...p,
    })
    if (!raf) {
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }
  }

  function draw(p: Particle, k: number) {
    c2d.save()
    c2d.globalAlpha = Math.max(0, 1 - k * k)
    c2d.translate(p.x, p.y)
    c2d.rotate(p.rot)
    c2d.fillStyle = p.color
    c2d.strokeStyle = p.color
    if (p.shape === 'circle') {
      c2d.beginPath()
      c2d.arc(0, 0, p.size * (1 - 0.4 * k), 0, Math.PI * 2)
      c2d.fill()
    } else if (p.shape === 'spark') {
      // four-point sparkle
      const s = p.size * 1.6 * (1 - 0.5 * k)
      c2d.beginPath()
      c2d.moveTo(0, -s)
      c2d.quadraticCurveTo(0, 0, s, 0)
      c2d.quadraticCurveTo(0, 0, 0, s)
      c2d.quadraticCurveTo(0, 0, -s, 0)
      c2d.quadraticCurveTo(0, 0, 0, -s)
      c2d.fill()
    } else {
      c2d.lineWidth = p.lw * (1 - k)
      c2d.beginPath()
      c2d.arc(0, 0, p.size + p.grow * (1 - Math.pow(1 - k, 3)), 0, Math.PI * 2)
      c2d.stroke()
    }
    c2d.restore()
  }

  function tick(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    c2d.clearRect(0, 0, w, h)
    particles = particles.filter((p) => {
      p.age += dt
      if (p.age >= p.life) return false
      const k = p.age / p.life
      const damp = Math.max(0, 1 - p.drag * dt)
      p.vx *= damp
      p.vy = p.vy * damp + p.g * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.rot += p.vr * dt
      draw(p, k)
      return true
    })
    if (particles.length) {
      raf = requestAnimationFrame(tick)
    } else {
      raf = 0
      c2d.clearRect(0, 0, w, h)
    }
  }

  const system: ParticleSystem = {
    burst(x, y, count, o = {}) {
      const {
        speed = [70, 200],
        size = [2, 5],
        life = [0.5, 0.9],
        gravity = 260,
        shapes = ['circle', 'spark'],
        colors = brandColors(),
      } = o
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2
        const s = rnd(speed[0], speed[1])
        add({
          x, y,
          vx: Math.cos(angle) * s,
          vy: Math.sin(angle) * s,
          g: gravity,
          drag: 2.2,
          life: rnd(life[0], life[1]),
          size: rnd(size[0], size[1]),
          color: pick(colors),
          shape: pick(shapes),
          rot: rnd(0, 6),
          vr: rnd(-6, 6),
        })
      }
    },
    ring(x, y, color, max = 70, life = 0.5) {
      add({ x, y, shape: 'ring', size: 6, grow: max, life, color, lw: 4 })
    },
    clear() {
      particles = []
      if (raf) cancelAnimationFrame(raf)
      raf = 0
      c2d.clearRect(0, 0, w, h)
    },
    destroy() {
      system.clear()
    },
  }
  return system
}
