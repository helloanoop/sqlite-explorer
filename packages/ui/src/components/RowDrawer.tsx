import type { ForeignKey } from '../lib/api';
import { useEffect } from 'react';
import { type JsonObject, toClipboardJson } from '../lib/json';
import { CopyButton } from './CopyButton';
import { Icon } from './Icon';
import { JsonTree } from './Value';

export function RowDrawer({
  row,
  foreignKeys,
  onClose,
}: {
  row: JsonObject;
  foreignKeys: ForeignKey[];
  onClose: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <aside className="drawer" role="dialog" aria-label="Row">
      <header className="drawer-header">
        <div className="drawer-title">
          <span className="drawer-eyebrow">Row</span>
        </div>
        <button type="button" className="icon-button" onClick={onClose} title="Close (Esc)" aria-label="Close">
          <Icon name="close" />
        </button>
      </header>

      <div className="drawer-actions">
        <CopyButton label="Copy JSON" text={() => toClipboardJson(row)} />
        <CopyButton label="Copy link" icon="link" text={() => window.location.href} />
      </div>
      <div className="drawer-body">
        <JsonTree value={row} foreignKeys={foreignKeys} />
      </div>
    </aside>
  );
}
