import { useRef, useState } from "react";
import { Pill } from "../../components/Pill";
import { Button } from "../../components/ui/Button";
import { api, type ParseResult } from "../../lib/api";
import { readLabCode, saveLabCode } from "../../lib/lab-code";
import { notionConnection } from "../../lib/notion-connection";
import { photoFromEvenApp, shrinkFile } from "../../lib/photo";
import { NotionConnect } from "./NotionConnect";
import { SAMPLE_PROTOCOL } from "./sample";

type Props = {
  onParsed: (title: string, protocol: string, result: ParseResult) => void;
};

// At the desk, before gloves: bring the protocol in and let Glovology split and check it.
export function SetupPage({ onParsed }: Props) {
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState<"import" | "photo" | "check" | null>(null);
  /** The photo the text was read from; until the scientist confirms it, Check Steps waits. */
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoChecked, setPhotoChecked] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [labCode, setLabCode] = useState(readLabCode);
  /** The page import needs a Notion to read from: the user's own, or the lab's behind its code. */
  const [ownNotion, setOwnNotion] = useState(() => notionConnection.read() !== null);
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

  async function readPhoto(image: string | null) {
    if (!image) return;
    setBusy("photo");
    setError(null);
    try {
      const read = await api.photo(image);
      setPhoto(image);
      setPhotoChecked(false);
      setText(read);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function takePhoto() {
    // In the Even app the camera opens there; in a browser the file picker offers the camera.
    const fromApp = await photoFromEvenApp().catch(() => null);
    if (fromApp) return readPhoto(fromApp);
    fileRef.current?.click();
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

      <NotionConnect onChange={setOwnNotion} />

      {(ownNotion || labSaved) && (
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
      )}

      <div className="space-y-2">
        <div className="flex items-baseline justify-between">
          <span className="font-mono text-site-tag uppercase text-ink-3">Printed Page</span>
          <span className="text-app-label text-ink-3">Read by a model, checked by you</span>
        </div>
        <div className="flex gap-2">
          <Button variant="quiet" className="flex-1" onClick={takePhoto} disabled={busy !== null}>
            {busy === "photo" ? "Reading the page…" : "Take Photo"}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) shrinkFile(file).then(readPhoto, (err: Error) => setError(err.message));
            }}
          />
        </div>
        {photo && (
          <div className="flex gap-3 rounded-control bg-sunken p-3">
            <img src={photo} alt="The printed page" className="h-28 w-20 shrink-0 object-cover" />
            <label className="flex items-start gap-2 text-app-body text-ink-2">
              <input
                type="checkbox"
                checked={photoChecked}
                onChange={(e) => setPhotoChecked(e.target.checked)}
                className="mt-1"
              />
              <span>
                The text below was read from this photo. I checked every number against the paper. Lines
                marked [unclear] need fixing first.
              </span>
            </label>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <label htmlFor="title" className="font-mono text-site-tag uppercase text-ink-3">
          Title
        </label>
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

      <Button
        className="w-full"
        onClick={check}
        disabled={
          text.trim() === "" ||
          busy !== null ||
          (photo !== null && (!photoChecked || text.includes("[unclear]")))
        }
      >
        {busy === "check" ? "Splitting and checking…" : "Check Steps"}
      </Button>

      <div className="space-y-3 border-t border-line pt-6">
        <p className="text-app-body text-ink-2">
          No protocol at hand? Load the sample, a plasmid miniprep, and walk it through.
        </p>
        <Button
          variant="quiet"
          className="w-full"
          onClick={() => {
            setTitle(SAMPLE_PROTOCOL.title);
            setText(SAMPLE_PROTOCOL.text);
            setPhoto(null);
            setError(null);
          }}
        >
          Load Sample Protocol
        </Button>
      </div>

      <details className="border-t border-line pt-6">
        <summary className="cursor-pointer font-mono text-site-tag uppercase text-ink-3">Lab Server</summary>
        <p className="mt-2 text-app-label text-ink-3">
          Only for labs that run Glovology on their own Notion token. Your own Notion needs no code.
        </p>
        <div className="space-y-2 pt-3">
          <div className="flex items-baseline justify-between">
            <label htmlFor="lab-code" className="font-mono text-site-tag uppercase text-ink-3">
              Lab Code
            </label>
            <span className="text-app-label text-ink-3">
              {labSaved ? "Saved on this phone" : "For the lab's Notion, voice and photos"}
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
      </details>
    </section>
  );
}
