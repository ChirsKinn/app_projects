import React, { useState } from "react";
import { Alert, Linking, Share } from "react-native";
import * as Clipboard from "expo-clipboard";
import { Draft } from "./types";
import { saveDraft } from "./database";
import { useData } from "./contexts";
import { draftCount, draftFits, platformLimit } from "./analytics";
import { Card, Label, Input, Button } from "./components";
export function DraftEditor({
  draft,
  onRegenerate,
}: {
  draft: Draft;
  onRegenerate?: () => void;
}) {
  const [content, setContent] = useState(draft.content),
    [busy, setBusy] = useState(false),
    d = useData();
  const count = draftCount(content, draft.platform);
  const limit = platformLimit(draft.platform);
  const fits = draftFits(content, draft.platform);
  async function action(fn: () => Promise<unknown>) {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      Alert.alert("Draft action failed", String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card>
      <Label muted size={12}>
        {draft.origin} · {draft.datasetTopic}
        {draft.datasetId ? "" : " · Research deleted"}
      </Label>
      <Input
        label="Edit post"
        value={content}
        onChangeText={setContent}
        multiline
      />
      <Label muted>
        {count} / {limit}{" "}
        {draft.platform === "Bluesky"
          ? "Bluesky graphemes"
          : "X weighted characters (approx.)"}
      </Label>
      <Button
        title="Save draft"
        disabled={busy || !content.trim() || !fits}
        onPress={() =>
          void action(async () => {
            await saveDraft({
              ...draft,
              content,
              updatedAt: new Date().toISOString(),
            });
            await d.refresh();
            Alert.alert("Saved", "Your draft is stored on this device.");
          })
        }
      />
      <Button
        secondary
        title="Copy"
        disabled={busy}
        onPress={() => void action(() => Clipboard.setStringAsync(content))}
      />
      <Button
        secondary
        title="Share…"
        disabled={busy || !content.trim() || !fits}
        onPress={() => void action(() => Share.share({ message: content }))}
      />
      <Button
        secondary
        title={
          draft.platform === "Bluesky"
            ? "Open Bluesky compose ↗"
            : "Open X compose ↗"
        }
        disabled={busy || !fits}
        onPress={() =>
          void action(() =>
            Linking.openURL(
              (draft.platform === "Bluesky"
                ? "https://bsky.app/intent/compose?text="
                : "https://twitter.com/intent/tweet?text=") +
                encodeURIComponent(content),
            ),
          )
        }
      />
      {onRegenerate ? (
        <Button
          secondary
          title="Regenerate variations"
          onPress={onRegenerate}
        />
      ) : null}
    </Card>
  );
}
