// Stage for lesson 5.4. Three views, chosen by show.view:
//   db     - parcels written by four past schema versions, read by today's code; the row being
//            read gets the one glow, values filled from defaults are outlined
//   rpc    - checkout → network (request lane, reply lane) → payments; a lost reply is a rose ✕
//   broker - parcel service → broker queue → email + analytics, joined by dashed connectors
// show.focus names the panel the current step is about; it gets the brighter title and border.
import { useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useDataflow, ROWS, TODAY_FIELDS, DEFAULTS } from '../sim/ch5Dataflow'
import { Terminal } from './LogStage'
import './Stage.css'
import './Ch5Stage.css'

const val = (v) => (v === '' ? '""' : v == null ? 'unknown' : String(v))
const QUEUE_SLOTS = 4

function DbView() {
  const readRows = useDataflow((s) => s.readRows)
  const reading = useDataflow((s) => s.readingRow)
  return (
    <div className="panel c5-tbl is-focus">
      <div className="panel-h">
        <span className="chip chip-amber">DISK</span>
        <span className="panel-t">Parcels table</span>
        <span className="panel-sub">each row keeps the schema version it was written with</span>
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
                  : <span key={f} className={`c5-td ${done ? 'is-default' : 'is-absent'} ${done && DEFAULTS[f] == null ? 'is-unknown' : ''}`}>{done ? val(DEFAULTS[f]) : 'not stored'}</span>
              ))}
            </div>
          )
        })}
      </div>
      <div className="c5-tfoot mono"><span>today's code is v5 and wants all {TODAY_FIELDS.length} columns</span><span><i className="c5-key-default" /> filled from a default while reading</span></div>
    </div>
  )
}

function RpcView({ focus }) {
  const calls = useDataflow((s) => s.calls)
  const charges = useDataflow((s) => s.charges)
  const packet = useDataflow((s) => s.packet)
  const idem = useDataflow((s) => s.idempotency)
  const counts = charges.reduce((m, c) => ({ ...m, [c.order]: (m[c.order] || 0) + 1 }), {})
  const PHASE = { sent: 'waiting for a reply…', waiting: 'waiting for a reply…', timeout: 'timed out', ok: 'paid' }
  return (
    <div className="c5-rpc">
      <div className={`panel c5-node ${focus === 'checkout' ? 'is-focus' : ''}`}>
        <div className="panel-h"><span className="panel-t">Checkout</span><span className="panel-sub">{idem ? 'sends an idempotency key' : 'the caller'}</span></div>
        <div className="c5-calls mono">
          {calls.map((c) => (
            <div key={c.order} className={`c5-call is-${c.phase}`}>
              <span>order {c.order}{c.key ? <small> · key {c.key}</small> : null}</span>
              <b>{PHASE[c.phase]}</b>
            </div>
          ))}
          {calls.length === 0 && <div className="c5-slot">order 1 · not paid yet</div>}
        </div>
      </div>
      <div className="c5-wire">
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
      <div className={`panel c5-node ${focus === 'payments' ? 'is-focus' : ''}`}>
        <div className="panel-h"><span className="chip chip-amber">DISK</span><span className="panel-t">Payments</span><span className="panel-sub">charges made</span></div>
        <div className="c5-calls mono">
          {charges.map((c, i) => {
            const dup = counts[c.order] > 1 && charges.findIndex((x) => x.order === c.order) !== i
            return (
              <div key={i} className={`c5-charge ${dup ? 'is-dup' : ''}`}>
                <span>£24 · order {c.order}</span>
                <b>{dup ? 'charged again' : c.key ? `key ${c.key}` : ''}</b>
              </div>
            )
          })}
          {charges.length === 0 && <div className="c5-slot">no charges recorded</div>}
        </div>
      </div>
    </div>
  )
}

function BrokerView({ focus }) {
  const queue = useDataflow((s) => s.queue)
  const delivered = useDataflow((s) => s.delivered)
  const emailUp = useDataflow((s) => s.emailUp)
  const flying = useDataflow((s) => s.flying)
  const sent = useDataflow((s) => s.sent)
  const slots = Math.max(QUEUE_SLOTS, queue.length)
  return (
    <div className="c5-brk">
      <div className={`panel c5-node ${focus === 'publisher' ? 'is-focus' : ''}`}>
        <div className="panel-h"><span className="panel-t">Parcel service</span><span className="panel-sub">publishes events</span></div>
        <div className="c5-calls mono">
          {sent.map((m, i) => <div key={m + i} className="c5-msg">{m}</div>)}
          {sent.length === 0 && <div className="c5-slot">no events yet</div>}
        </div>
      </div>
      <div className={`c5-link ${flying?.to === 'broker' ? 'is-on' : ''}`}><span className="mono">publish</span></div>
      <div className={`panel c5-node ${focus === 'broker' ? 'is-focus' : ''}`}>
        <div className="panel-h"><span className="chip chip-amber">DISK</span><span className="panel-t">Broker</span><span className="panel-sub">keeps messages until delivered</span></div>
        <div className="c5-calls mono">
          <div className="c5-qh">waiting for email</div>
          {Array.from({ length: slots }, (_, i) => (
            queue[i]
              ? <div key={queue[i] + i} className="c5-msg is-waiting">{queue[i]}</div>
              : <div key={'slot' + i} className="c5-slot">empty</div>
          ))}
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
                  {list.length === 0 && <div className="c5-slot">{down ? 'not running' : 'nothing received yet'}</div>}
                </div>
              </div>
            </div>
          )
        })}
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
        <div className={`meter ${s.timeouts ? 'is-warn' : ''}`}>
          <div className="meter-l">Calls that timed out</div>
          <div className="meter-n">{s.calls.length ? s.timeouts : '—'}</div>
          <div className="meter-s">{s.timeouts ? (s.duplicates || s.idempotency ? 'outcome unknown to the caller' : 'no reply arrived') : s.calls.length ? 'every call answered' : 'no payments yet'}</div>
        </div>
        <div className={`meter ${s.duplicates ? 'is-cost' : ''}`}>
          <div className="meter-l">Customers charged twice</div>
          <div className="meter-n">{s.calls.length ? s.duplicates : '—'}</div>
          <div className="meter-s">{s.duplicates ? 'a retry repeated the charge' : 'none so far'}</div>
        </div>
        <div className={`meter ${s.retriedSafe ? 'is-fast' : ''}`}>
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
          <div className="meter-s">{s.queue.length ? 'held until email is back' : s.drained ? 'all caught up' : 'none waiting'}</div>
        </div>
        <div className="meter">
          <div className="meter-l">Emails sent</div>
          <div className="meter-n">{s.published ? s.delivered.email.length : '—'}</div>
          <div className="meter-s">{s.published ? `of ${s.published} events` : 'nothing published yet'}</div>
        </div>
      </div>
    )
  }
  return (
    <div className="meters">
      <div className="meter">
        <div className="meter-l">Rows read by v5 code</div>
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
        {view === 'rpc' && <RpcView focus={show.focus} />}
        {view === 'broker' && <BrokerView focus={show.focus} />}
      </div>
      <div className="stage-bottom">
        <Terminal term={term} />
        <Meters view={view} />
      </div>
    </div>
  )
}
