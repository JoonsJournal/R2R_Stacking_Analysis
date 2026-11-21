// "이번 버전에서 바뀐 것" (PLAN O9): docs/CHANGELOG.md's section of this version (GET /changelog) — shown once per
// version in this browser, again from the header's [바뀐 것].
import { useEffect, useState } from 'react';
import { api } from '../api';

const KEY = 'r2r.changelog.seen';

export function Md({ text }: { text: string }) {  // the few marks the changelog uses: ## / **…** / - lists / `code`
  const inline = (s: string) => s.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((p, i) => (p.startsWith('**') ? <b key={i}>{p.slice(2, -2)}</b>
    : p.startsWith('`') ? <code key={i}>{p.slice(1, -1)}</code> : p));
  return <>{text.split('\n').map((l, i) => (l.startsWith('## ') ? <h3 key={i} style={{ margin: '4px 0' }}>{l.slice(3)}</h3>
    : l.startsWith('- ') ? <div key={i} style={{ paddingLeft: 12 }}>· {inline(l.slice(2))}</div>
      : l.trim() ? <div key={i} style={{ marginTop: 6 }}>{inline(l)}</div> : null))}</>;
}

export function ChangelogButton() {
  const [cl, setCl] = useState<{ key: string | null; markdown: string } | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    api.changelog().then((r) => {
      setCl(r);
      let seen: string | null = null;
      try { seen = localStorage.getItem(KEY); } catch { /* private mode */ }
      if (r.key && r.markdown && seen !== r.key && !navigator.webdriver) setOpen(true); // (automated browsers: not over every test)
    }).catch(() => {});
  }, []);
  const close = () => { setOpen(false); try { if (cl?.key) localStorage.setItem(KEY, cl.key); } catch { /* not kept */ } };
  if (!cl?.markdown) return null;
  return (
    <>
      <button type="button" className="btn sm" data-testid="changelog-open" onClick={() => setOpen(true)} title="이번 버전에서 바뀐 것">바뀐 것</button>
      {open && (
        <div className="modal-back" role="dialog" aria-label="이번 버전에서 바뀐 것" data-testid="changelog" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
          <div className="panel modal small" style={{ maxWidth: 640, maxHeight: '80vh', overflow: 'auto' }}>
            <Md text={cl.markdown} />
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
              <button type="button" className="btn sm primary" data-testid="changelog-close" onClick={close}>확인</button></div>
          </div>
        </div>)}
    </>
  );
}
