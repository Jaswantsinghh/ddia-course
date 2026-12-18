// Full-screen blueprint: a fine grid, faint major lines, and tiny "packets"
// that travel along grid lines leaving trails — the system is always alive.
// The static layers are drawn once to an offscreen canvas and blitted. The packet loop only
// runs on the home page with the tab visible and motion allowed; otherwise one still frame.
import { useEffect, useRef } from 'react'

export default function BlueprintBG({ paused = false }) {
  const ref = useRef(null)
  const pausedRef = useRef(paused)
  const api = useRef(null)

  useEffect(() => {
    const c = ref.current
    const ctx = c.getContext('2d')
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    let dpr, raf = 0
    const G = 28
    let packets = []
    const base = document.createElement('canvas')

    const spawn = () => {
      const horiz = Math.random() < 0.6
      const lane = Math.floor(Math.random() * ((horiz ? innerHeight : innerWidth) / G)) * G
      return {
        horiz, lane,
        p: Math.random() * (horiz ? innerWidth : innerHeight),
        v: (0.25 + Math.random() * 0.9) * (Math.random() < 0.5 ? -1 : 1),
        hue: Math.random() < 0.82 ? '94,230,255' : '255,181,71',
        len: 30 + Math.random() * 90,
      }
    }

    // gradient, grids and registration crosses: drawn once per resize
    const drawBase = () => {
      const W = innerWidth, H = innerHeight
      base.width = W * dpr; base.height = H * dpr
      const b = base.getContext('2d')
      b.setTransform(dpr, 0, 0, dpr, 0, 0)
      const g = b.createRadialGradient(W * 0.35, H * 0.3, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.85)
      g.addColorStop(0, '#0b1526')
      g.addColorStop(0.55, '#070d18')
      g.addColorStop(1, '#03060b')
      b.fillStyle = g
      b.fillRect(0, 0, W, H)
      b.lineWidth = 1
      b.strokeStyle = 'rgba(40,74,122,0.13)'
      b.beginPath()
      for (let x = 0.5; x < W; x += G) { b.moveTo(x, 0); b.lineTo(x, H) }
      for (let y = 0.5; y < H; y += G) { b.moveTo(0, y); b.lineTo(W, y) }
      b.stroke()
      b.strokeStyle = 'rgba(52,96,160,0.16)'
      b.beginPath()
      for (let x = 0.5; x < W; x += G * 5) { b.moveTo(x, 0); b.lineTo(x, H) }
      for (let y = 0.5; y < H; y += G * 5) { b.moveTo(0, y); b.lineTo(W, y) }
      b.stroke()
      b.strokeStyle = 'rgba(94,230,255,0.10)'
      b.beginPath()
      for (let x = G * 5; x < W; x += G * 10) for (let y = G * 5; y < H; y += G * 10) {
        b.moveTo(x - 4, y + .5); b.lineTo(x + 5, y + .5); b.moveTo(x + .5, y - 4); b.lineTo(x + .5, y + 5)
      }
      b.stroke()
    }

    const frame = (move) => {
      const W = innerWidth, H = innerHeight
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.drawImage(base, 0, 0)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      for (const k of packets) {
        if (move) k.p += k.v
        const max = k.horiz ? W : H
        if (k.p < -k.len || k.p > max + k.len) Object.assign(k, spawn(), { p: k.v > 0 ? -k.len : max + k.len })
        const tail = k.p - Math.sign(k.v) * k.len
        const [x1, y1, x2, y2] = k.horiz ? [tail, k.lane + .5, k.p, k.lane + .5] : [k.lane + .5, tail, k.lane + .5, k.p]
        const lg = ctx.createLinearGradient(x1, y1, x2, y2)
        lg.addColorStop(0, `rgba(${k.hue},0)`)
        lg.addColorStop(1, `rgba(${k.hue},0.55)`)
        ctx.strokeStyle = lg
        ctx.lineWidth = 1.2
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke()
        ctx.fillStyle = `rgba(${k.hue},0.9)`
        ctx.fillRect(x2 - 1, y2 - 1, 2, 2)
      }
    }

    const loop = () => { frame(true); raf = requestAnimationFrame(loop) }
    const shouldRun = () => !pausedRef.current && !document.hidden && !motionQuery.matches
    // Start or stop the packet loop to match the current conditions.
    const sync = () => {
      if (shouldRun()) { if (!raf) raf = requestAnimationFrame(loop) }
      else if (raf) { cancelAnimationFrame(raf); raf = 0 }
    }

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      c.width = innerWidth * dpr
      c.height = innerHeight * dpr
      c.style.width = innerWidth + 'px'
      c.style.height = innerHeight + 'px'
      const count = Math.round((innerWidth * innerHeight) / 52000)
      packets = Array.from({ length: count }, spawn)
      drawBase()
      frame(false)
    }

    resize()
    sync()
    api.current = sync
    addEventListener('resize', resize)
    document.addEventListener('visibilitychange', sync)
    motionQuery.addEventListener('change', sync)
    return () => {
      cancelAnimationFrame(raf)
      api.current = null
      removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', sync)
      motionQuery.removeEventListener('change', sync)
    }
  }, [])

  useEffect(() => { pausedRef.current = paused; api.current?.() }, [paused])

  return <canvas ref={ref} aria-hidden style={{ position: 'fixed', inset: 0, zIndex: 0 }} />
}
