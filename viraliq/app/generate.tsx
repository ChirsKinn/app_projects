import React, { useState } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useData, useTheme } from "../src/contexts";
import { Draft, GenerateOptions, sourceLabel } from "../src/types";
import { getDataset, uid } from "../src/database";
import { generate } from "../src/services";
import { DraftEditor } from "../src/DraftEditor";
import {
  Screen,
  Card,
  Label,
  Button,
  Selector,
  Input,
  EmptyState,
  LoadingState,
  age,
} from "../src/components";
export default function Generate() {
  const { datasets, loading } = useData(),
    { colors } = useTheme(),
    { datasetId } = useLocalSearchParams<{ datasetId?: string }>(),
    [expanded, setExpanded] = useState(false),
    [o, set] = useState<GenerateOptions>({
      instructions: "",
      tone: "Casual",
      length: "Medium",
      count: 3,
      platform: "Bluesky",
    }),
    [method, setMethod] = useState<"Local templates" | "Hosted AI">(
      "Local templates",
    ),
    [items, setItems] = useState<Draft[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const selected =
    datasets.find((dataset) => dataset.id === datasetId) ?? datasets[0];
  async function run() {
    if (!selected || busy) return;
    setBusy(true);
    setError("");
    try {
      const dataset = await getDataset(selected.id);
      if (!dataset)
        throw Error(
          "This dataset is no longer available. Choose another topic.",
        );
      const result = await generate(dataset, o, method);
      setItems(
        result.posts.map((content) => ({
          id: uid(),
          datasetId: dataset.id,
          datasetTopic: dataset.topic,
          content,
          instructions: o.instructions,
          tone: o.tone,
          origin: result.origin,
          platform: o.platform,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        })),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  if (!selected)
    return (
      <Screen
        title="Create something original"
        subtitle="Research-informed writing"
      >
        {loading ? (
          <LoadingState />
        ) : (
          <EmptyState text="Research required: analyze a topic first, then generate from its insights." />
        )}
        <Button
          title="Analyze a topic"
          onPress={() => router.push("/analyze")}
        />
      </Screen>
    );
  return (
    <Screen
      title="Create something original"
      subtitle={
        method === "Local templates"
          ? "Local Template Generation"
          : "Optional AI Generation"
      }
    >
      <Card>
        <Label muted size={12}>
          Research topic
        </Label>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            "Research topic, " +
            selected.topic +
            (selected.query ? ": " + selected.query : "")
          }
          accessibilityState={{ expanded, disabled: busy }}
          disabled={busy}
          onPress={() => setExpanded(!expanded)}
          style={{
            minHeight: 48,
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: colors.line,
            backgroundColor: colors.input,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <View style={{ flex: 1 }}>
            <Label size={18}>
              {selected.topic}
              {selected.query ? " · " + selected.query : ""}
            </Label>
          </View>
          <Label muted>{expanded ? "▴" : "▾"}</Label>
        </Pressable>
        {expanded
          ? datasets.map((dataset) => (
              <Pressable
                key={dataset.id}
                accessibilityRole="radio"
                accessibilityState={{
                  checked: dataset.id === selected.id,
                  disabled: busy,
                }}
                disabled={busy}
                onPress={() => {
                  router.setParams({ datasetId: dataset.id });
                  setExpanded(false);
                  setError("");
                }}
                style={{
                  minHeight: 48,
                  padding: 10,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor:
                    dataset.id === selected.id ? colors.blue : colors.line,
                }}
              >
                <Label>
                  {dataset.topic}
                  {dataset.query ? " · " + dataset.query : ""}
                </Label>
                <Label muted size={12}>
                  {new Date(dataset.capturedAt).toLocaleString()} ·{" "}
                  {sourceLabel(dataset.source)} · {dataset.analytics.count}{" "}
                  posts
                </Label>
              </Pressable>
            ))
          : null}
        <Label muted>
          {selected.analytics.count} posts · {sourceLabel(selected.source)}{" "}
          dataset
        </Label>
        <Label muted>
          {new Date(selected.capturedAt).toLocaleString()} ·{" "}
          {age(selected.capturedAt)}
        </Label>
      </Card>
      <Card>
        <Selector
          label="Generation method"
          values={["Local templates", "Hosted AI"] as const}
          value={method}
          onChange={setMethod}
        />
        <Selector
          label="Target platform"
          values={["Bluesky", "X/Twitter"] as const}
          value={o.platform ?? "Bluesky"}
          onChange={(platform) => set({ ...o, platform })}
        />
        <Input
          label="Your direction (optional)"
          placeholder="Write a funny post about AI replacing office jobs…"
          multiline
          value={o.instructions}
          onChangeText={(instructions) => set({ ...o, instructions })}
        />
        <Label muted size={12}>
          Use your keyboard’s microphone for voice dictation.
        </Label>
        <Selector
          label="Tone"
          values={[
            "Professional",
            "Casual",
            "Humorous",
            "Provocative",
            "Informative",
          ]}
          value={o.tone}
          onChange={(tone) => set({ ...o, tone })}
        />
        <Selector
          label="Length"
          values={["Short", "Medium", "Long"]}
          value={o.length}
          onChange={(length) => set({ ...o, length })}
        />
        <Selector
          label="Variations"
          values={[1, 3, 5]}
          value={o.count}
          onChange={(count) => set({ ...o, count })}
        />
      </Card>
      {error ? (
        <Card>
          <Label>{error}</Label>
        </Card>
      ) : null}
      {busy ? (
        <LoadingState text="Creating original variations from your saved research…" />
      ) : (
        <Button
          title={
            method === "Local templates"
              ? "Generate local templates ✦"
              : "Generate with AI ✦"
          }
          onPress={() => void run()}
        />
      )}
      <Label muted size={12}>
        {method === "Local templates"
          ? "Local templates use your direction, tone, length and research keywords."
          : "Only the selected dataset’s topic, aggregate insights and your instructions are sent to the backend."}{" "}
        Edit and check every draft before sharing.
      </Label>
      {items.map((item) => (
        <DraftEditor
          key={item.id}
          draft={item}
          onRegenerate={() => void run()}
        />
      ))}
    </Screen>
  );
}
