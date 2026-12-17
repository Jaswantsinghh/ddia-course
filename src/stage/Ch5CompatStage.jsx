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

function Servers({ focus }) {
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
          const v = versions[id]
          const active = flow?.server === id
          return (
            <div key={id} className={`c5-srv ${active ? `is-${flow.dir}` : ''} ${upgrading === id ? 'is-restarting' : ''}`}>
              <div className="c5-srv-h mono"><b>{id}</b><span className={`c5-ver ${v === 2 ? 'is-new' : ''}`}>v{v}</span></div>
              <div className="c5-srv-s mono">
                {upgrading === id ? 'restarting on v2…' : active ? (flow.dir === 'read' ? `reading ${flow.parcel}` : `writing ${flow.parcel}`) : v === 2 ? 'knows: parcel, status, weightGrams, note' : 'knows: parcel, status, weightGrams'}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Memory({ focus }) {
  const m = useCompat((s) => s.memory)
  return (
    <div className={`panel c5-mem ${focus === 'mem' ? 'is-focus' : ''}`}>
      <div className="panel-h">
        <span className="chip chip-violet">RAM</span>
        <span className="panel-t">Object in memory</span>
        <span className="panel-sub">{m ? `${m.server} · v${m.ver} code` : 'decoded from the stored bytes'}</span>
      </div>
      {!m && (
        <div className="c5-fields mono">
          <div className="c5-slot-h">a v1 object has three slots</div>
          {V1_FIELDS.map((f) => <div key={f} className="c5-slot"><span>{f}</span><b>empty</b></div>)}
          <div className="c5-slot is-missing"><span>note</span><b>no slot in v1</b></div>
        </div>
      )}
      {m && (
        <div className="c5-fields mono">
          {Object.entries(m.record).map(([f, v]) => (
            <div key={f} className={`c5-field ${m.changed === f ? 'is-changed' : ''} ${m.defaulted?.includes(f) ? 'is-default' : ''}`}>
              <span>{f}</span><b>{show(v)}</b>
              {m.defaulted?.includes(f) && <small>default</small>}
              {m.changed === f && <small>changed</small>}
            </div>
          ))}
          {m.unknown?.length > 0 && (
            <div className={`c5-unknown ${m.keeping ? 'is-kept' : ''}`}>
              {m.keeping
                ? <>kept aside, untouched: <b>{m.unknown.join(', ')}</b></>
                : <>not understood, so not in the object: <b>{m.unknown.join(', ')}</b></>}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function Database({ focus, markNote }) {
  const db = useCompat((s) => s.db)
  const flow = useCompat((s) => s.flow)
  const lastLost = useCompat((s) => s.lastLost)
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
                <div key={f} className={`c5-rf ${f === 'note' ? 'is-note' : ''} ${f === 'note' && markNote ? 'is-unseen' : ''}`}><span>{f}</span><b>{show(v)}</b>{f === 'note' && markNote && <small>what v1 can't see</small>}</div>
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

function Meters() {
  const versions = useCompat((s) => s.versions)
  const db = useCompat((s) => s.db)
  const wroteNote = useCompat((s) => s.wroteNote)
  const lost = useCompat((s) => s.lost)
  const kept = useCompat((s) => s.kept)
  const tries = useCompat((s) => s.tries)
  const n2 = SERVERS.filter((id) => versions[id] === 2).length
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
      <div className={`meter ${lost && !kept ? 'is-cost' : ''}`}>
        <div className="meter-l">Delivery notes lost</div>
        <div className="meter-n">{tries ? lost : '—'}</div>
        <div className="meter-s">{!tries ? 'no v1 update yet' : kept ? 'since the fix, notes survive' : lost ? 'erased with no error' : 'none so far'}</div>
      </div>
    </div>
  )
}

export default function Ch5CompatStage({ show = {} }) {
  const term = useCompat((s) => s.term)
  useEffect(() => () => useCompat.getState().reset(), [])
  return (
    <div className={`stage c5-root ${show.focus ? 'has-focus' : ''}`}>
      <div className="stage-top c5-compat-top">
        <Servers focus={show.focus} />
        <Memory focus={show.focus} />
        <Database focus={show.focus} markNote={show.markNote} />
      </div>
      <div className="stage-bottom">
        <Terminal term={term} />
        <Meters />
      </div>
    </div>
  )
}
