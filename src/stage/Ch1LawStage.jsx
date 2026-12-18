// Stage for lesson 1.5. Two modes:
//   services — a bike-share app as one program or as four services; one request traced through it
//   erase    — the same app's data stores, and one rider who has asked to be erased
import { motion, AnimatePresence } from 'framer-motion'
import { useLaw, MODULES, RIDER, holding, STORE_NAMES } from '../sim/ch1Law'
import { Terminal } from './LogStage'
import './Stage.css'
import './Ch1Stage.css'

/* ───────────── services ───────────── */
function Services() {
  const split = useLaw((s) => s.split)
  const slow = useLaw((s) => s.slow)
  const trace = useLaw((s) => s.trace)
  return (
    <div className="panel c1-svc">
      <div className="panel-h">
        <span className="panel-t">Bike-share app: one request, “rent a bike”</span>
        <span className="panel-sub">{split ? '4 services, 4 deploys' : 'one program, one deploy'}</span>
      </div>
      <div className={`c1-svc-body ${split ? 'is-split' : ''}`}>
        <div className="c1-svc-row">
          <div className="c1-svc-end mono">request</div>
          <div className="c1-svc-flow">
            {MODULES.map((m, i) => (
              <div key={m.key} className="c1-svc-cell">
                {i > 0 && (
                  <div className={`c1-link ${split ? 'is-net' : ''} ${trace?.hop === i - 1 ? 'is-busy' : ''} ${trace?.hop === i - 1 && trace.status === 'timeout' ? 'is-lost' : ''}`}>
                    <span className="c1-link-l mono">{split ? 'network' : 'call'}</span>
                    {trace?.hop === i - 1 && trace.status === 'ok' && <i className="c1-link-dot" />}
                    {trace?.hop === i - 1 && trace.status === 'timeout' && <b className="c1-link-q mono">?</b>}
                  </div>
                )}
                <motion.div layout className={`c1-mod ${trace?.at === i ? 'is-on' : ''} ${slow && m.key === 'payments' ? 'is-slow' : ''}`}>
                  <b className="mono">{m.key}</b>
                  <span>{m.does}</span>
                  <small className="mono">{m.team}</small>
                  {split && <em className="mono">deploys on its own</em>}
                </motion.div>
              </div>
            ))}
          </div>
          <div className="c1-svc-end mono">reply</div>
        </div>
        <div className="c1-svc-note">
          {split
            ? 'Each team ships when it’s ready. Every arrow is now a trip over the network, and each trip can be slow or lost.'
            : 'All four parts live in one program. A call between them is an ordinary function call: instant, and it either returns or throws. But one team’s change waits for everyone’s release.'}
        </div>
      </div>
    </div>
  )
}

/* ───────────── erasure ───────────── */
function Store({ id, title, sub, children, count, readOnly }) {
  const op = useLaw((s) => s.op)
  const found = useLaw((s) => s.found)
  const searching = op?.type === 'find' && op.store === id
  return (
    <div className={`panel c1-store ${searching ? 'is-search' : ''} ${found && !count ? 'is-clean' : ''}`}>
      <div className="panel-h c1-der-h">
        <span className="panel-t">{title}</span><span className="panel-sub">{sub}</span>
        {found && <span className={`c1-badge mono ${count ? 'c1-badge-holds' : 'c1-badge-in-sync'}`}>{count ? `holds rider-${RIDER}` : 'clean'}</span>}
      </div>
      <div className="c1-store-body">{children}</div>
      {readOnly && <div className="c1-store-f mono">{readOnly}</div>}
    </div>
  )
}

function Erase() {
  const s = useLaw()
  const h = holding(s)
  const lit = (id) => s.found && id === RIDER
  return (
    <div className="c1-erase">
      <Store id="riders" title="Riders table" sub="system of record" count={h.riders}>
        <AnimatePresence initial={false}>
          {s.riders.map((r) => (
            <motion.div key={r.id} layout className={`c1-rec mono ${lit(r.id) ? 'is-match' : ''}`} exit={{ opacity: 0, x: 20 }}>
              <span className="c1-dim">rider-{r.id}</span><span>{r.name}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </Store>
      <Store id="log" title="Ride log" sub="append-only: new lines go on the end" count={h.log}>
        <div className="c1-logrows">
          {s.log.map((e, i) => (
            <div key={e.n} className={`c1-rec mono ${lit(e.rider) ? 'is-match' : ''} ${s.op?.type === 'rewrite' && i <= s.op.pos ? (e.rider === RIDER ? 'is-skip' : 'is-copied') : ''}`}>
              <span className="c1-dim">{String(e.n).padStart(2, '0')}</span><span>rider-{e.rider}</span><span>{e.ev}</span>
            </div>
          ))}
        </div>
      </Store>
      <Store id="stats" title="Analytics copy" sub="derived: rides per rider" count={h.stats}>
        {s.stats.map((r, i) => (
          <div key={r.id} className={`c1-rec mono ${lit(r.id) ? 'is-match' : ''} ${s.op?.type === 'rebuild' && i === s.op.pos ? 'is-rebuild' : ''}`}>
            <span className="c1-dim">rider-{r.id}</span><span>{r.rides} ride{r.rides === 1 ? '' : 's'}</span>
          </div>
        ))}
      </Store>
      <Store id="backup" title="Nightly backup" sub="a frozen copy of last night" count={h.backup} readOnly="can't be edited · deleted automatically after 30 days">
        <div className={`c1-rec mono ${s.found && s.backup.holds ? 'is-match' : ''}`}><span className="c1-dim">riders</span><span>{s.backup.riders} rows</span></div>
        <div className={`c1-rec mono ${s.found && s.backup.holds ? 'is-match' : ''}`}><span className="c1-dim">ride log</span><span>{s.backup.log} entries</span></div>
      </Store>
    </div>
  )
}

function Meters({ mode }) {
  const s = useLaw()
  if (mode === 'services') {
    const l = s.last
    return (
      <div className="meters">
        <div className="meter"><div className="meter-l">things to deploy</div><div className="meter-n">{s.split ? 4 : 1}</div><div className="meter-s">{s.split ? 'one per service' : 'the whole app at once'}</div></div>
        <div className={`meter ${l?.hops ? 'is-cost' : ''}`}><div className="meter-l">network hops per rental</div><div className="meter-n">{l ? l.hops : '—'}</div><div className="meter-s">{l ? (l.hops ? 'each one can fail' : 'nothing crosses a network') : 'trace a request'}</div></div>
        <div className={`meter ${l?.outcome === 'unknown' ? 'is-cost' : ''}`}><div className="meter-l">last rental</div><div className="meter-n">{l ? (l.outcome === 'unknown' ? '?' : l.ms) : '—'}<small>{l && l.outcome !== 'unknown' ? ' ms' : ''}</small></div><div className="meter-s">{l ? (l.outcome === 'unknown' ? 'outcome unknown' : 'bike unlocked') : 'trace a request'}</div></div>
      </div>
    )
  }
  const h = holding(s)
  const places = Object.values(h).filter(Boolean).length
  const left = Object.entries(h).filter(([k, n]) => n && k !== 'backup').map(([k]) => STORE_NAMES[k])
  return (
    <div className="meters">
      <div className={`meter ${s.found ? (places > 1 ? 'is-cost' : 'is-win') : ''}`}><div className="meter-l">places holding rider-{RIDER}</div><div className="meter-n">{s.found ? places : '—'}<small> of 4</small></div><div className="meter-s">{s.found ? (left.length ? `left: ${left.join(', ')}` : 'only the backup, until it expires') : 'search first'}</div></div>
      <div className="meter"><div className="meter-l">records of rider-{RIDER}</div><div className="meter-n">{s.found ? Object.values(h).reduce((a, b) => a + b, 0) : '—'}</div><div className="meter-s">rows, log lines and counts</div></div>
      <div className="meter"><div className="meter-l">backup clears in</div><div className="meter-n">30<small> days</small></div><div className="meter-s">old backups are deleted on a schedule</div></div>
    </div>
  )
}

export default function Ch1LawStage({ show = {} }) {
  const term = useLaw((s) => s.term)
  const mode = show.mode || 'services'
  return (
    <div className="stage c1-root">
      <div className="stage-top">
        {mode === 'services' ? <Services /> : <Erase />}
      </div>
      <div className="stage-bottom">
        <Terminal term={term} />
        <Meters mode={mode} />
      </div>
    </div>
  )
}
