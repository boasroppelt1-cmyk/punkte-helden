import { useStore } from '../data/store';

const LABEL = { lokal: '📱 Nur dieses Gerät', verbunden: '☁️ Synchron', offline: '📴 Offline – wird später synchronisiert', verbinde: '⏳ Verbinde…', fehler: '⚠️ Sync-Fehler' };

export function SyncBadge() {
  const { sync } = useStore();
  return (
    <span className={'sync-badge s-' + sync.state} title={sync.detail}>
      {LABEL[sync.state]}
    </span>
  );
}
