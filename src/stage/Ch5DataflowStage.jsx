// Stage for lesson 5.4. Views, chosen by show.view:
//   db     - parcels written by four past schema versions, read by today's code; the row being
//            read gets the one glow, values filled from defaults are labelled "default"
//   rpc    - checkout → network (request lane, reply lane) → payments; a lost reply is a rose ✕.
//            show.veil hides what the checkout can't see; show.versions labels client and server
//   broker - parcel service → broker queue → email + analytics, joined by dashed connectors
//   done   - the three journeys in their fixed state, and the link to follow the build
// show.focus names the panel the current step is about; it gets the brighter title and border.
import { useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useDataflow, ROWS, TODAY_FIELDS, DEFAULTS, TIMEOUT_MS } from '../sim/ch5Dataflow'
import { Terminal } from './LogStage'
import './Stage.css'
import './Ch5Stage.css'

const REPO = 'https://github.com/Jaswantsinghh/ddia-course'
const val = (v) => (v === '' ? '""' : v == null ? 'unknown' : String(v))

function DbView() {
  const readRows = useDataflow((s) => s.readRows)
  const reading = useDataflow((s) => s.readingRow)
  return (
    <div className="panel c5-tbl is-focus">
      <div className="panel-h">
        <span className="chip chip-amber">DISK</span>
        <span className="panel-t">Parcels table</span>
        <span className="panel-sub">each row keeps the schema version it was written with · today's code is v4</span>
      </div>
      <div className="c5-tgrid mono" style={{ gridTemplateColumns: `64px 58px repeat(${TODAY_FIELDS.length}, minmax(0, 1fr))` }}>
        <span className="c5-th">written</span><span className="c5-th">schema</span>
        {TODAY_FIELDS.map((f) => <span key={f} className="c5-th">{f}</span>)}
        {ROWS.map((r) => {
          const done = readRows[r.id]
          return (
            <div key={r.id} className={`c5-trow ${reading === r.id ? 'is-now' : ''} ${done ? 'is-read' : ''}`}>
              <span className="c5-td c5-td-dim">{r.year}</span>
              <span className="c5-td c5-td-dim">v{r.ver}</span>
              {TODAY_FIELDS.map((f) => (
                f in r.fields
                  ? <span key={f} className="c5-td">{val(r.fields[f])}</span>
                  : done
                    ? <span key={f} className="c5-td is-default"><i>{val(DEFAULTS[f])}</i><small>default</small></span>
                    : <span key={f} className="c5-td is-absent">not stored</span>
              ))}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function RpcView({ focus, veil, versions }) {
  const calls = useDataflow((s) => s.calls)
  const charges = useDataflow((s) => s.charges)
  const replays = useDataflow((s) => s.replays)
  const packet = useDataflow((s) => s.packet)
  const idem = useDataflow((s) => s.idempotency)
  const counts = charges.reduce((m, c) => ({ ...m, [c.order]: (m[c.order] || 0) + 1 }), {})
  const PHASE = { sent: 'waiting for a reply…', waiting: 'waiting for a reply…', timeout: '⏱ timed out', ok: 'paid' }
  // charges and recognised repeats, in the order they happened per order number
  const rows = []
  charges.forEach((c, i) => {
    const dup = counts[c.order] > 1 && charges.findIndex((x) => x.order === c.order) !== i
    rows.push(
      <div key={'c' + i} className={`c5-charge ${dup ? 'is-dup' : ''}`}>
        <span>£24 · order {c.order}</span>
        <b>{dup ? 'charged again' : c.key ? `key ${c.key}` : ''}</b>
      </div>,
    )
    replays.filter((r) => r.order === c.order && !dup).forEach((r, j) => rows.push(
      <motion.div key={`r${i}-${j}`} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="c5-charge is-replay">
        <span>retry · key {r.key} → first result returned</span>
        <b>no charge</b>
      </motion.div>,
    ))
  })
  return (
    <div className={`c5-rpc ${veil ? 'is-veiled' : ''}`}>
      <div className={`panel c5-node c5-rpc-a ${focus === 'checkout' ? 'is-focus' : ''}`}>
        <div className="panel-h"><span className="panel-t">Checkout</span><span className="panel-sub">{versions ? 'v1 · the client, upgraded last' : idem ? 'sends an idempotency key' : 'the caller'}</span></div>
        <div className="c5-calls mono">
          {calls.map((c) => (
            <div key={c.order} className={`c5-call is-${c.phase}`} style={{ '--wait': `${TIMEOUT_MS}ms` }}>
              <span>order {c.order}{c.key ? <small> · key {c.key}</small> : null}</span>
              <b>{PHASE[c.phase]}</b>
            </div>
          ))}
          {calls.length === 0 && <p className="c5-q-empty c5-dim">no payments yet</p>}
        </div>
      </div>
      <div className="c5-wire c5-rpc-w">
        <div className="c5-lane is-req"><span className="mono">→ request</span></div>
        <div className="c5-lane is-res"><span className="mono">← reply</span></div>
        <AnimatePresence>
          {packet && (
            <motion.div key={packet.dir + packet.order} className={`c5-packet mono is-${packet.dir}`}
              initial={{ left: packet.dir === 'req' ? '0%' : '100%' }}
              animate={{ left: packet.lost ? '50%' : packet.dir === 'req' ? '100%' : '0%' }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.65, ease: 'easeInOut' }}>
              {packet.dir === 'req' ? `charge £24 · order ${packet.order}` : 'ok'}
            </motion.div>
          )}
        </AnimatePresence>
        {calls.some((c) => c.lost && (c.phase === 'waiting' || c.phase === 'timeout')) && <span className="c5-lost mono">✕<small>reply lost</small></span>}
      </div>
      <div className={`panel c5-node c5-rpc-b ${focus === 'payments' ? 'is-focus' : ''}`}>
        <div className="panel-h"><span className="chip chip-amber">DISK</span><span className="panel-t">Payments</span><span className="panel-sub">{versions ? 'v2 · the server, upgraded first' : 'charges made'}</span></div>
        <div className="c5-calls mono">
          {rows}
          {charges.length === 0 && <p className="c5-q-empty c5-dim">no charges recorded</p>}
        </div>
      </div>
      {veil && (
        <div className="c5-veil" aria-label="hidden: the checkout can't see this side">
          <span>the checkout can't see this side</span>
        </div>
      )}
    </div>
  )
}

function BrokerView({ focus }) {
  const queue = useDataflow((s) => s.queue)
  const delivered = useDataflow((s) => s.delivered)
  const emailUp = useDataflow((s) => s.emailUp)
  const flying = useDataflow((s) => s.flying)
  const sent = useDataflow((s) => s.sent)
  return (
    <div className="c5-brk">
      <div className={`panel c5-node ${focus === 'publisher' ? 'is-focus' : ''}`}>
        <div className="panel-h"><span className="panel-t">Parcel service</span><span className="panel-sub">publishes events</span></div>
        <div className="c5-calls mono">
          {sent.map((m, i) => <div key={m + i} className="c5-msg">{m}</div>)}
          {sent.length === 0 && <p className="c5-q-empty c5-dim">no events yet</p>}
        </div>
      </div>
      <div className={`c5-link ${flying?.to === 'broker' ? 'is-on' : ''}`}><span className="mono">publish</span></div>
      <div className={`panel c5-node ${focus === 'broker' ? 'is-focus' : ''}`}>
        <div className="panel-h"><span className="chip chip-amber">DISK</span><span className="panel-t">Broker</span><span className="panel-sub">keeps messages until delivered</span></div>
        <div className="c5-calls mono">
          <div className="c5-qh">waiting for email</div>
          {queue.map((m, i) => <div key={m + i} className="c5-msg is-waiting">{m}</div>)}
          {queue.length === 0 && <p className="c5-q-empty c5-dim">nothing waiting</p>}
        </div>
      </div>
      <div className="c5-consumers">
        {[['email', 'Email service', 'tells the customer'], ['analytics', 'Analytics', 'counts deliveries']].map(([k, t, sub]) => {
          const down = k === 'email' && !emailUp
          const list = delivered[k]
          return (
            <div key={k} className="c5-cons">
              <div className={`c5-link ${flying?.to === k ? 'is-on' : ''}`}><span className="mono">deliver</span></div>
              <div className={`panel c5-node ${down ? 'is-down' : ''} ${focus === k ? 'is-focus' : ''}`}>
                <div className="panel-h"><span className="panel-t">{t}</span><span className="panel-sub">{down ? 'down' : sub}</span></div>
                <div className="c5-calls mono">
                  {list.slice(-2).map((m, i) => <div key={m + i} className="c5-msg">{m}</div>)}
                  {list.length === 0 && <p className="c5-q-empty c5-dim">{down ? 'not running' : 'nothing received yet'}</p>}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// The chapter close: each journey in its fixed state, plus where to follow the build.
function DoneView() {
  const s = useDataflow()
  const read = Object.keys(s.readRows).length
  const filled = Object.values(s.readRows).reduce((n, r) => n + r.filled.length, 0)
  const tiles = [
    ['Database', 'old rows, new code', [`${read} rows from 4 schema versions read`, `${filled} values filled from defaults`, `${s.rewritten} rows rewritten`]],
    ['Service call', 'a lost reply, retried', [`order 3 retried with key pay-3`, 'charged once · first result returned', 'safe to retry any number of times']],
    ['Broker', 'a consumer that was down', [`${s.waitedMax} events held while email was down`, `${s.delivered.email.length} of ${s.published} delivered, in order`, 'publisher never noticed']],
  ]
  return (
    <div className="c5-done">
      <div className="c5-done-tiles">
        {tiles.map(([t, sub, lines]) => (
          <div key={t} className="panel c5-dtile">
            <div className="panel-h"><span className="panel-t">{t}</span><span className="panel-sub">{sub}</span></div>
            <ul className="mono">{lines.map((l) => <li key={l}><span className="c5-ok">✓</span>{l}</li>)}</ul>
          </div>
        ))}
      </div>
      <div className="panel c5-follow">
        <p>Chapter 6, replication, is being built in the open.</p>
        <a className="c5-follow-a mono" href={REPO} target="_blank" rel="noopener noreferrer">Star or watch the repo on GitHub ↗</a>
      </div>
    </div>
  )
}

function Meters({ view }) {
  const s = useDataflow()
  const read = Object.keys(s.readRows).length
  const filled = Object.values(s.readRows).reduce((n, r) => n + r.filled.length, 0)
  if (view === 'rpc') {
    return (
      <div className="meters">
        <div className={`meter ${s.timeouts ? 'is-wait' : ''}`}>
          <div className="meter-l">Calls that timed out</div>
          <div className="meter-n">{s.calls.length ? s.timeouts : '—'}</div>
          <div className="meter-s">{s.timeouts ? 'outcome unknown to the caller' : s.calls.length ? 'every call answered' : 'no payments yet'}</div>
        </div>
        <div className={`meter ${s.duplicates ? 'is-cost' : ''}`}>
          <div className="meter-l">Customers charged twice</div>
          <div className="meter-n">{s.calls.length ? s.duplicates : '—'}</div>
          <div className="meter-s">{s.duplicates ? 'a retry repeated the charge' : 'none so far'}</div>
        </div>
        <div className={`meter ${s.retriedSafe ? 'is-ok' : ''}`}>
          <div className="meter-l">Retries made safe</div>
          <div className="meter-n">{s.idempotency ? s.retriedSafe : '—'}</div>
          <div className="meter-s">{s.idempotency ? 'repeats recognised by their key' : 'no idempotency key yet'}</div>
        </div>
      </div>
    )
  }
  if (view === 'broker') {
    return (
      <div className="meters">
        <div className="meter">
          <div className="meter-l">Messages published</div>
          <div className="meter-n">{s.published || '—'}</div>
          <div className="meter-s">{s.published ? 'by the parcel service' : 'nothing published yet'}</div>
        </div>
        <div className={`meter ${s.queue.length ? 'is-warn' : ''}`}>
          <div className="meter-l">Waiting in the broker</div>
          <div className="meter-n">{s.published ? s.queue.length : '—'}</div>
          <div className="meter-s">{s.queue.length ? 'stored until email is back' : s.drained ? 'all caught up' : 'none waiting'}</div>
        </div>
        <div className="meter">
          <div className="meter-l">Emails sent</div>
          <div className="meter-n">{s.published ? s.delivered.email.length : '—'}</div>
          <div className="meter-s">{s.published ? `of ${s.published} events` : 'nothing published yet'}</div>
        </div>
      </div>
    )
  }
  if (view === 'done') {
    return (
      <div className="meters">
        <div className="meter is-ok">
          <div className="meter-l">Old rows read</div>
          <div className="meter-n">{read}<small> / {ROWS.length}</small></div>
          <div className="meter-s">0 rewritten</div>
        </div>
        <div className="meter is-ok">
          <div className="meter-l">Retries made safe</div>
          <div className="meter-n">{s.retriedSafe}</div>
          <div className="meter-s">no second charge</div>
        </div>
        <div className="meter is-ok">
          <div className="meter-l">Emails sent</div>
          <div className="meter-n">{s.delivered.email.length}<small> / {s.published}</small></div>
          <div className="meter-s">none lost while it was down</div>
        </div>
      </div>
    )
  }
  return (
    <div className="meters">
      <div className="meter">
        <div className="meter-l">Rows read by v4 code</div>
        <div className="meter-n">{read || '—'}{read ? <small> / {ROWS.length}</small> : null}</div>
        <div className="meter-s">{read ? 'written by v1 to v4' : 'nothing read yet'}</div>
      </div>
      <div className="meter">
        <div className="meter-l">Values filled from defaults</div>
        <div className="meter-n">{read ? filled : '—'}</div>
        <div className="meter-s">{read ? 'columns older rows never had' : 'nothing read yet'}</div>
      </div>
      <div className="meter">
        <div className="meter-l">Rows rewritten</div>
        <div className="meter-n">{read ? s.rewritten : '—'}</div>
        <div className="meter-s">{read ? 'old rows stay as they were' : 'nothing read yet'}</div>
      </div>
    </div>
  )
}

export default function Ch5DataflowStage({ show = {} }) {
  const term = useDataflow((s) => s.term)
  const view = show.view || 'db'
  useEffect(() => () => useDataflow.getState().reset(), [])
  return (
    <div className={`stage c5-root ${show.focus ? 'has-focus' : ''}`}>
      <div className="stage-top">
        {view === 'db' && <DbView />}
        {view === 'rpc' && <RpcView focus={show.focus} veil={!!show.veil && !show.revealed} versions={!!show.versions} />}
        {view === 'broker' && <BrokerView focus={show.focus} />}
        {view === 'done' && <DoneView />}
      </div>
      <div className="stage-bottom">
        <Terminal term={term} />
        <Meters view={view} />
      </div>
    </div>
  )
}
