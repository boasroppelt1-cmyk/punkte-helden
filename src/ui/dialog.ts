// Eigene Dialoge statt alert()/confirm() – die funktionieren in Claude-Artifacts nicht.
function open(message: string, buttons: { label: string; value: boolean; cls?: string }[]): Promise<boolean> {
  return new Promise((resolve) => {
    const back = document.createElement('div');
    back.className = 'dlg-back';
    const box = document.createElement('div');
    box.className = 'dlg';
    box.setAttribute('role', 'dialog');
    const p = document.createElement('p');
    p.textContent = message;
    const row = document.createElement('div');
    row.className = 'dlg-row';
    const done = (v: boolean) => {
      back.remove();
      resolve(v);
    };
    buttons.forEach((b) => {
      const btn = document.createElement('button');
      btn.className = 'btn ' + (b.cls ?? '');
      btn.textContent = b.label;
      btn.onclick = () => done(b.value);
      row.append(btn);
    });
    back.onclick = (e) => e.target === back && done(false);
    box.append(p, row);
    back.append(box);
    document.body.append(back);
    (row.lastElementChild as HTMLButtonElement | null)?.focus();
  });
}

export const askConfirm = (message: string, okLabel = 'Ja', danger = false) =>
  open(message, [
    { label: 'Abbrechen', value: false },
    { label: okLabel, value: true, cls: danger ? 'no' : 'primary' },
  ]);

export const showMessage = (message: string) => open(message, [{ label: 'OK', value: true, cls: 'primary' }]).then(() => undefined);
