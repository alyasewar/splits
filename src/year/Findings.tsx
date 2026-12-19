import type { Finding } from '../lib/insight';

const width = (f: Finding, v: number) => `calc((100% - 112px) * ${(v / Math.max(f.a.v, f.b.v)).toFixed(3)})`;

/** What to do differently, each with the two numbers it rests on. */
export function Findings({ found }: { found: Finding[] }) {
  return (
    <section className="found">
      <h2>What your own days suggest</h2>
      <ol>
        {found.map((f) => (
          <li key={f.id}>
            <h3>{f.title}</h3>
            <dl>{[f.a, f.b].map((s, i) => <div key={s.label} className={i ? 'b' : 'a'}><dt>{s.label}</dt><dd><i style={{ width: width(f, s.v) }} /><b>{s.show}</b></dd></div>)}</dl>
            <p className="try">{f.tryThis}</p>
            <p className="note">{f.from}.</p>
          </li>
        ))}
      </ol>
      <p className="note">These compare your own days with each other. Two things happening together doesn't prove one caused the other.</p>
    </section>
  );
}
