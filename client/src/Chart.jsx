// Grafik tanpa library: area (Chart) dan batang (Bars), dengan garis bantu putus-putus
const W = 600, H = 140;
const f = (v) => String(v).replace('.', ',');
const Grid = ({ top }) => [0, 0.5, 1].map((r) => <div key={r} className="gl" style={{ top: `${r * 100}%` }}><span>{f(+(top * (1 - r)).toFixed(1))}</span></div>);
const XL = ({ labels, active }) => {
  const t = Math.max(1, Math.ceil(labels.length / 8)), n = labels.length;
  return <div className="xl" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>{labels.map((l, i) => <span key={i} className={i === active ? 'on' : (n - 1 - i) % t === 0 ? '' : 'hide'}>{l}</span>)}</div>;
};
export default function Chart({ labels, steps, active, onPick, unit }) {
  const n = steps.length, top = Math.max(Math.ceil(Math.max(...steps, 1)), 2);
  const x = (i) => (n > 1 ? (i * W) / (n - 1) : W / 2), y = (v) => H - (v / top) * H;
  const pts = steps.map((v, i) => [x(i), y(v)]);
  const d = pts.reduce((a, p, i) => { if (!i) return `M${p[0]},${p[1]}`; const q = pts[i - 1], mx = (q[0] + p[0]) / 2; return `${a} C${mx},${q[1]} ${mx},${p[1]} ${p[0]},${p[1]}`; }, '');
  const [ax, ay] = pts[active] || [0, H];
  return (
    <div className="plot"><div className="pa">
      <Grid top={top} />
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        <defs><linearGradient id="fl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#10b981" stopOpacity=".32" /><stop offset="1" stopColor="#10b981" stopOpacity="0" /></linearGradient></defs>
        <path d={`${d} L${W},${H} L0,${H} Z`} fill="url(#fl)" /><path d={d} fill="none" stroke="#10b981" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="dot" style={{ left: `${(ax / W) * 100}%`, top: `${(ay / H) * 100}%` }} />
      <div className="tip" style={{ left: `${(ax / W) * 100}%`, top: `${(ay / H) * 100}%` }}><b>{f(steps[active] ?? 0)}</b><small>{unit}</small></div>
      <div className="cols">{steps.map((v, i) => <button key={i} style={{ left: `${(x(i) / W) * 100}%`, width: `${100 / n}%` }} aria-label={`${labels[i]}: ${v} ${unit}`} onClick={() => onPick(i)} />)}</div>
    </div><XL labels={labels} active={active} /></div>
  );
}
export function Bars({ labels, values, active, onPick, unit }) {
  const n = values.length, top = Math.max(Math.ceil(Math.max(...values, 1)), 2);
  return (
    <div className="plot"><div className="pa">
      <Grid top={top} />
      <div className="bars" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>{values.map((v, i) => <button key={i} className={i === active ? 'on' : ''} aria-label={`${labels[i]}: ${v} ${unit}`} onClick={() => onPick(i)}><i style={{ height: `${(v / top) * 100}%` }} /></button>)}</div>
      <div className="tip" style={{ left: `${((active + 0.5) / n) * 100}%`, top: `${100 - ((values[active] || 0) / top) * 100}%` }}><b>{f(values[active] ?? 0)}</b><small>{unit}</small></div>
    </div><XL labels={labels} active={active} /></div>
  );
}
