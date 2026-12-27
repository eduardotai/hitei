import { useEffect, useLayoutEffect, useRef } from 'react'

const STIFFNESS = 70
const DAMPING = 8.5

/**
 * Moves toward `target` like a needle on a spring and hands every frame to `draw`.
 * Drawing goes straight to the DOM: sixty React renders a second would buy nothing.
 */
export function useSpring(target: number, draw: (value: number) => void) {
  const state = useRef({ value: 0, speed: 0 })
  const paint = useRef(draw)

  // A render can change what is drawn without moving the needle, as when the
  // language switches the decimal mark, so repaint after every one.
  useLayoutEffect(() => {
    paint.current = draw
    draw(state.current.value)
  })

  useEffect(() => {
    const s = state.current
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      s.value = target
      s.speed = 0
      paint.current(target)
      return
    }
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      // Small fixed steps keep the spring stable when a frame arrives late.
      let left = Math.min(now - last, 64) / 1000
      last = now
      while (left > 0) {
        const dt = Math.min(left, 1 / 120)
        s.speed += (STIFFNESS * (target - s.value) - DAMPING * s.speed) * dt
        s.value += s.speed * dt
        left -= dt
      }
      const settled = Math.abs(target - s.value) < 0.004 && Math.abs(s.speed) < 0.02
      if (settled) s.value = target
      paint.current(s.value)
      if (!settled) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target])
}
