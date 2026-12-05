import { sourceLabel } from "../src/types";
import React from "react";
import { Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useData, useTheme } from "../src/contexts";
import {
  Screen,
  Card,
  Label,
  Button,
  StatCard,
  EmptyState,
  LoadingState,
  row,
  age,
} from "../src/components";
export default function Home() {
  const d = useData(),
    t = useTheme();
  return (
    <Screen
      title="ViralIQ"
      subtitle="Live research on Bluesky"
      headerAction={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            t.isDark ? "Switch to light mode" : "Switch to dark mode"
          }
          onPress={t.toggle}
          style={({ pressed }) => ({
            width: 44,
            height: 44,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: t.colors.line,
            backgroundColor: t.colors.input,
            opacity: pressed ? 0.7 : 1,
            alignItems: "center",
            justifyContent: "center",
          })}
        >
          <Ionicons
            name={t.isDark ? "sunny-outline" : "moon-outline"}
            size={20}
            color={t.colors.text}
          />
        </Pressable>
      }
    >
      <Button
        large
        title="Analyze a topic →"
        onPress={() => router.push("/analyze")}
      />
      <Button
        large
        secondary
        title="Generate original posts ✦"
        onPress={() =>
          router.push({ pathname: "/generate", params: { datasetId: "" } })
        }
      />
      {d.error ? (
        <Card>
          <Label>{d.error}</Label>
          <Button title="Retry storage" onPress={() => void d.refresh()} />
        </Card>
      ) : null}
      {d.loading ? (
        <LoadingState />
      ) : d.active ? (
        <Card>
          <Label muted size={11}>
            ACTIVE RESEARCH · {sourceLabel(d.active.source).toUpperCase()}
          </Label>
          <Label size={26}>
            {d.active.topic}
            {d.active.query ? ` / ${d.active.query}` : ""}
          </Label>
          <Label>{d.active.analytics.count} posts analyzed</Label>
          <Label muted>
            {new Date(d.active.capturedAt).toLocaleString()} ·{" "}
            {age(d.active.capturedAt)}
          </Label>
          <Button
            title="View latest results →"
            secondary
            onPress={() => router.push("/results")}
          />
        </Card>
      ) : (
        <EmptyState text="Analyze a topic on Bluesky to collect your first dataset." />
      )}
      <View style={row}>
        <StatCard label="Saved datasets" value={d.datasets.length} />
        <StatCard label="Saved drafts" value={d.drafts.length} />
      </View>
    </Screen>
  );
}
