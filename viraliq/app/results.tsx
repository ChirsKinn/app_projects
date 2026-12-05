import { sourceLabel } from "../src/types";
import React from "react";
import { Linking, View } from "react-native";
import { router } from "expo-router";
import { useData } from "../src/contexts";
import { engagement, samplingMethod } from "../src/analytics";
import {
  Screen,
  Card,
  Label,
  Button,
  EmptyState,
  StatCard,
  Bars,
  row,
  number,
} from "../src/components";
export default function Results() {
  const { active: d } = useData();
  if (!d)
    return (
      <Screen title="Results" subtitle="Your research, explained">
        <EmptyState text="Analyze a topic or select a saved dataset from History." />
      </Screen>
    );
  const a = d.analytics;
  return (
    <Screen
      title={d.topic}
      subtitle={`${sourceLabel(d.source)} · ${new Date(d.capturedAt).toLocaleString()}`}
    >
      <Button
        title="Generate from This Dataset"
        onPress={() =>
          router.push({ pathname: "/generate", params: { datasetId: d.id } })
        }
      />
      <Button
        secondary
        title="Compare Datasets"
        onPress={() => router.push("/compare")}
      />
      <Card>
        <Label>
          {a.count} collected / {d.count} requested · Last {d.hours} hours
        </Label>
        <Label muted>
          {d.query || d.topic} · {d.media} · {samplingMethod(d)} ·{" "}
          {d.engagement}
          {d.candidateCount === undefined
            ? ""
            : " · " + d.candidateCount + " candidates"}
        </Label>
        {d.collectionWarnings?.map((warning, i) => (
          <Label muted key={i}>
            {warning}
          </Label>
        ))}
        {a.count < d.count ? (
          <Label muted>
            Fewer matches than requested. These results describe the collected
            sample only.
          </Label>
        ) : null}
      </Card>
      <View style={row}>
        {(["likes", "reposts", "replies", "quotes"] as const).map((k) => (
          <StatCard
            key={k}
            label={"Avg / median " + k}
            value={number(a.averages[k]) + " / " + number(a.medians?.[k])}
          />
        ))}
        {a.averageWords !== undefined ? (
          <StatCard label="Average words" value={number(a.averageWords)} />
        ) : null}
        <StatCard label="Average characters" value={number(a.averageLength)} />
        <StatCard
          label="Total engagement"
          value={number(a.measuredCount === 0 ? undefined : a.total)}
        />
        <StatCard
          label="Average engagement"
          value={number(
            a.measuredCount === 0
              ? undefined
              : a.total / (a.measuredCount ?? a.count),
          )}
        />
        <StatCard
          label="Median engagement"
          value={number(a.measuredCount === 0 ? undefined : a.medianEngagement)}
        />
        <StatCard label="Median characters" value={number(a.medianLength)} />
      </View>
      <Card>
        <Label size={20}>Statistics-based insights</Label>
        <Label muted>
          {a.questions} questions · {a.count - a.questions} statements
        </Label>
        {a.followerEngagement ? (
          <Label muted>
            Average engagements per follower{" "}
            {a.followerEngagement.average.toLocaleString(undefined, {
              maximumSignificantDigits: 3,
            })}{" "}
            · {a.followerEngagement.count} posts with usable follower counts
          </Label>
        ) : null}
        {a.patterns.map((p) => (
          <Label key={p}>{p}</Label>
        ))}
        <Label muted size={12}>
          Engagement sums available likes, reposts, replies and quotes. Missing
          counts are excluded from their respective averages. These sample
          patterns cannot establish causation.
          {d.source === "Bluesky"
            ? " Bluesky impressions and views are unavailable."
            : ""}
        </Label>
      </Card>
      {d.summary ? (
        <Card>
          <Label size={20}>AI-generated summary</Label>
          <Label>{d.summary}</Label>
        </Card>
      ) : null}
      <Card>
        <Label size={20}>Conversation keywords</Label>
        <Bars items={a.keywords} />
      </Card>
      <Card>
        <Label size={20}>Post length distribution</Label>
        <Bars
          items={[
            ["Under 80", a.lengths[0]],
            ["80–159", a.lengths[1]],
            ["160+", a.lengths[2]],
          ]}
        />
      </Card>
      <Card>
        <Label size={20}>Hashtags & opening phrases</Label>
        <Label>
          {a.hashtags.map(([s, n]) => `${s} (${n})`).join(" · ") ||
            "No hashtags"}
        </Label>
        {a.hooks.map(([s, n]) => (
          <Label muted key={s}>
            “{s}” · {n}
          </Label>
        ))}
      </Card>
      {(
        [
          ["Common phrases", a.phrases],
          ["Emojis", a.emojis],
          [
            "Posting hours (UTC)",
            a.postingHours?.filter(([, count]) => count > 0),
          ],
          ["Engagement distribution", a.engagementBands],
        ] as const
      ).map(
        ([label, data]) =>
          data && (
            <Card key={label}>
              <Label size={20}>{label}</Label>
              {data.length ? (
                <Bars items={data} />
              ) : (
                <Label muted>No recurring observations</Label>
              )}
            </Card>
          ),
      )}
      {a.comparisons ? (
        <Card>
          <Label size={20}>Engagement by post characteristics</Label>
          <Label muted>
            Per-hour averages divide each observed total by post age, with a
            one-hour minimum.
          </Label>
          {a.comparisons.map((group) => (
            <View key={group.label}>
              <Label>
                {group.label} · {group.count} posts · {group.measured} with
                engagement data
              </Label>
              <Label muted>
                Avg engagement{" "}
                {number(group.measured ? group.average : undefined)} · Avg per
                hour {number(group.perHour ?? undefined)} · Avg length{" "}
                {number(group.count ? group.averageLength : undefined)} ·{" "}
                {group.images} with images
                {group.measured < 5
                  ? " · Too few observations for a reliable comparison"
                  : ""}
              </Label>
            </View>
          ))}
        </Card>
      ) : null}
      {d.references?.length ? (
        <Card>
          <Label size={20}>Top Bluesky source references</Label>
          {d.references.map((ref) =>
            /^https:\/\/bsky\.app\/profile\/did:[a-z0-9]+:[a-zA-Z0-9._:%-]+\/post\/[a-zA-Z0-9._~%:-]+$/.test(
              ref.url,
            ) ? (
              <Button
                key={ref.id}
                secondary
                title={
                  "Open Bluesky post ↗ · " + ref.engagement + " engagements"
                }
                onPress={() => void Linking.openURL(ref.url).catch(() => {})}
              />
            ) : null,
          )}
        </Card>
      ) : null}
      {d.source !== "Bluesky" ? (
        <>
          <Label size={21}>
            {d.source === "Live"
              ? "Source references"
              : "Top synthetic examples"}
          </Label>
          {d.posts.length === 0 ? (
            <Card>
              <Label muted>
                Third-party content is not retained by default, or has expired.
                Aggregate analytics remain available.
              </Label>
            </Card>
          ) : (
            [...d.posts]
              .sort((a, b) => engagement(b) - engagement(a))
              .slice(0, 5)
              .map((p) => (
                <Card key={p.id}>
                  <Label>
                    {p.author}
                    {p.username ? ` · @${p.username}` : ""}
                  </Label>
                  <Label muted>
                    {new Date(p.createdAt).toLocaleString()} ·{" "}
                    {p.hasImage ? "Image" : "Text"}
                  </Label>
                  {d.source === "Demo" ? (
                    <Label>{p.text}</Label>
                  ) : (
                    <Label muted>
                      Open the original on X for the current post and author
                      context.
                    </Label>
                  )}
                  <Label muted>
                    ♥ {number(p.metrics.likes)} · Reposts{" "}
                    {number(p.metrics.reposts)} · Replies{" "}
                    {number(p.metrics.replies)}
                  </Label>
                  {d.source === "Live" && /^\d+$/.test(p.id) ? (
                    <Button
                      secondary
                      title="View original post on X ↗"
                      onPress={() =>
                        void Linking.openURL(`https://x.com/i/status/${p.id}`)
                      }
                    />
                  ) : null}
                </Card>
              ))
          )}
        </>
      ) : null}
      <Button secondary title="Back to Home" onPress={() => router.push("/")} />
    </Screen>
  );
}
