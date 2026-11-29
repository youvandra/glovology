import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui/Button";
import { api } from "../../lib/api";
import { type NotionConnection, newPair, notionConnection } from "../../lib/notion-connection";

const POLL_MS = 2_000;

// Connect Notion: the sign-in opens in the browser, where the user picks the pages Glovology may
// use; this phone waits for the sealed connection under a random pair id. A reload keeps waiting.
export function NotionConnect({
  onConnected,
  onChange,
}: {
  onConnected?: () => void;
  onChange?: (connected: boolean) => void;
} = {}) {
  const [conn, setConn] = useState<NotionConnection | null>(notionConnection.read);
  const [pair, setPair] = useState<string | null>(() =>
    notionConnection.read() ? null : notionConnection.pending(),
  );
  const [error, setError] = useState<string | null>(null);
  // A ref, so a parent that re-renders every tick does not restart the polling.
  const connected = useRef(onConnected);
  connected.current = onConnected;
  const changed = useRef(onChange);
  changed.current = onChange;

  useEffect(() => {
    if (!pair) return;
    let stopped = false;
    const poll = async () => {
      if (stopped) return;
      // Another tab of the app may have collected the connection already.
      const have = notionConnection.read();
      if (have) {
        setConn(have);
        setPair(null);
        connected.current?.();
        changed.current?.(true);
        return;
      }
      if (!notionConnection.pending()) {
        setPair(null);
        return setError("Notion sign-in timed out. Try Connect Notion again.");
      }
      try {
        const found = await api.notionPair(pair);
        if (stopped) return;
        if (found) {
          notionConnection.save(found);
          notionConnection.setPending(null);
          setConn(found);
          setPair(null);
          connected.current?.();
          changed.current?.(true);
          return;
        }
      } catch (e) {
        setError((e as Error).message);
      }
      setTimeout(poll, POLL_MS);
    };
    poll();
    return () => {
      stopped = true;
    };
  }, [pair]);

  const connect = useCallback(() => {
    const next = newPair();
    notionConnection.setPending(next);
    setError(null);
    setPair(next);
    const url = api.notionConnectUrl(next);
    // The Even app may refuse a new window; then the sign-in takes this page and a reload resumes.
    // ("noopener" would make window.open return null even when the window opened.)
    const tab = window.open(url, "_blank");
    if (tab) tab.opener = null;
    else window.location.href = url;
  }, []);

  const disconnect = () => {
    notionConnection.save(null);
    setConn(null);
    onChange?.(false);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <span className="font-mono text-site-tag uppercase text-ink-3">Your Notion</span>
        <span className="text-app-label text-ink-3">
          {conn ? `Connected to ${conn.workspace}` : "Import protocols, save run logs"}
        </span>
      </div>
      {conn ? (
        <Button variant="quiet" className="w-full" onClick={disconnect}>
          Disconnect Notion
        </Button>
      ) : (
        <div className="flex gap-2">
          <Button variant="quiet" className="flex-1" onClick={connect} disabled={pair !== null}>
            {pair ? "Waiting for Notion…" : "Connect Notion"}
          </Button>
          {pair && (
            <Button
              variant="quiet"
              onClick={() => {
                notionConnection.setPending(null);
                setPair(null);
              }}
            >
              Cancel
            </Button>
          )}
        </div>
      )}
      {error && <p className="text-app-label text-danger">{error}</p>}
    </div>
  );
}
