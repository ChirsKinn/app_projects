import React, { useEffect, useRef, useState } from "react";
import { router } from "expo-router";
import { useData } from "../src/contexts";
import { ResearchConfig, topics } from "../src/types";
import { CollectionProgress } from "../src/bluesky";
import { research } from "../src/services";
import { saveDataset } from "../src/database";
import {
  Screen,
  Card,
  Label,
  Selector,
  Input,
  Button,
  LoadingState,
} from "../src/components";
const timeframes = [
  "Last hour",
  "Last 6 hours",
  "Last 24 hours",
  "Last 3 days",
  "Last 7 days",
  "Last 30 days",
];
const durations = [1, 6, 24, 72, 168, 720];
export default function Analyze() {
  const d = useData();
  const [c, set] = useState<ResearchConfig>({
      topic: "Technology",
      query: "",
      hours: 24,
      count: 50,
      engagement: "Highest engagement",
      media: "Any media",
      sampling: "Top-performing",
    }),
    [busy, loading] = useState(false),
    [error, setError] = useState(""),
    [progress, setProgress] = useState<CollectionProgress>(),
    [phase, setPhase] = useState(""),
    active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  async function start() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setProgress(undefined);
    setPhase("Collecting Posts");
    loading(true);
    setError("");
    try {
      const result = await research(c, "Live", {
        signal: controller.signal,
        progress: setProgress,
        enriching: () => setPhase("Checking Author Profiles"),
        analyzing: () => setPhase("Analyzing Engagement"),
      });
      if (controller.signal.aborted) throw Error("Research cancelled.");
      setPhase("Saving Research");
      await saveDataset(result);
      await d.refresh();
      await d.select(result.id);
      router.push("/results");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      active.current = null;
      loading(false);
    }
  }
  return (
    <Screen title="Discover the signal" subtitle="Live Research · Bluesky">
      <Card>
        <Selector
          label="Topic"
          values={topics}
          value={c.topic}
          onChange={(topic) => set({ ...c, topic })}
        />
        <Input
          label="Keyword (optional except for Custom keyword)"
          placeholder="e.g. AI tools"
          value={c.query}
          onChangeText={(query) => set({ ...c, query })}
        />
        <Selector
          label="Timeframe"
          values={timeframes}
          value={timeframes[durations.indexOf(c.hours)]}
          onChange={(v) =>
            set({ ...c, hours: durations[timeframes.indexOf(v)] })
          }
        />
        <Selector
          label="Requested posts"
          values={[25, 50, 100, 250, 500, 1000]}
          value={c.count}
          onChange={(count) => set({ ...c, count })}
        />
        <Label muted size={12}>
          Sample size is a target. Filters and access can reduce the number
          collected.
        </Label>
        <Selector
          label="Sampling method"
          values={["Top-performing", "Recent", "Mixed engagement"] as const}
          value={c.sampling ?? "Top-performing"}
          onChange={(sampling) =>
            set({
              ...c,
              sampling,
              engagement:
                sampling === "Recent"
                  ? "Most recent"
                  : sampling === "Mixed engagement"
                    ? "Mixed engagement sample"
                    : "Highest engagement",
            })
          }
        />
        <Selector
          label="Sort"
          values={
            [
              "Highest engagement",
              "Most recent",
              "Most liked",
              "Most reposted",
              "Most replies",
              "Most quotes",
              "Lowest engagement",
              "Mixed engagement sample",
            ] as const
          }
          value={c.engagement}
          onChange={(engagement) =>
            set({
              ...c,
              engagement,
              sampling:
                engagement === "Mixed engagement sample"
                  ? "Mixed engagement"
                  : c.sampling,
            })
          }
        />
        <Selector
          label="Follower counts"
          values={["Skip profiles", "Look up profiles"] as const}
          value={c.includeFollowers ? "Look up profiles" : "Skip profiles"}
          onChange={(v) =>
            set({ ...c, includeFollowers: v === "Look up profiles" })
          }
        />
        <Selector
          label="Media"
          values={
            [
              "Any media",
              "Text-only",
              "Images only",
              "Videos",
              "External links",
            ] as const
          }
          value={c.media}
          onChange={(media) => set({ ...c, media })}
        />
      </Card>
      {error ? (
        <Card>
          <Label>{error}</Label>
        </Card>
      ) : null}
      {busy ? (
        <Card>
          <LoadingState text={phase} />
          {progress ? (
            <Label accessibilityLiveRegion="polite">
              {progress.pages} pages · {progress.candidates} candidates ·{" "}
              {progress.duplicates} duplicates removed · {progress.matches}{" "}
              matches / {progress.requested} requested
            </Label>
          ) : null}
          {["Collecting Posts", "Checking Author Profiles"].includes(phase) ? (
            <Button
              secondary
              title="Cancel collection"
              onPress={() => active.current?.abort()}
            />
          ) : null}
        </Card>
      ) : (
        <Button title="Start Analysis →" onPress={() => void start()} />
      )}
      <Label muted size={12}>
        Bluesky search coverage varies by query, date and available pages.
        Results describe a bounded search-derived sample.
      </Label>
    </Screen>
  );
}
