import { type LegalDoc, privacy, terms } from "./legal";

function Legal({ doc }: { doc: LegalDoc }) {
  return (
    <div className="site min-h-dvh">
      <main className="mx-auto max-w-site-text px-4 py-16 tab:px-5">
        <a href="#/about" className="text-site-body text-site-ink-2 underline">
          Glovology
        </a>
        <h1 className="mt-6 text-site-h3 font-medium">{doc.title}</h1>
        <p className="mt-2 text-site-body text-site-ink-2">Last updated {doc.updated}</p>
        {doc.sections.map((s) => (
          <section key={s.heading} className="mt-10">
            <h2 className="text-site-h4 font-medium">{s.heading}</h2>
            {s.body.map((p) => (
              <p key={p.slice(0, 40)} className="mt-3 text-site-body text-site-ink-2">
                {p}
              </p>
            ))}
          </section>
        ))}
      </main>
    </div>
  );
}

export const PrivacyPage = () => <Legal doc={privacy} />;
export const TermsPage = () => <Legal doc={terms} />;
