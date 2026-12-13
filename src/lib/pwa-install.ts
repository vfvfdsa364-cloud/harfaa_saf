import { useApp } from "@/lib/store";

export type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type Host = Window & { __harfaInstall?: InstallPrompt };

export function keepInstallPrompt(event: Event) {
  event.preventDefault();
  (window as Host).__harfaInstall = event as InstallPrompt;
}

function takeInstallPrompt() {
  const host = window as Host;
  const event = host.__harfaInstall ?? null;
  host.__harfaInstall = undefined;
  return event;
}

function remember(kind: "customer" | "captain") {
  try {
    localStorage.setItem("harfaa-edition", kind);
  } catch {
    /* التثبيت يبقى حتى لو امتنعت الذاكرة */
  }
  useApp.getState().setRole(kind);
}

function inAppShell() {
  const android = /Android/i.test(navigator.userAgent);
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const webview = android && /; wv\)|WebView/i.test(navigator.userAgent);
  return android && (standalone || webview);
}

export function openInPhoneBrowser(url: string) {
  if (inAppShell()) {
    const bare = url.replace(/^https?:\/\//, "");
    window.location.href = `intent://${bare}#Intent;scheme=https;action=android.intent.action.VIEW;S.browser_fallback_url=${encodeURIComponent(url)};end`;
    return;
  }
  window.location.assign(url);
}

export async function installCustomer() {
  remember("customer");
  const event = takeInstallPrompt();
  if (!event) return "manual" as const;
  await event.prompt();
  const choice = await event.userChoice;
  return choice.outcome === "accepted" ? ("installed" as const) : ("dismissed" as const);
}

export function installCaptain() {
  remember("captain");
  openInPhoneBrowser("https://www.harfaa.com/captain?edition=captain&install=1");
}
