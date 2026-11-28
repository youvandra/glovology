import { useState } from "react";
import { Pill } from "../../components/Pill";
import { Button } from "../../components/ui/Button";
import { api, type ParseResult } from "../../lib/api";
import { readLabCode, saveLabCode } from "../../lib/lab-code";
import { SAMPLE_PROTOCOL } from "./sample";

type Props = {
  onParsed: (title: string, protocol: string, result: ParseResult) => void;
};

// At the desk, before gloves: bring the protocol in and let Glovology split and check it.
export function SetupPage({ onParsed }: Props) {
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState<"import" | "check" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [labCode, setLabCode] = useState(readLabCode);
  const [labSaved, setLabSaved] = useState(() => readLabCode() !== "");

  async function importNotion() {
    setBusy("import");
    setError(null);
    try {
      const page = await api.notionProtocol(link);
      setTitle(page.title);
      setText(page.text);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function check() {
    setBusy("check");
    setError(null);
    try {
      onParsed(title.trim() || "Protocol", text, await api.parse(text));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="space-y-6">
      <header>
        <Pill>Step 1 of 3 · at the desk</Pill>
        <h1 className="mt-3 text-site-h4 font-medium">New run</h1>
        <p className="mt-1 text-app-body text-ink-2">
          Bring in the protocol before you glove up. Every number on the lens will be checked against it.
        </p>
      </header>

      <div className="space-y-2">
        <div className="flex items-baseline justify-between">
          <label htmlFor="lab-code" className="font-mono text-site-tag uppercase text-ink-3">
            Lab Code
          </label>
          <span className="text-app-label text-ink-3">
            {labSaved ? "Saved on this phone" : "Needed for Notion and Telegram"}
          </span>
        </div>
        <div className="flex gap-2">
          <input
            id="lab-code"
            type="password"
            autoComplete="off"
            value={labCode}
            onChange={(e) => {
              setLabCode(e.target.value);
              setLabSaved(false);
            }}
            placeholder="From whoever set up the lab"
            className="h-11 min-w-0 flex-1 rounded-control border border-line bg-surface px-3 text-app-body"
          />
          <Button
            variant="quiet"
            onClick={() => {
              saveLabCode(labCode);
              setLabSaved(labCode.trim() !== "");
            }}
            disabled={labSaved}
          >
            Save
          </Button>
        </div>
      </div>

      <div className="space-y-2">
        <label htmlFor="notion" className="font-mono text-site-tag uppercase text-ink-3">
          Notion Page
        </label>
        <div className="flex gap-2">
          <input
            id="notion"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://www.notion.so/…"
            className="h-11 min-w-0 flex-1 rounded-control border border-line bg-surface px-3 text-app-body"
          />
          <Button variant="quiet" onClick={importNotion} disabled={link.trim() === "" || busy !== null}>
            {busy === "import" ? "Importing…" : "Import"}
          </Button>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-baseline justify-between">
          <label htmlFor="title" className="font-mono text-site-tag uppercase text-ink-3">
            Title
          </label>
          <button
            type="button"
            onClick={() => {
              setTitle(SAMPLE_PROTOCOL.title);
              setText(SAMPLE_PROTOCOL.text);
              setError(null);
            }}
            className="text-app-label font-medium text-accent hover:underline"
          >
            Load Sample Protocol
          </button>
        </div>
        <input
          id="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Plasmid miniprep"
          className="h-11 w-full rounded-control border border-line bg-surface px-3 text-app-body"
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="protocol" className="font-mono text-site-tag uppercase text-ink-3">
          Protocol Text
        </label>
        <textarea
          id="protocol"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={12}
          placeholder={
            "1. Add 250 µL Buffer P1 and resuspend the pellet.\n2. Add 250 µL Buffer P2 and invert 4–6 times."
          }
          className="w-full rounded-control border border-line bg-surface p-3 font-mono text-app-body"
        />
      </div>

      {error && (
        <p role="alert" className="rounded-control bg-sunken p-3 text-app-body text-danger">
          {error}
        </p>
      )}

      <Button className="w-full" onClick={check} disabled={text.trim() === "" || busy !== null}>
        {busy === "check" ? "Splitting and checking…" : "Check Steps"}
      </Button>
    </section>
  );
}
