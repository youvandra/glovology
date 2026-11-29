// Privacy policy and terms, written for what the code does today (apps/api, apps/web).

export type LegalDoc = { title: string; updated: string; sections: { heading: string; body: string[] }[] };

const ISSUES = "https://github.com/youvandra/glovology/issues";

export const privacy: LegalDoc = {
  title: "Privacy Policy",
  updated: "29 November 2026",
  sections: [
    {
      heading: "What Glovology Handles",
      body: [
        "Protocol text you paste, import or photograph is sent to the Glovology server to be split into steps. When a model is set on the server, the text is also sent to that model service. The server returns the steps and keeps no copy.",
        "Voice notes held on the glasses and photos of printed protocols go to the server and on to the speech or image model service to become text. The server keeps neither the audio, the image nor the text.",
        "Runs, notes and the lab code stay on your phone, in the Even app's storage and the page's local storage, until you start a new run.",
      ],
    },
    {
      heading: "Notion",
      body: [
        "Connect Notion asks Notion for access to the pages you pick on Notion's own screen, and to those pages only. Glovology reads protocol pages you import and creates a run log page under a page you gave it.",
        "Notion's access token is sealed with a key only the server has and handed to your phone. The phone keeps that sealed copy and sends it with each Notion request; the server keeps no list of tokens. Disconnect Notion in Setup removes it from the phone, and removing Glovology in Notion's settings ends its access.",
      ],
    },
    {
      heading: "What Glovology Does Not Do",
      body: [
        "No accounts, no cookies, no analytics, no advertising, and no sale or sharing of data. The glasses camera is never used, and no video is recorded.",
        "To keep the service up, the server counts requests per network address in memory for one minute and per day in total; these counts are never written to disk.",
      ],
    },
    {
      heading: "Contact",
      body: [`Questions or requests: open an issue at ${ISSUES}.`],
    },
  ],
};

export const terms: LegalDoc = {
  title: "Terms of Use",
  updated: "29 November 2026",
  sections: [
    {
      heading: "The Service",
      body: [
        "Glovology is an open-source research prototype, offered free and as is, with no warranty. The source code is MIT licensed.",
      ],
    },
    {
      heading: "Your Protocol, Your Call",
      body: [
        "Glovology checks that every number on the lens appears in the protocol you gave it. It cannot check that the protocol itself is right, or that a reagent name is right. You remain responsible for your work at the bench, and for following your lab's safety rules.",
        "Use it for research and teaching. Clinical, diagnostic and regulated (GLP or GMP) work needs a validated system.",
      ],
    },
    {
      heading: "Fair Use",
      body: [
        "Daily limits protect the shared model service. Automated or abusive use may be refused.",
        "Use Notion with pages you are allowed to share, under Notion's own terms.",
      ],
    },
    {
      heading: "Changes",
      body: [`These terms may change; the date above shows the latest version. Questions: ${ISSUES}.`],
    },
  ],
};
