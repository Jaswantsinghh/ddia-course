// Stage for lesson 2.3: the service drawn left to right as four columns (users, load balancers,
// app servers, disks). Request dots travel the path and stop with ✕ where something broke.
// Click any part to break or repair it. The header lamp shows whether the whole service is
// meeting its target, so a single fault and a real failure look visibly different.
import { useEffect } from 'react'
import { motion } from 'framer-motion'
import { useFaults, BLOCKS, WINDOW, TARGET } from '../sim/ch2Faults'
import { Terminal } from './LogStage'
import './Stage.css'
import './Ch2Stage.css'

const COLX = { user: 8, lb: 31, app: 56, disk: 83 }
const spread = (n, i) => (n === 1 ? 52 : 22 + (i * 60) / (n - 1))
const holds = (disk) => Object.keys(BLOCKS).filter((b) => BLOCKS[b].includes(disk))

function usePositions() {
  const lbs = useFaults((s) => s.lbs)
  const apps = useFaults((s) => s.apps)
  const disks = useFaults((s) => s.disks)
  const pos = { user: { x: COLX.user, y: 52 } }
  lbs.forEach((p, i) => { pos[p.id] = { x: COLX.lb, y: spread(lbs.length, i) } })
  apps.forEach((p, i) => { pos[p.id] = { x: COLX.app, y: spread(apps.length, i) } })
  disks.forEach((p, i) => { pos[p.id] = { x: COLX.disk, y: spread(disks.length, i) } })
  return { pos, lbs, apps, disks }
}

function Packet({ p, pos }) {
  const pts = [pos.user]
  if (pos[p.lb]) pts.push(pos[p.lb])
  if (p.at !== 'lb' && p.app) pts.push(pos[p.app])
  if (p.at !== 'lb' && p.at !== 'app' && p.disk) pts.push(pos[p.disk])
  const ok = p.status === 'ok'
  if (!ok && pts.length > 1) {
    // stop a little short of the broken part so the ✕ doesn't cover its label
    const a = pts[pts.length - 2], b = pts[pts.length - 1]
    const t = Math.min(0.5, 3 / Math.max(1, Math.abs(b.x - a.x)))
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
  const sub = !part.up ? 'down' : dark ? 'no power' : part.bad ? (rollout === 'canary' ? 'canary · bad config' : 'bad config')
    : kind === 'disk' ? `blocks ${holds(part.id).join(' + ')}` : kind === 'lb' ? (active ? 'routes requests' : 'standby') : 'running'
  return (
    <button className={`c2-part c2-part-${kind} ${part.up && !dark ? '' : 'is-down'} ${part.bad ? 'is-bad' : ''}`}
      style={{ left: `${at.x}%`, top: `${at.y}%` }} onClick={click}
      title={part.up ? `Break ${part.id}` : `Repair ${part.id}`}>
      <b className="mono">{part.id}</b>
      <small className="mono">{sub}</small>
      {kind === 'lb' && lbs.length > 1 && <small className="mono c2-power">power strip {part.power}</small>}
    </button>
  )
}

function System() {
  const { pos, lbs, apps, disks } = usePositions()
  const packets = useFaults((s) => s.packets)
  const recent = useFaults((s) => s.recent)
  const failing = useFaults((s) => s.failing)
  const powerOut = useFaults((s) => s.powerOut)
  const chaos = useFaults((s) => s.chaos)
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
            {justCaught ? <span className="is-warn">canary check: a1 failed, rollout stopped and undone</span> : <span className="is-bad">breaking things at random</span>}
          </span>
        )}
        <span className={`c2-lamp mono ${failing ? 'is-bad' : 'is-ok'}`}>
          <i />{failing ? 'below target: the service is failing' : recent.length < 10 ? 'warming up' : 'meeting its target'}
        </span>
      </div>
      <div className="c2-sys-body">
        <div className="c2-cols mono">
          <span style={{ left: `${COLX.user}%` }}>users</span>
          <span style={{ left: `${COLX.lb}%` }}>load balancers</span>
          <span style={{ left: `${COLX.app}%` }}>app servers</span>
          <span style={{ left: `${COLX.disk}%` }}>disks</span>
        </div>
        <svg className="c2-links" viewBox="0 0 100 100" preserveAspectRatio="none">
          {links.map(([a, b, off], i) => <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={off ? 'is-dead' : ''} />)}
        </svg>
        <div className="c2-users" style={{ left: `${COLX.user}%`, top: '52%' }}>
          <span>{Array.from({ length: 6 }, (_, i) => <i key={i} />)}</span>
        </div>
        {lbs.map((p) => <Part key={p.id} part={p} kind="lb" at={pos[p.id]} />)}
        {apps.map((p) => <Part key={p.id} part={p} kind="app" at={pos[p.id]} />)}
        {disks.map((p) => <Part key={p.id} part={p} kind="disk" at={pos[p.id]} />)}
        {packets.map((p) => <Packet key={p.key} p={p} pos={pos} />)}
        <div className="c2-slo mono">
          target: {Math.round(TARGET * 100)}% of the last {WINDOW} requests succeed
        </div>
      </div>
    </div>
  )
}

function Meters() {
  const recent = useFaults((s) => s.recent)
  const faults = useFaults((s) => s.faults)
  const failures = useFaults((s) => s.failures)
  const failing = useFaults((s) => s.failing)
  const ok = recent.filter((x) => x === 'ok').length
  const share = recent.length ? Math.round((ok / recent.length) * 100) : null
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
      <div className={`meter ${failures ? 'is-cost' : ''}`}>
        <div className="meter-l">Failures: target missed</div>
        <div className="meter-n">{failures}</div>
        <div className="meter-s">{failures ? 'users noticed' : 'users noticed nothing'}</div>
      </div>
    </div>
  )
}

export default function Ch2FaultsStage() {
  const term = useFaults((s) => s.term)
  useEffect(() => { useFaults.getState().start(); return () => useFaults.getState().stop() }, [])
  return (
    <div className="stage c2-root">
      <div className="stage-top">
        <System />
      </div>
      <div className="stage-bottom">
        <Terminal term={term} />
        <Meters />
      </div>
    </div>
  )
}
