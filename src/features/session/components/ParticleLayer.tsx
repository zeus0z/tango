/**
 * ParticleLayer — a viewport-sized, click-through canvas that hosts the particle
 * system for the session-end celebrations. The system is exposed through
 * `systemRef` and torn down on unmount.
 */

import { useEffect, useRef, type RefObject } from 'react'
import { createParticles, type ParticleSystem } from '@/lib/particles'

interface ParticleLayerProps {
  systemRef: RefObject<ParticleSystem | null>
}

export function ParticleLayer({ systemRef }: ParticleLayerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const system = createParticles(canvas)
    systemRef.current = system
    return () => {
      system.destroy()
      systemRef.current = null
    }
  }, [systemRef])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 h-full w-full"
    />
  )
}
