// Erkennt, ob die App als Claude-Artifact läuft (dann gibt es window.claude.use).
type ClaudeUse = { use(name: string): Promise<any> };

export const claudeHost: ClaudeUse | null = (() => {
  try {
    const c = (window as any).claude;
    return c && typeof c.use === 'function' ? (c as ClaudeUse) : null;
  } catch {
    return null;
  }
})();

export const inArtifact = !!claudeHost;

export async function useCapability<T = any>(name: string): Promise<T | null> {
  if (!claudeHost) return null;
  try {
    return (await claudeHost.use(name)) as T | null;
  } catch {
    return null;
  }
}

/** Auf dem eigenen Server unter /monitor: nur der Übersichts-Monitor (mit Anmeldung wie alles andere) */
export const monitorOnly = !inArtifact && /^\/monitor\/?$/.test(location.pathname);

/** Auf dem eigenen Server unter /stundenplan: nur der Stundenplan im Vollbild, mit Anmeldung */
export const planOnly = !inArtifact && /^\/stundenplan\/?$/.test(location.pathname);
