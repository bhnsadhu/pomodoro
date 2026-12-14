import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export function Sheet({ title, close, children }: {
  title: string; close: () => void; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return <dialog ref={dialog} aria-labelledby="sheet-title"
    onCancel={event => { event.preventDefault(); close(); }}
    onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <div className="sheet">
      <header>
        <h2 id="sheet-title">{title}</h2>
        <button className="close" aria-label="Close dialog" onClick={close}><X size={19} /></button>
      </header>
      <div className="sheet-body">{children}</div>
    </div>
  </dialog>;
}
