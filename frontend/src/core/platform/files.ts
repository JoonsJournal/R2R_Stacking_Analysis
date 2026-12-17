// Files the user saves and opens (G9 §3 작업 공간 파일): a download of text under a name, and a file picked by the user
// read as text. Plain http works (U-96 — no File System Access API: it is for secure contexts only).

/** Hand `text` to the browser as a download under the name given. */
export function saveText(name: string, text: string, type = 'application/json'): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

/** Ask for one file (`accept`: the input's filter) and read it as text — null: none picked (or it could not be read). */
export function pickText(accept: string): Promise<{ name: string; text: string } | null> {
  return new Promise((done) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = accept; input.style.display = 'none';
    input.addEventListener('change', () => {
      const f = input.files?.[0];
      input.remove();
      if (!f) { done(null); return; }
      f.text().then((text) => done({ name: f.name, text }), () => done(null));
    }, { once: true });
    input.addEventListener('cancel', () => { input.remove(); done(null); }, { once: true });
    document.body.appendChild(input);
    input.click();
  });
}
