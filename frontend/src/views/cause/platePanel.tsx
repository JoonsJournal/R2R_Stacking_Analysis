// S7-191a: one framed panel of a plate card (판 2 · 12 · 13) — the title · the body · the foot's lines (one a line: the picture
// export draws text nodes on one line each) · the frame drawn in the 3 : 2 export (data-plate-box).
import type { ReactNode } from 'react';

export function PlatePanel({ title, foot, testid, children, legend }: { title: ReactNode; foot?: string; testid: string; children: ReactNode; /** (S8-10 §2-5: one line of symbols + words in place of the foot's lines) */ legend?: ReactNode }) {
  return (
    <div data-testid={testid} data-plate-box style={{ border: '1px solid var(--stroke-1)', borderRadius: 8, padding: '12px 16px', minWidth: 0 }}>
      <div style={{ fontWeight: 600, marginBottom: 8 }}>{title}</div>{children}
      {legend ? <div className="row" data-testid={`${testid}-legend`} style={{ marginTop: 8, gap: 14, flexWrap: 'wrap', alignItems: 'center', fontSize: 13, color: 'var(--text-2)' }}>{legend}</div>
        : foot && <div className="small muted" style={{ marginTop: 6 }}>{foot.split(' · ').map((x, j) => <div key={j}>{x}</div>)}</div>}
    </div>);
}
