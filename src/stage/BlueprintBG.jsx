// Full-screen blueprint: a fine grid, faint major lines, and tiny "packets"
// that travel along grid lines leaving trails — the system is always alive.
import { useEffect, useRef } from 'react'

export default function BlueprintBG() {
  const ref = useRef(null)

  useEffect(() => {
    const c = ref.current
    const ctx = c.getContext('2d')
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let w, h, dpr, raf
    const G = 28
    let packets = []

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = c.width = innerWidth * dpr
      h = c.height = innerHeight * dpr
      c.style.width = innerWidth + 'px'
      c.style.height = innerHeight + 'px'
      const count = Math.round((innerWidth * innerHeight) / 52000)
      packets = Array.from({ length: count }, spawn)
    }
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

    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const W = innerWidth, H = innerHeight
      // base
      const g = ctx.createRadialGradient(W * 0.35, H * 0.3, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.85)
      g.addColorStop(0, '#0b1526')
      g.addColorStop(0.55, '#070d18')
      g.addColorStop(1, '#03060b')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, W, H)
      // minor grid
      ctx.lineWidth = 1
      ctx.strokeStyle = 'rgba(40,74,122,0.13)'
      ctx.beginPath()
      for (let x = 0.5; x < W; x += G) { ctx.moveTo(x, 0); ctx.lineTo(x, H) }
      for (let y = 0.5; y < H; y += G) { ctx.moveTo(0, y); ctx.lineTo(W, y) }
      ctx.stroke()
      // major grid
      ctx.strokeStyle = 'rgba(52,96,160,0.16)'
      ctx.beginPath()
      for (let x = 0.5; x < W; x += G * 5) { ctx.moveTo(x, 0); ctx.lineTo(x, H) }
      for (let y = 0.5; y < H; y += G * 5) { ctx.moveTo(0, y); ctx.lineTo(W, y) }
      ctx.stroke()
      // registration crosses at major intersections
      ctx.strokeStyle = 'rgba(94,230,255,0.10)'
      ctx.beginPath()
      for (let x = G * 5; x < W; x += G * 10) for (let y = G * 5; y < H; y += G * 10) {
        ctx.moveTo(x - 4, y + .5); ctx.lineTo(x + 5, y + .5); ctx.moveTo(x + .5, y - 4); ctx.lineTo(x + .5, y + 5)
      }
      ctx.stroke()
      // packets
      for (const k of packets) {
        if (!reduce) k.p += k.v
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
      raf = requestAnimationFrame(draw)
    }
    resize()
    addEventListener('resize', resize)
    raf = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', resize) }
  }, [])

  return <canvas ref={ref} aria-hidden style={{ position: 'fixed', inset: 0, zIndex: 0 }} />
}
