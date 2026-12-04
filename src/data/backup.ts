import type { AppData } from '../types';
import { fmtDate } from '../logic/points';
import { inArtifact, useCapability } from './env';
import { showMessage } from '../ui/dialog';
import { normalizeData } from './localRepo';

async function download(name: string, content: string, type: string) {
  if (inArtifact) {
    const dl = await useCapability<{ save(r: { filename: string; data: string }): Promise<void> }>('downloads');
    if (!dl) return showMessage('Speichern ist in dieser Ansicht nicht möglich. Öffne die App in der Claude-App oder auf claude.ai.');
    try {
      await dl.save({ filename: name, data: content });
    } catch (e: any) {
      if (e?.code !== 'declined') showMessage('Die Datei konnte nicht gespeichert werden (' + (e?.code ?? 'Fehler') + ').');
    }
    return;
  }
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

const stamp = () => new Date().toISOString().slice(0, 10);

export function exportJSON(d: AppData) {
  download(`punkte-helden-backup-${stamp()}.json`, JSON.stringify({ app: 'punkte-helden', version: 1, exportedAt: new Date().toISOString(), data: d }, null, 2), 'application/json');
}

const STATUS = { approved: 'bestätigt', pending: 'wartet', rejected: 'abgelehnt', undone: 'rückgängig' };

export function exportCSV(d: AppData) {
  const kid = (id: string) => d.kids.find((k) => k.id === id)?.name ?? id;
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['Datum', 'Kind', 'Aufgabe', 'Kategorie', 'Punkte', 'Status', 'Notiz'].map(esc).join(';')];
  [...d.entries]
    .sort((a, b) => a.createdAt - b.createdAt)
    .forEach((e) => rows.push([fmtDate(e.createdAt), kid(e.kidId), e.title, e.category, e.points, STATUS[e.status], e.note ?? ''].map(esc).join(';')));
  // BOM, damit Excel Umlaute richtig anzeigt
  download(`punkte-helden-eintraege-${stamp()}.csv`, '﻿' + rows.join('\r\n'), 'text/csv;charset=utf-8');
}

export async function readBackup(file: File): Promise<AppData> {
  const json = JSON.parse(await file.text());
  const d: AppData = json.data ?? json;
  if (!Array.isArray(d.kids) || !Array.isArray(d.tasks) || !Array.isArray(d.entries) || !d.settings) throw new Error('Keine gültige Backup-Datei');
  return normalizeData(d);
}
