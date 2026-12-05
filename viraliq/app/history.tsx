import { sourceLabel } from "../src/types";
import React, { useState } from "react";
import { Alert } from "react-native";
import { router } from "expo-router";
import { useData } from "../src/contexts";
import {
  deleteDataset,
  deleteDraft,
  clearLiveContent,
  deleteExternal,
} from "../src/database";
import { DraftEditor } from "../src/DraftEditor";
import {
  Screen,
  Card,
  Label,
  Button,
  Selector,
  Input,
  EmptyState,
} from "../src/components";
export default function History() {
  const d = useData(),
    [tab, setTab] = useState("Datasets"),
    [external, setExternal] = useState("");
  const perform = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      await d.refresh();
    } catch (e) {
      Alert.alert("Storage error", String(e));
    }
  };
  const confirm = (title: string, fn: () => Promise<unknown>) =>
    Alert.alert(
      title,
      "This deletes local data permanently. Drafts remain editable when their research is deleted.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => void perform(fn),
        },
      ],
    );
  return (
    <Screen
      title="Your research library"
      subtitle="Saved on this device. Ready when you are."
    >
      <Selector
        label="View"
        values={["Datasets", "Saved Drafts"]}
        value={tab}
        onChange={setTab}
      />
      {tab === "Datasets" ? (
        <>
          <Button
            secondary
            title="Compare saved datasets"
            onPress={() => router.push("/compare")}
          />
          {!d.datasets.length ? (
            <EmptyState text="Your completed research will appear here." />
          ) : (
            d.datasets.map((ds) => (
              <Card key={ds.id}>
                <Label size={22}>
                  {ds.topic}
                  {d.active?.id === ds.id ? " · Active" : ""}
                </Label>
                <Label muted>
                  {sourceLabel(ds.source)} · {ds.analytics.count} posts ·{" "}
                  {new Date(ds.capturedAt).toLocaleString()}
                </Label>
                <Label muted>
                  {ds.query || "Topic research"} · Last {ds.hours}h · {ds.media}{" "}
                  · {ds.engagement}
                </Label>
                <Button
                  title="Open results & set active"
                  onPress={() =>
                    void perform(async () => {
                      await d.select(ds.id);
                      router.push("/results");
                    })
                  }
                />
                <Button
                  secondary
                  title="Set as active dataset"
                  onPress={() => void perform(() => d.select(ds.id))}
                />
                <Button
                  secondary
                  title="Delete dataset"
                  onPress={() =>
                    confirm("Delete dataset?", () => deleteDataset(ds.id))
                  }
                />
              </Card>
            ))
          )}
          <Card>
            <Label size={18}>External content controls</Label>
            <Label muted size={12}>
              Remove stored post content while keeping aggregate analytics.
              Content expiry also runs on startup and when returning to the app.
            </Label>
            <Input
              label="Source post ID, AT URI or Bluesky link"
              value={external}
              onChangeText={setExternal}
            />
            <Button
              secondary
              title="Remove this source post locally"
              disabled={!external.trim()}
              onPress={() =>
                confirm("Remove source content?", () =>
                  deleteExternal(external.trim()),
                )
              }
            />
            <Button
              secondary
              title="Clear all retained live content"
              onPress={() => confirm("Clear live content?", clearLiveContent)}
            />
          </Card>
        </>
      ) : d.drafts.length ? (
        d.drafts.map((dr) => (
          <Card key={dr.id}>
            <Label muted>{new Date(dr.createdAt).toLocaleString()}</Label>
            <DraftEditor draft={dr} />
            <Button
              secondary
              title="Delete saved draft"
              onPress={() => confirm("Delete draft?", () => deleteDraft(dr.id))}
            />
          </Card>
        ))
      ) : (
        <EmptyState text="Save generated variations to edit, copy and share them here." />
      )}
    </Screen>
  );
}
