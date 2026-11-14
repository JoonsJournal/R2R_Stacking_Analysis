// G9 (docs/D3_conclusion_rules.md 4장): a one-line conclusion of the rule table as fragments — the same look as ④'s
// [결론 ▾] (weak = "가능성", info = a note); a fragment with a link is a button handed to the screen's onLink.
import type { ConclusionFragment } from '../api';

export function FragmentLine({ frags, onLink, testid }: { frags: ConclusionFragment[]; onLink?: (l: NonNullable<ConclusionFragment['link']>) => void; testid: string }) {
  return (
    <div className="small chain-conclusion concl-line" data-testid={testid}>
      {frags.map((f, i) => (
        <button key={i} type="button" className={`concl-frag${f.tone ? ` ${f.tone}` : ''}`} data-testid={`${testid}-frag`} data-rule={f.rule}
          disabled={!f.link || !onLink} title={f.why ?? undefined} onClick={() => { if (f.link) onLink?.(f.link); }}>{f.text}</button>))}
    </div>
  );
}
