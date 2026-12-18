// Stage for lesson 2.2: the last 100 requests as bars (height = response time), in arrival order
// or lined up fastest to slowest, with horizontal rules for the average, median and 99th percentile.
// A side panel plots average response time against how busy the server is. In "pages" view each bar
// is a page that waited for its slowest backend call.
import { useLatency, stats, meanAt, SLOW, WINDOW } from '../sim/ch2Latency'
import { Terminal } from './LogStage'
import { useHint } from '../lesson/hint'
import './Stage.css'
import './Ch2Stage.css'

const niceMax = (m) => {
  const steps = [300, 500, 1000, 1500, 2000, 3000, 5000, 8000]
  return steps.find((x) => x >= m * 1.08) || Math.ceil(m / 1000) * 1000
}
const fmt = (n) => n.toLocaleString('en-US')

function Rule({ ms, max, label, cls }) {
  if (ms == null) return null
  const y = Math.min(100, (ms / max) * 100)
  return (
    <div className={`c2-rule ${cls}`} style={{ bottom: `${y}%` }}>
      <span className="mono">{label} {fmt(ms)} ms</span>
    </div>
  )
}

function Bars({ hidePct, slo, tail }) {
  const cmd = useHint((s) => s.cmd)
  const view = useLatency((s) => s.view)
  const reqs = useLatency((s) => s.reqs)
  const pages = useLatency((s) => s.pages)
  const sorted = useLatency((s) => s.sorted)
  const fan = useLatency((s) => s.fan)
  const load = useLatency((s) => s.load)
  const spikes = useLatency((s) => s.spikes)
  const list = view === 'pages' ? pages : reqs
  const st = stats(list)
  const max = niceMax(Math.max(view === 'pages' ? SLOW : 0, st?.max ?? 0))
  const order = sorted || view === 'pages' ? [...list].sort((a, b) => a.ms - b.ms) : list
  const rank = new Map(order.map((r, i) => [r.id, i]))
  const w = 100 / WINDOW
  return (
    <div className="panel c2-lat">
      <div className="panel-h">
        <span className="panel-t">{view === 'pages' ? `Last ${pages.length || 100} pages` : `Last ${reqs.length || 100} requests`}</span>
        <span className="panel-sub">{view === 'pages' ? 'bar height = how long the page took, fastest to slowest' : sorted ? 'bar height = response time, fastest to slowest' : 'bar height = response time, in the order they arrived'}</span>
        <span className="c2-note">
          {view === 'pages'
            ? <span>{fan} backend call{fan > 1 ? 's' : ''} per page</span>
            : <>
                <span className={load >= 0.9 ? 'is-bad' : ''}>server {Math.round(load * 100)}% busy</span>
                {spikes && <span className="is-bad">random pauses on</span>}
              </>}
        </span>
      </div>
      <div className="c2-lat-body">
        <div className="c2-axis mono"><span>{fmt(max)} ms</span><span>{fmt(max / 2)}</span><span>0</span></div>
        <div className="c2-plot">
          {list.length === 0 && (
            <div className="c2-plot-empty">
              <i className="c2-plot-base" />
              <span>{cmd && /^(send|load)/.test(cmd)
                ? <><code>$ {cmd}</code>: each {view === 'pages' ? 'page' : 'one'} becomes a bar; taller is slower.</>
                : <>Each {view === 'pages' ? 'page' : 'request'} becomes a bar here; taller is slower.</>}</span>
            </div>
          )}
          {list.map((r) => {
            const i = rank.get(r.id)
            const slow = view === 'pages' ? r.ms >= SLOW : r.pause
            return (
              <i key={r.id} className={`c2-bar ${slow ? 'is-slow' : ''}`}
                style={{ left: `${i * w}%`, width: `calc(${w}% - 1px)`, height: `${Math.min(100, (r.ms / max) * 100)}%` }} />
            )
          })}
          {view === 'pages'
            ? <>
                {!slo && <Rule ms={SLOW} max={max} label="1 second:" cls="is-limit" />}
                <Rule ms={st?.p50} max={max} label="median" cls="is-median" />
              </>
            : <>
                <Rule ms={st?.mean} max={max} label="average" cls="is-mean" />
                {!hidePct && <Rule ms={st?.p50} max={max} label="median" cls="is-median" />}
                {!hidePct && <Rule ms={st?.p99} max={max} label="p99" cls="is-p99" />}
              </>}
          {slo && list.length > 0 && (
            <>
              <Rule ms={200} max={max} label="target: median under" cls="is-slo" />
              <Rule ms={1000} max={max} label="target: p99 under" cls="is-slo" />
            </>
          )}
          {tail && sorted && view === 'requests' && list.length >= 50 && (
            <div className="c2-tail mono" style={{ left: `${95 * w}%`, width: `${5 * w}%` }}><span>the tail · slowest 5</span></div>
          )}
          {sorted && view === 'requests' && list.length >= 50 && (
            <>
              <div className="c2-mark mono" style={{ left: '50%' }}>50th bar</div>
              <div className="c2-mark mono" style={{ left: '99%' }}>99th</div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function Curve() {
  const load = useLatency((s) => s.load)
  const W = 100, H = 70
  const ymax = 2000
  const pts = []
  for (let b = 0; b <= 0.97; b += 0.01) pts.push(`${(b * W).toFixed(1)},${(H - Math.min(H, (meanAt(b) / ymax) * H)).toFixed(1)}`)
  const cy = H - Math.min(H, (meanAt(load) / ymax) * H)
  return (
    <div className="panel c2-curve">
      <div className="panel-h"><span className="panel-t">Busier server, longer waits</span></div>
      <div className="c2-curve-b">
        <div className="c2-curve-wrap">
        <div className="c2-curve-y mono"><span>2 s</span><span>1 s</span><span>0</span></div>
        <div className="c2-curve-plot">
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
            <line x1="0" y1={H} x2={W} y2={H} className="c2-curve-ax" />
            <line x1="0" y1="0" x2="0" y2={H} className="c2-curve-ax" />
            <line x1={W} y1="0" x2={W} y2={H} className="c2-curve-cap" />
            <polyline points={pts.join(' ')} className="c2-curve-line" />
          </svg>
          <i className={`c2-curve-dot ${load >= 0.9 ? 'is-hot' : ''}`} style={{ left: `${load * 100}%`, top: `${(cy / H) * 100}%` }} />
        </div>
        </div>
        <div className="c2-curve-x mono"><span>idle</span><span>how busy</span><span>100%</span></div>
        <div className="c2-curve-note">Height is the average response time. Near 100%, a new request usually finds others ahead of it and waits in line.</div>
      </div>
    </div>
  )
}

// "was … ms" under a meter when a comparison baseline exists; the arrow is rose when it got >20% worse
function Was({ now, was }) {
  if (was == null || now == null) return null
  const up = now > was * 1.2
  return <> · <span className={up ? 'c2-was-up' : ''}>was {fmt(was)} ms{up ? ' ↑' : ''}</span></>
}

function Meters({ hidePct }) {
  const base = useLatency((s) => s.baseline)
  const spikes = useLatency((s) => s.spikes)
  const view = useLatency((s) => s.view)
  const reqs = useLatency((s) => s.reqs)
  const pages = useLatency((s) => s.pages)
  const fan = useLatency((s) => s.fan)
  if (view === 'pages') {
    const slow = pages.filter((p) => p.ms >= SLOW).length
    const share = pages.length ? Math.round((slow / pages.length) * 100) : null
    const st = stats(pages)
    return (
      <div className="meters">
        <div className="meter">
          <div className="meter-l">Backend calls per page</div>
          <div className="meter-n">{fan}</div>
          <div className="meter-s">each one slow 1 time in 100</div>
        </div>
        <div className={`meter ${share == null ? '' : share >= 20 ? 'is-cost' : share > 3 ? 'is-warn' : 'is-fast'}`}>
          <div className="meter-l">Pages over 1 second</div>
          <div className="meter-n">{share ?? '—'}{share != null && <small> %</small>}</div>
          <div className="meter-s">{pages.length ? `${slow} of ${pages.length} pages` : 'no pages loaded'}</div>
        </div>
        <div className="meter">
          <div className="meter-l">Median page</div>
          <div className="meter-n">{st ? fmt(st.p50) : '—'}{st && <small> ms</small>}</div>
          <div className="meter-s">{st ? 'a typical page is still quick' : 'no pages loaded'}</div>
        </div>
      </div>
    )
  }
  const st = stats(reqs)
  const b = spikes && reqs.length ? base : null
  return (
    <div className="meters">
      <div className="meter">
        <div className="meter-l">Average</div>
        <div className="meter-n">{st ? fmt(st.mean) : '—'}{st && <small> ms</small>}</div>
        <div className="meter-s">sum ÷ count<Was now={st?.mean} was={b?.mean} /></div>
      </div>
      <div className={`meter ${st && !hidePct ? 'is-fast' : ''}`}>
        <div className="meter-l">Median (p50)</div>
        <div className="meter-n">{hidePct || !st ? '—' : fmt(st.p50)}{st && !hidePct && <small> ms</small>}</div>
        <div className="meter-s">{hidePct ? 'explained next' : b ? <>half are faster<Was now={st?.p50} was={b.p50} /></> : 'half are faster than this'}</div>
      </div>
      <div className={`meter ${st && !hidePct && st.p99 >= SLOW ? 'is-cost' : ''}`}>
        <div className="meter-l">99th percentile (p99)</div>
        <div className="meter-n">{hidePct || !st ? '—' : fmt(st.p99)}{st && !hidePct && <small> ms</small>}</div>
        <div className="meter-s">{hidePct ? 'explained next' : b ? <>1 in 100 slower<Was now={st?.p99} was={b.p99} /></> : 'only 1 in 100 is slower'}</div>
      </div>
    </div>
  )
}

export default function Ch2LatencyStage({ show = {} }) {
  const term = useLatency((s) => s.term)
  return (
    <div className="stage c2-root">
      <div className={`stage-top ${show.curve ? 'c2-lat-top' : ''}`}>
        <Bars hidePct={show.hidePct} slo={show.slo} tail={show.tail} />
        {show.curve && <Curve />}
      </div>
      <div className="stage-bottom">
        <Terminal term={term} />
        <Meters hidePct={show.hidePct} />
      </div>
    </div>
  )
}
