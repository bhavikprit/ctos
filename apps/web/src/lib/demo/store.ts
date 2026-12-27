import { browserStorage } from "@/lib/browserStorage";
import { createSampleData, type DemoData } from "./sampleData";

const KEY = "ctos_demo_data";

/** Raise this when the sample data changes shape, so copies saved earlier are replaced. */
const VERSION = 1;

/** The sample times count back from "now", so a copy left alone for a day is out of date. */
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

interface Saved {
  version: number;
  savedAt: number;
  data: DemoData;
}

export function loadData(): DemoData {
  try {
    const saved: Saved | null = JSON.parse(browserStorage.get(KEY) ?? "null");
    if (saved?.version === VERSION && Date.now() - saved.savedAt < MAX_AGE_MS) return saved.data;
  } catch {
    // Unreadable, so start again.
  }
  return resetData();
}

export function saveData(data: DemoData) {
  const saved: Saved = { version: VERSION, savedAt: Date.now(), data };
  browserStorage.set(KEY, JSON.stringify(saved));
}

export function resetData(): DemoData {
  const data = createSampleData(new Date());
  saveData(data);
  return data;
}
