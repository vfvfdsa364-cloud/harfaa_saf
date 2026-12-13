import { defaultRadioDesk, readRadioDesk, type RadioDeskPolicy } from "@/lib/radio-desk";

let snap: RadioDeskPolicy = defaultRadioDesk();
let started = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function getRadioPolicy(): RadioDeskPolicy {
  return snap;
}

export function subscribeRadioPolicy(listener: () => void) {
  listeners.add(listener);
  if (!started && typeof window !== "undefined") {
    started = true;
    void refreshRadioPolicy();
    window.setInterval(() => void refreshRadioPolicy(), 20000);
  }
  return () => listeners.delete(listener);
}

export async function refreshRadioPolicy() {
  try {
    snap = await readRadioDesk();
  } catch {
    snap = defaultRadioDesk();
  }
  emit();
  return snap;
}

export function applyRadioPolicy(next: RadioDeskPolicy) {
  snap = next;
  emit();
}
