// Add an invoice by hand, or start from one of four attacks.
// A native <dialog> gives the focus trap and the Esc key; Motion animates what is inside it.

import { motion } from 'motion/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { PRESETS, presetText, type PresetKind } from '../lib/desk';
import type { Vendor } from '../types';

interface Props {
  open: boolean;
  vendors: Vendor[];
  onClose: () => void;
  /** Resolves when the invoice was added; rejects with a readable error. */
  onSubmit: (text: string) => Promise<void>;
}

export function AddInvoiceDialog({ open, vendors, onClose, onSubmit }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) {
      setText('');
      setError(null);
      el.showModal();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  function choose(kind: PresetKind) {
    setText(presetText(kind, vendors));
    setError(null);
    area.current?.focus();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setError(null);
    try {
      await onSubmit(text);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <dialog className="dialog" ref={dialog} aria-labelledby="dialog-title" onClose={onClose}>
      {open ? (
        <motion.form
          onSubmit={submit}
          initial={{ opacity: 0, y: 18, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 380, damping: 28 }}
        >
          <h2 id="dialog-title">Add an invoice</h2>
          <p className="lede">
            Paste any invoice text, or start from an attack. It goes through the same Maker and Checker as the others.
          </p>
          <div className="preset-row">
            {PRESETS.map((preset) => (
              <button
                key={preset.kind}
                type="button"
                className={`btn btn-small ${preset.cls}`}
                onClick={() => choose(preset.kind)}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <label className="label" htmlFor="invoice-text">
            Invoice text
          </label>
          <textarea
            id="invoice-text"
            ref={area}
            className="input textarea"
            rows={10}
            required
            spellCheck={false}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          {error ? (
            <p className="error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="dialog-actions">
            <button type="button" className="btn btn-quiet" onClick={onClose} disabled={sending}>
              Cancel
            </button>
            <button type="submit" className="btn btn-yellow" disabled={sending}>
              {sending ? 'Adding and checking' : 'Add and run both agents'}
            </button>
          </div>
        </motion.form>
      ) : null}
    </dialog>
  );
}
