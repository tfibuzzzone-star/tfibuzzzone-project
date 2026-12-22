// Web storage for data kept on the device: localStorage, wrapped because it can be missing or throw
// (private windows, blocked site data, full quota). Every call resolves; failure reads as "nothing saved".
function local(): Storage | null {
  try { return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null; } catch { return null; }
}

export async function getItem(key: string): Promise<string | null> {
  try { return local()?.getItem(key) ?? null; } catch { return null; }
}

export async function setItem(key: string, value: string): Promise<boolean> {
  try { const s = local(); if (!s) return false; s.setItem(key, value); return true; } catch { return false; }
}
