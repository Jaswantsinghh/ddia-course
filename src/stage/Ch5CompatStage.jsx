// Stage for lesson 5.1: three app servers mid-upgrade (left), the object a server has decoded into
// memory (middle, RAM), and the shared database (right, DISK). The record being read or written
// gets the one glow; the server doing it gets a plain border.
import { useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useCompat, SERVERS, V1_FIELDS } from '../sim/ch5Compat'
import { Terminal } from './LogStage'
import './Stage.css'
import './Ch5Stage.css'

const show = (v) => (v === '' ? '""' : typeof v === 'string' ? `"${v}"` : String(v))

function Known({ v }) {
  // the v2 delta (note) is marked so you can tell which servers know about notes at a glance
  return <>knows: parcel, status, weightGrams{v === 2 && <>, <b className="c5-delta">note</b></>}</>
}

function Servers({ focus, rollback }) {
  const versions = useCompat((s) => s.versions)
  const upgrading = useCompat((s) => s.upgrading)
  const flow = useCompat((s) => s.flow)
  return (
    <div className={`panel c5-servers ${focus === 'servers' ? 'is-focus' : ''}`}>
      <div className="panel-h">
        <span className="panel-t">App servers</span>
        <span className="panel-sub">same app · upgraded one at a time</span>
      </div>
      <div className="c5-srv-b">
        {SERVERS.map((id) => {
          // the rollback quiz stages its question: s1 back on v1
          const rolled = rollback && id === 's1'
          const v = rolled ? 1 : versions[id]
          const active = flow?.server === id
          return (
            <div key={id} className={`c5-srv ${active ? `is-${flow.dir}` : ''} ${upgrading === id ? 'is-restarting' : ''} ${rolled ? 'is-rolled' : ''}`}>
              <div className="c5-srv-h mono"><b>{id}</b>{rolled && <small>rolled back</small>}<span className={`c5-ver ${v === 2 ? 'is-new' : ''}`}>v{v}</span></div>
              <div className="c5-srv-s mono">
                {upgrading === id ? 'restarting on v2…' : active ? (flow.dir === 'read' ? `reading ${flow.parcel}` : `writing ${flow.parcel}`) : <Known v={v} />}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Obj({ m, older }) {
  const encoding = useCompat((s) => s.encoding)
  // rose only when an unknown field is really being lost: a v1 write-back without the fix
  const losing = m.changed && !m.keeping
  return (
    <motion.div layout="position" initial={{ opacity: 0, y: -6 }} animate={{ opacity: older ? 0.62 : 1, y: 0 }} exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }} className={`c5-obj ${older ? 'is-older' : ''}`}>
      <div className="c5-obj-h mono"><b>{m.server} · v{m.ver} code</b><span>{m.op}</span></div>
      {Object.entries(m.record).map(([f, v]) => {
        const isNew = m.ver === 2 && f === 'note'
        return (
          <div key={f} className={`c5-field ${m.changed === f ? 'is-changed' : ''} ${m.defaulted?.includes(f) ? 'is-default' : ''} ${isNew ? 'is-new' : ''}`}>
            <span>{f}</span><b>{show(v)}</b>
            {m.defaulted?.includes(f) ? <small>default</small> : m.changed === f ? <small>changed</small> : isNew ? <small>new in v2</small> : <small />}
          </div>
        )
      })}
      {m.unknown?.length > 0 && (
        <div className={`c5-unknown ${m.keeping ? 'is-kept' : losing ? 'is-losing' : ''}`}>
          {m.keeping
            ? <>kept aside, untouched: {m.unknown.map((f) => <b key={f}>{f} = {show(m.keeping[f])}</b>)}</>
            : <>not understood, so not in the object: <b>{m.unknown.join(', ')}</b></>}
        </div>
      )}
      {!older && encoding && (
        <div className="c5-encstrip mono" aria-label="encoding the object into bytes">
          <span>encoding → bytes</span>
          <div>
            {Array.from({ length: 12 }, (_, i) => (
              <motion.i key={i} initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04, duration: 0.18 }} className={i === 11 ? 'is-now' : ''} />
            ))}
          </div>
        </div>
      )}
    </motion.div>
  )
}

function Memory({ focus, rollback }) {
  const all = useCompat((s) => s.memories)
  // a rolled-back server restarted: it holds nothing yet
  const ms = rollback ? all.filter((m) => m.server !== 's1') : all
  const allV2 = useCompat((s) => SERVERS.every((id) => s.versions[id] === 2)) && !rollback
  return (
    <div className={`panel c5-mem ${focus === 'mem' ? 'is-focus' : ''}`}>
      <div className="panel-h">
        <span className="chip chip-violet">RAM</span>
        <span className="panel-t">Objects in memory</span>
        <span className="panel-sub">{ms.length > 1 ? 'newest first' : 'decoded from the stored bytes'}</span>
      </div>
      {ms.length === 0 && (
        <div className="c5-fields mono">
          <div className="c5-slot-h">{allV2 ? 'a v2 object has four slots' : 'a v1 object has three slots'}</div>
          {V1_FIELDS.map((f) => <div key={f} className="c5-slot"><span>{f}</span><b>empty</b></div>)}
          {allV2
            ? <div className="c5-slot"><span>note</span><b>empty</b></div>
            : <div className="c5-slot is-missing"><span>note</span><b>no slot in v1</b></div>}
        </div>
      )}
      {ms.length > 0 && (
        <div className="c5-fields mono">
          <AnimatePresence initial={false} mode="popLayout">
            {ms.map((m, i) => <Obj key={m.id} m={m} older={i > 0} />)}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}

function Database({ focus }) {
  const db = useCompat((s) => s.db)
  const flow = useCompat((s) => s.flow)
  const lastLost = useCompat((s) => s.lastLost)
  const kept = useCompat((s) => s.kept)
  return (
    <div className={`panel c5-db ${focus === 'db' ? 'is-focus' : ''}`}>
      <div className="panel-h">
        <span className="chip chip-amber">DISK</span>
        <span className="panel-t">Parcels table</span>
        <span className="panel-sub">shared by all servers</span>
      </div>
      <div className="c5-recs">
        {Object.values(db).map((r) => {
          const on = flow?.parcel === r.parcel
          return (
            <div key={r.parcel} className={`c5-rec mono ${on ? `is-${flow.dir}` : ''}`}>
              {Object.entries(r).map(([f, v]) => (
                <div key={f} className={`c5-rf ${f === 'note' ? 'is-note' : ''} ${f === 'note' && kept ? 'is-survived' : ''}`}><span>{f}</span><b>{show(v)}</b>{f === 'note' && kept > 0 && <small>survived a v1 write</small>}</div>
              ))}
              <AnimatePresence>
                {lastLost === r.parcel && !('note' in r) && (
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="c5-rf is-lost">
                    <span>note</span><b>lost on the last write</b>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Meters({ rollback }) {
  const versions = useCompat((s) => s.versions)
  const db = useCompat((s) => s.db)
  const wroteNote = useCompat((s) => s.wroteNote)
  const lost = useCompat((s) => s.lost)
  const kept = useCompat((s) => s.kept)
  const tries = useCompat((s) => s.tries)
  const n2 = SERVERS.filter((id) => versions[id] === 2 && !(rollback && id === 's1')).length
  const notes = Object.values(db).filter((r) => 'note' in r).length
  return (
    <div className="meters">
      <div className="meter">
        <div className="meter-l">Servers on v2</div>
        <div className="meter-n">{n2}<small> / 3</small></div>
        <div className="meter-s">{n2 === 0 ? 'upgrade not started' : n2 < 3 ? 'v1 and v2 running side by side' : 'upgrade finished'}</div>
      </div>
      <div className="meter">
        <div className="meter-l">Delivery notes stored</div>
        <div className="meter-n">{wroteNote ? notes : '—'}</div>
        <div className="meter-s">{wroteNote ? 'records with a note field' : 'no note written yet'}</div>
      </div>
      {kept > 0 ? (
        <div className="meter is-ok">
          <div className="meter-l">Notes kept by v1</div>
          <div className="meter-n">{kept}</div>
          <div className="meter-s">{`survived a v1 write · ${lost} lost before the fix`}</div>
        </div>
      ) : (
        <div className={`meter ${lost ? 'is-cost' : ''}`}>
          <div className="meter-l">Delivery notes lost</div>
          <div className="meter-n">{tries ? lost : '—'}</div>
          <div className="meter-s">{!tries ? 'no v1 update yet' : lost ? 'erased with no error' : 'none so far'}</div>
        </div>
      )}
    </div>
  )
}

export default function Ch5CompatStage({ show = {} }) {
  const term = useCompat((s) => s.term)
  useEffect(() => () => useCompat.getState().reset(), [])
  return (
    <div className={`stage c5-root ${show.focus ? 'has-focus' : ''}`}>
      <div className="stage-top c5-compat-top">
        <Servers focus={show.focus} rollback={show.rollback} />
        <Memory focus={show.focus} rollback={show.rollback} />
        <Database focus={show.focus} />
      </div>
      <div className="stage-bottom">
        <Terminal term={term} />
        <Meters rollback={show.rollback} />
      </div>
    </div>
  )
}
