// The lab's join code, entered once on this phone. Sent with every call that reaches the lab's
// Notion or the voice and photo models; the server refuses those calls without it.

const KEY = "glovology.lab-code.v1";

export function readLabCode(): string {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveLabCode(code: string): void {
  try {
    if (code.trim() === "") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, code.trim());
  } catch {
    // Blocked storage: the code lasts until the page closes.
  }
}
