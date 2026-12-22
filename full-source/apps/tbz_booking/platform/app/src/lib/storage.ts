// Small key-value storage for data kept on the device (native: AsyncStorage). The web version is storage.web.ts.
// Every call resolves; a storage failure reads as "nothing saved" and never breaks a screen.
import AsyncStorage from '@react-native-async-storage/async-storage';

export async function getItem(key: string): Promise<string | null> {
  try { return await AsyncStorage.getItem(key); } catch { return null; }
}

export async function setItem(key: string, value: string): Promise<boolean> {
  try { await AsyncStorage.setItem(key, value); return true; } catch { return false; }
}
