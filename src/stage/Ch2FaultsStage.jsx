// Stage for lesson 2.3: the service drawn left to right as four columns (users, load balancers,
// app servers, disks); on phones the columns become rows, top to bottom. Request dots travel the
// path and stop with ✕ where something broke. Click any part to break or repair it. The header
// lamp shows whether the whole service is meeting its target, so a single fault and a real failure
// look visibly different. Under the disks, a block row shows how many copies of each block can
// still be read; once a second load balancer exists, its power strips are drawn too.
import { useEffect, useSyncExternalStore } from 'react'
import { motion } from 'framer-motion'
import { useFaults, BLOCKS, WINDOW, TARGET } from '../sim/ch2Faults'
import { Terminal } from './LogStage'
import './Stage.css'
import './Ch2Stage.css'

const COLX = { user: 8, lb: 31, app: 56, disk: 83 }
const ROWY = { user: 10, lb: 29, app: 55, disk: 78 }
const spread = (n, i) => (n === 1 ? 46 : 18 + (i * 56) / (n - 1))
const across = (n, i) => (n === 1 ? 50 : n === 2 ? 32 + i * 36 : 12 + (i * 76) / (n - 1))
const holds = (disk) => Object.keys(BLOCKS).filter((b) => BLOCKS[b].includes(disk))

const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(max-width: 900px)') : null
const subscribe = (fn) => { mq?.addEventListener?.('change', fn); return () => mq?.removeEventListener?.('change', fn) }
const useNarrow = () => useSyncExternalStore(subscribe, () => !!mq?.matches, () => false)

function usePositions() {
  const narrow = useNarrow()
  const lbs = useFaults((s) => s.lbs)
  const apps = useFaults((s) => s.apps)
  const disks = useFaults((s) => s.disks)
  const at = (col, n, i) => (narrow ? { x: across(n, i), y: ROWY[col] } : { x: COLX[col], y: spread(n, i) })
  const pos = { user: narrow ? { x: 50, y: ROWY.user } : { x: COLX.user, y: 46 } }
  lbs.forEach((p, i) => { pos[p.id] = at('lb', lbs.length, i) })
  apps.forEach((p, i) => { pos[p.id] = at('app', apps.length, i) })
  disks.forEach((p, i) => { pos[p.id] = at('disk', disks.length, i) })
  // power strips sit under the load balancers (wide) or beside them (narrow)
  pos.strip1 = narrow ? { x: 32, y: 39.5 } : { x: COLX.lb - 10, y: 90 }
  pos.strip2 = narrow ? { x: 68, y: 39.5 } : { x: COLX.lb + 4, y: 90 }
  pos.blocks = narrow ? { x: 50, y: 92 } : { x: COLX.disk, y: 90 }
  const labels = narrow
    ? Object.entries(ROWY).map(([k, y]) => ({ k, x: 3, y: y - 9.5, left: true }))
    : Object.entries(COLX).map(([k, x]) => ({ k, x, y: 0 }))
  return { pos, lbs, apps, disks, narrow, labels }
}
const COL_NAME = { user: 'users', lb: 'load balancers', app: 'app servers', disk: 'disks' }

function Packet({ p, pos }) {
  const pts = [pos.user]
  if (pos[p.lb]) pts.push(pos[p.lb])
  if (p.at !== 'lb' && p.app) pts.push(pos[p.app])
  if (p.at !== 'lb' && p.at !== 'app' && p.disk) pts.push(pos[p.disk])
  const ok = p.status === 'ok'
  if (!ok && pts.length > 1) {
    // stop a little short of the broken part so the ✕ doesn't cover its label
    const a = pts[pts.length - 2], b = pts[pts.length - 1]
    const d = Math.max(1, Math.abs(b.x - a.x) + Math.abs(b.y - a.y))
    const t = Math.min(0.5, 4 / d)
    pts[pts.length - 1] = { x: b.x - (b.x - a.x) * t, y: b.y - (b.y - a.y) * t }
  }
  const dur = 0.25 * pts.length
  return (
    <motion.i className={`c2-pk ${ok ? '' : 'is-fail'}`}
      initial={{ left: `${pts[0].x}%`, top: `${pts[0].y}%`, opacity: 0 }}
      animate={{ left: pts.map((q) => `${q.x}%`), top: pts.map((q) => `${q.y}%`), opacity: ok ? [0, 1, 1, 0] : [0, 1, 1, 1] }}
      transition={{ duration: dur, ease: 'linear' }}>
      {ok ? '' : '✕'}
    </motion.i>
  )
}

function Part({ part, kind, at }) {
  const powerOut = useFaults((s) => s.powerOut)
  const rollout = useFaults((s) => s.rollout)
  const lbs = useFaults((s) => s.lbs)
  const live = (l) => l.up && !(powerOut && l.power === 1)
  const dark = kind === 'lb' && part.up && !live(part)
  const active = kind === 'lb' && lbs.find(live)?.id === part.id
  const click = () => (part.up ? useFaults.getState().crash(part.id) : useFaults.getState().repair(part.id))
  // a down disk keeps its block labels (struck through): the data is still on it, just unreachable
  const sub = kind === 'disk' ? `blocks ${holds(part.id).join(' + ')}`
    : !part.up ? 'down' : dark ? 'no power' : part.bad ? (rollout === 'checking' ? 'failing · rolling back' : rollout === 'canary' ? 'canary · bad config' : 'bad config')
    : kind === 'lb' ? (active ? 'routes requests' : 'standby') : 'running'
  return (
    <button className={`c2-part c2-part-${kind} ${part.up && !dark ? '' : 'is-down'} ${part.bad ? 'is-bad' : ''}`}
      style={{ left: `${at.x}%`, top: `${at.y}%` }} onClick={click}
      title={part.up ? `Break ${part.id}` : `Repair ${part.id}`}
      aria-label={`${part.id}: ${part.up ? (dark ? 'no power' : 'running') : 'down'}${kind === 'disk' ? `, holds ${sub}` : ''}. Click to ${part.up ? 'break' : 'repair'}.`}>
      <b className="mono">{part.id}</b>
      <small className="mono">{sub}</small>
      {kind === 'disk' && !part.up && <small className="mono c2-down-tag">down</small>}
    </button>
  )
}

// One chip per block: how many of its two disks can still be read.
function BlockRow({ at, disks }) {
  return (
    <div className="c2-blocks mono" style={{ left: `${at.x}%`, top: `${at.y}%` }} aria-label="Block copies readable">
      {Object.entries(BLOCKS).map(([b, on]) => {
        const up = on.filter((id) => disks.find((d) => d.id === id)?.up).length
        return (
          <span key={b} className={`c2-blk ${up === 2 ? 'is-ok' : up === 1 ? 'is-one' : 'is-gone'}`} title={`block ${b}: ${up} of 2 copies readable`}>
            <b>{b}</b>{up === 0 ? 'unreachable' : `${up}/2`}
          </span>
        )
      })}
    </div>
  )
}

function Power({ pos, lbs, powerOut, narrow }) {
  if (lbs.length < 2) return null
  const strips = [1, 2].filter((k) => k === 1 || lbs.some((l) => l.power === 2))
  return (
    <>
      <svg className="c2-cords" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        {lbs.map((l) => {
          const s = pos[`strip${l.power}`], a = pos[l.id]
          // wide: strip 1's cords run up the left of the column, so they don't pass behind lb-2
          const pts = !narrow && l.power === 1 ? `${s.x},${s.y} ${s.x},${a.y} ${a.x},${a.y}` : `${s.x},${s.y} ${a.x},${a.y}`
          return <polyline key={l.id} points={pts} className={powerOut && l.power === 1 ? 'is-cut' : ''} />
        })}
      </svg>
      {strips.map((k) => (
        <div key={k} className={`c2-strip mono ${powerOut && k === 1 ? 'is-cut' : ''}`} style={{ left: `${pos[`strip${k}`].x}%`, top: `${pos[`strip${k}`].y}%` }}>
          power strip {k}{powerOut && k === 1 ? ' · cut' : ''}
        </div>
      ))}
    </>
  )
}

function System() {
  const { pos, lbs, apps, disks, labels, narrow } = usePositions()
  const packets = useFaults((s) => s.packets)
  const recent = useFaults((s) => s.recent)
  const failing = useFaults((s) => s.failing)
  const powerOut = useFaults((s) => s.powerOut)
  const chaos = useFaults((s) => s.chaos)
  const rollout = useFaults((s) => s.rollout)
  const justCaught = useFaults((s) => s.caughtNote)
  const dead = new Set([
    ...lbs.filter((l) => !l.up || (powerOut && l.power === 1)), ...apps.filter((a) => !a.up), ...disks.filter((d) => !d.up),
  ].map((p) => p.id))
  const links = [
    ...lbs.map((l) => [pos.user, pos[l.id], dead.has(l.id)]),
    ...lbs.flatMap((l) => apps.map((a) => [pos[l.id], pos[a.id], dead.has(l.id) || dead.has(a.id)])),
    ...apps.flatMap((a) => disks.map((d) => [pos[a.id], pos[d.id], dead.has(a.id) || dead.has(d.id)])),
  ]
  return (
    <div className="panel c2-sys">
      <div className="panel-h">
        <span className="panel-t">The service</span>
        <span className="panel-sub">click any part to break or repair it</span>
        {(chaos || justCaught) && (
          <span className="c2-note">
            {justCaught
              ? <span className={rollout === 'checking' ? 'is-bad' : ''}>{rollout === 'checking' ? 'canary check: a1 failing → rolling back' : 'canary check: rollout stopped and undone'}</span>
              : <span className="is-bad">breaking things at random</span>}
          </span>
        )}
        <span className={`c2-lamp mono ${failing ? 'is-bad' : 'is-ok'}`}>
          <i />{failing ? 'below target: the service is failing' : recent.length < 10 ? 'warming up' : 'meeting its target'}
        </span>
      </div>
      <div className="c2-sys-body">
        <div className="c2-cols mono">
          {labels.map((l) => (
            <span key={l.k} className={l.left ? 'is-left' : ''} style={{ left: `${l.x}%`, top: l.left ? `${l.y}%` : undefined }}>{COL_NAME[l.k]}</span>
          ))}
        </div>
        <svg className="c2-links" viewBox="0 0 100 100" preserveAspectRatio="none">
          {links.map(([a, b, off], i) => <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={off ? 'is-dead' : ''} />)}
        </svg>
        <div className="c2-users" style={{ left: `${pos.user.x}%`, top: `${pos.user.y}%` }}>
          <span>{Array.from({ length: 6 }, (_, i) => <i key={i} />)}</span>
        </div>
        <Power pos={pos} lbs={lbs} powerOut={powerOut} narrow={narrow} />
        {lbs.map((p) => <Part key={p.id} part={p} kind="lb" at={pos[p.id]} />)}
        {apps.map((p) => <Part key={p.id} part={p} kind="app" at={pos[p.id]} />)}
        {disks.map((p) => <Part key={p.id} part={p} kind="disk" at={pos[p.id]} />)}
        <BlockRow at={pos.blocks} disks={disks} />
        {packets.map((p) => <Packet key={p.key} p={p} pos={pos} />)}
        <div className="c2-slo mono">
          target: {Math.round(TARGET * 100)}% of the last {WINDOW} requests succeed
        </div>
      </div>
    </div>
  )
}

function Meters({ rolloutTally }) {
  const recent = useFaults((s) => s.recent)
  const faults = useFaults((s) => s.faults)
  const failures = useFaults((s) => s.failures)
  const failing = useFaults((s) => s.failing)
  const errs = useFaults((s) => s.rolloutErrors)
  const ok = recent.filter((x) => x === 'ok').length
  const share = recent.length ? Math.round((ok / recent.length) * 100) : null
  const tally = rolloutTally && (errs.everywhere != null || errs.canary != null)
  const most = Math.max(1, errs.everywhere || 0, errs.canary || 0)
  return (
    <div className="meters">
      <div className={`meter ${share == null ? '' : failing ? 'is-cost' : 'is-fast'}`}>
        <div className="meter-l">Requests succeeding</div>
        <div className="meter-n">{share ?? '—'}{share != null && <small> %</small>}</div>
        <div className="meter-s">{recent.length < WINDOW ? `${recent.length} so far · target uses ${WINDOW}` : `of the last ${WINDOW}`}</div>
      </div>
      <div className={`meter ${faults ? 'is-warn' : ''}`}>
        <div className="meter-l">Faults: parts that broke</div>
        <div className="meter-n">{faults}</div>
        <div className="meter-s">{faults ? 'inside the system' : 'nothing broken yet'}</div>
      </div>
      {rolloutTally ? (
        <div className="meter">
          <div className="meter-l">Errors per rollout</div>
          {tally ? (
            <div className="c2-tally mono">
              {['everywhere', 'canary'].map((k) => (
                <div key={k} className="c2-tally-r">
                  <span>{k === 'everywhere' ? 'all servers' : 'one first'}</span>
                  <b>{errs[k] ?? '—'}</b>
                  <span className="c2-tally-bar"><i className={k === 'everywhere' ? 'is-cost' : ''} style={{ width: `${((errs[k] || 0) / most) * 100}%` }} /></span>
                </div>
              ))}
            </div>
          ) : <div className="meter-n">—</div>}
          <div className="meter-s">{tally ? 'failed requests caused by each push' : 'no config pushed yet'}</div>
        </div>
      ) : (
        <div className={`meter ${failures ? 'is-cost' : ''}`}>
          <div className="meter-l">Failures: target missed</div>
          <div className="meter-n">{failures}</div>
          <div className="meter-s">{failures ? 'users noticed' : 'users noticed nothing'}</div>
        </div>
      )}
    </div>
  )
}

export default function Ch2FaultsStage({ show = {} }) {
  const term = useFaults((s) => s.term)
  useEffect(() => { useFaults.getState().start(); return () => useFaults.getState().stop() }, [])
  return (
    <div className="stage c2-root">
      <div className="stage-top">
        <System />
      </div>
      <div className="stage-bottom">
        <Terminal term={term} />
        <Meters rolloutTally={show.rollout} />
      </div>
    </div>
  )
}
