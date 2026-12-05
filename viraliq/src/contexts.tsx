import React, { createContext, useContext, useEffect, useState } from "react";
import { Dataset, Draft } from "./types";
import * as store from "./database";
const dark = {
  bg: "#090f1d",
  card: "#141e30",
  text: "#f4f7ff",
  muted: "#96a6c1",
  line: "#283650",
  blue: "#438bff",
  input: "#0e1728",
};
const light = {
  bg: "#eef3fa",
  card: "#ffffff",
  text: "#14213b",
  muted: "#53657f",
  line: "#ced9e8",
  blue: "#2166d6",
  input: "#f3f6fb",
};
const ThemeContext = createContext({
  colors: dark,
  isDark: true,
  toggle: () => {},
});
export const useTheme = () => useContext(ThemeContext);
type State = {
  datasets: Dataset[];
  drafts: Draft[];
  active?: Dataset;
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
  select: (id: string) => Promise<void>;
};
const DatasetContext = createContext<State>(null!);
export const useData = () => useContext(DatasetContext);
export function Providers({ children }: { children: React.ReactNode }) {
  const [isDark, setDark] = useState(true),
    [datasets, setDatasets] = useState<Dataset[]>([]),
    [drafts, setDrafts] = useState<Draft[]>([]),
    [active, setActive] = useState<Dataset>(),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  async function refresh() {
    try {
      const ds = await store.listDatasets(),
        dr = await store.listDrafts(),
        selected = await store.setting("active");
      setDatasets(ds);
      setDrafts(dr);
      const id = ds.find((d) => d.id === selected)?.id ?? ds[0]?.id;
      setActive(id ? await store.getDataset(id) : undefined);
      await store.setting("active", id ?? "");
      setError("");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not read local storage.",
      );
    } finally {
      setLoading(false);
    }
  }
  async function select(id: string) {
    const d = await store.getDataset(id);
    if (!d) throw Error("Dataset no longer exists.");
    await store.setting("active", id);
    setActive(d);
  }
  useEffect(() => {
    void (async () => {
      try {
        setDark((await store.setting("theme")) !== "light");
        await refresh();
      } catch (e) {
        setError(String(e));
        setLoading(false);
      }
    })();
    return store.observeExpiry(() => {
      void refresh();
    });
  }, []);
  function toggle() {
    const next = !isDark;
    void store
      .setting("theme", next ? "dark" : "light")
      .then(() => setDark(next))
      .catch((e) => setError(String(e)));
  }
  return (
    <ThemeContext.Provider
      value={{ colors: isDark ? dark : light, isDark, toggle }}
    >
      <DatasetContext.Provider
        value={{
          datasets,
          drafts,
          active,
          loading,
          error,
          refresh,
          select,
        }}
      >
        {children}
      </DatasetContext.Provider>
    </ThemeContext.Provider>
  );
}
