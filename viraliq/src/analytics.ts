import {
  Analytics,
  Dataset,
  Frequency,
  Metric,
  Post,
  ResearchConfig,
  Platform,
  GenerateOptions,
} from "./types";
const metrics: Metric[] = ["likes", "reposts", "replies", "quotes"];
export const engagement = (p: Post) =>
  metrics.reduce((s, k) => s + (p.metrics[k] ?? 0), 0);
export const mean = (a: number[]) =>
  a.length ? a.reduce((s, n) => s + n, 0) / a.length : 0;
export const median = (a: number[]) => {
  const b = [...a].sort((x, y) => x - y);
  return b.length
    ? (b[Math.floor(b.length / 2)] + b[Math.ceil(b.length / 2) - 1]) / 2
    : 0;
};
const stop = new Set(
  "the a an and or to of is in on for with this that it you your we our are be at from as by i my about how what".split(
    " ",
  ),
);
const frequency = (a: string[]): Frequency =>
  Object.entries(
    a.reduce<Record<string, number>>((r, w) => {
      r[w] = (r[w] ?? 0) + 1;
      return r;
    }, Object.create(null)),
  )
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8);
const measured = (p: Post) => Object.keys(p.metrics).length > 0;
const textOnly = (p: Post) =>
  !p.hasImage && !p.hasVideo && !p.hasExternal && !p.hasQuote;
const words = (p: Post) => p.text.match(/[\p{L}\p{N}]+/gu) ?? [];
const groups = (posts: Post[]) => {
  const sorted = posts
    .filter(measured)
    .sort((a, b) => engagement(a) - engagement(b));
  return [
    sorted.slice(0, Math.ceil(sorted.length / 3)),
    sorted.slice(
      Math.ceil(sorted.length / 3),
      Math.ceil((sorted.length * 2) / 3),
    ),
    sorted.slice(Math.ceil((sorted.length * 2) / 3)),
  ];
};
export function analyze(
  posts: Post[],
  now = Date.now(),
  aggregateLiveText = false,
): Analytics {
  const lengths = posts.map((p) => Array.from(p.text).length),
    ranked = [...posts].sort((a, b) => engagement(b) - engagement(a));
  const averages: Analytics["averages"] = {};
  const medians: Analytics["averages"] = {};
  for (const k of metrics) {
    const v = posts.flatMap((p) =>
      typeof p.metrics[k] === "number" ? [p.metrics[k]!] : [],
    );
    if (v.length) {
      averages[k] = mean(v);
      medians[k] = median(v);
    }
  }
  const questions = posts.filter((p) => p.text.includes("?")).length;
  const top = ranked
    .filter(measured)
    .slice(0, Math.max(1, Math.ceil(posts.length * 0.2)));
  const [low, middle, high] = groups(posts);
  const observed = posts.filter(measured);
  const normalized = observed.flatMap((p) =>
    p.followers && p.followers > 0 ? [engagement(p) / p.followers] : [],
  );
  const comparison = (label: string, sample: Post[]) => {
    const metrics = sample.filter(measured);
    return {
      label,
      count: sample.length,
      measured: metrics.length,
      average: mean(metrics.map(engagement)),
      perHour: metrics.length
        ? mean(
            metrics.map(
              (p) =>
                engagement(p) /
                Math.max(1, (now - Date.parse(p.createdAt)) / 3600000),
            ),
          )
        : null,
      averageLength: mean(sample.map((p) => Array.from(p.text).length)),
      images: sample.filter((p) => p.hasImage).length,
    };
  };
  return {
    count: posts.length,
    medians,
    measuredCount: observed.length,
    followerEngagement: normalized.length
      ? { count: normalized.length, average: mean(normalized) }
      : undefined,
    averageWords: mean(posts.map((p) => words(p).length)),
    phrases: frequency(
      posts.flatMap((p) => {
        const tokens = words(p).map((w) => w.toLowerCase());
        if (aggregateLiveText && tokens.length <= 2) return [];
        return [...new Set(tokens.slice(1).map((w, i) => tokens[i] + " " + w))];
      }),
    ).filter(([, count]) => count > 1),
    emojis: frequency(
      posts.flatMap((p) => p.text.match(/\p{Extended_Pictographic}/gu) ?? []),
    ),
    postingHours: Array.from({ length: 24 }, (_, hour) => [
      String(hour).padStart(2, "0") + ":00",
      posts.filter((p) => new Date(p.createdAt).getUTCHours() === hour).length,
    ]),
    engagementBands: [
      ["0", observed.filter((p) => engagement(p) === 0).length],
      [
        "1–9",
        observed.filter((p) => engagement(p) > 0 && engagement(p) < 10).length,
      ],
      [
        "10–99",
        observed.filter((p) => engagement(p) >= 10 && engagement(p) < 100)
          .length,
      ],
      ["100+", observed.filter((p) => engagement(p) >= 100).length],
      ["Unavailable", posts.length - observed.length],
    ],
    comparisons: [
      comparison(
        "Images",
        posts.filter((p) => p.hasImage),
      ),
      comparison(
        "Video",
        posts.filter((p) => p.hasVideo),
      ),
      comparison("Text only", posts.filter(textOnly)),
      comparison(
        "Questions",
        posts.filter((p) => p.text.includes("?")),
      ),
      comparison(
        "Statements",
        posts.filter((p) => !p.text.includes("?")),
      ),
      comparison(
        "Links",
        posts.filter((p) => p.hasExternal),
      ),
      comparison(
        "No links",
        posts.filter((p) => !p.hasExternal),
      ),
      comparison("Low engagement", low),
      comparison("Medium engagement", middle),
      comparison("High engagement", high),
    ],
    averages,
    total: posts.reduce((s, p) => s + engagement(p), 0),
    medianEngagement: median(observed.map(engagement)),
    averageLength: mean(lengths),
    medianLength: median(lengths),
    keywords: frequency(
      posts.flatMap((p) =>
        (p.text.toLowerCase().match(/[\p{L}]{3,}/gu) ?? []).filter(
          (w) => !stop.has(w),
        ),
      ),
    ),
    hashtags: frequency(
      posts.flatMap(
        (p) =>
          p.hashtags?.map((tag) => "#" + tag) ??
          p.text.toLowerCase().match(/#[\p{L}\p{N}_]+/gu) ??
          [],
      ),
    ),
    hooks: frequency(
      posts.flatMap((p) => {
        const tokens = p.text.trim().split(/\s+/);
        return !p.text.trim() || (aggregateLiveText && tokens.length <= 3)
          ? []
          : [tokens.slice(0, 3).join(" ").toLowerCase()];
      }),
    ).filter(([, count]) => !aggregateLiveText || count > 1),
    questions,
    lengths: [
      lengths.filter((n) => n < 80).length,
      lengths.filter((n) => n >= 80 && n < 160).length,
      lengths.filter((n) => n >= 160).length,
    ],
    patterns: top.length
      ? [
          `Top 20%: ${Math.round(mean(top.map((p) => p.text.length)))} characters on average.`,
          `${top.filter((p) => p.text.includes("?")).length} of ${top.length} leading posts ask a question.`,
          `${top.filter((p) => p.hasImage).length} of ${top.length} leading posts contain an image.`,
        ]
      : [],
  };
}
export const samplingMethod = (c: ResearchConfig) =>
  c.sampling ??
  (c.engagement === "Mixed engagement sample"
    ? "Mixed engagement"
    : ["All matching posts", "Most recent", "Lowest engagement"].includes(
          c.engagement,
        )
      ? "Recent"
      : "Top-performing");

export function matchesPost(p: Post, c: ResearchConfig, now: number) {
  const created = Date.parse(p.createdAt);
  return (
    created >= now - c.hours * 3600000 &&
    created <= now &&
    (c.media === "Any media" ||
      (c.media === "Text-only" && textOnly(p)) ||
      (c.media === "Images only" && p.hasImage) ||
      (c.media === "Videos" && p.hasVideo) ||
      (c.media === "External links" && p.hasExternal))
  );
}

export function filterPosts(
  posts: Post[],
  c: ResearchConfig,
  now = Date.now(),
  localKeyword = true,
): Post[] {
  const query = c.query.trim().toLowerCase();
  let unique = [...new Map(posts.map((p) => [p.id, p])).values()].filter(
    (p) =>
      matchesPost(p, c, now) &&
      (!localKeyword || !query || p.text.toLowerCase().includes(query)),
  );
  if (
    samplingMethod(c) === "Mixed engagement" ||
    c.engagement === "Mixed engagement sample"
  ) {
    const partitions = groups(unique);
    const quotas = [0, 0, 0];
    let remaining = c.count;
    for (
      let i = 0;
      remaining && partitions.some((g, k) => quotas[k] < g.length);
      i++
    ) {
      const k = i % partitions.length;
      if (quotas[k] < partitions[k].length) {
        quotas[k]++;
        remaining--;
      }
    }
    const selected = partitions.map((group, k) =>
      Array.from(
        { length: quotas[k] },
        (_, i) => group[Math.floor(((i + 0.5) * group.length) / quotas[k])],
      ),
    );
    unique = Array.from({ length: Math.max(...quotas) }, (_, i) =>
      selected.flatMap((g) => (g[i] ? [g[i]] : [])),
    )
      .flat()
      .concat(unique.filter((p) => !measured(p)).slice(0, remaining));
    if (c.engagement === "Mixed engagement sample") return unique;
  }
  const field = {
    "Most liked": "likes",
    "Most reposted": "reposts",
    "Most replies": "replies",
    "Most quotes": "quotes",
  } as const;
  const metric = field[c.engagement as keyof typeof field] as
    Metric | undefined;
  const latest = ["All matching posts", "Most recent"].includes(c.engagement);
  const score = (p: Post) =>
    metric ? p.metrics[metric] : measured(p) ? engagement(p) : undefined;
  unique.sort((a, b) => {
    const recent = Date.parse(b.createdAt) - Date.parse(a.createdAt);
    if (latest) return recent;
    const x = score(a),
      y = score(b);
    if (x === undefined || y === undefined)
      return Number(x === undefined) - Number(y === undefined) || recent;
    return (c.engagement === "Lowest engagement" ? x - y : y - x) || recent;
  });
  return unique.slice(0, c.count);
}
export const change = (a: number, b: number) => ({
  absolute: b - a,
  percent: a === 0 ? (b === 0 ? 0 : null) : ((b - a) / Math.abs(a)) * 100,
});
export function compare(a: Dataset, b: Dataset) {
  const warnings: string[] = [];
  if (a.topic !== b.topic || a.query !== b.query)
    warnings.push("Topics or keywords differ.");
  if (
    a.hours !== b.hours ||
    a.capturedAt.slice(0, 10) !== b.capturedAt.slice(0, 10)
  )
    warnings.push("Capture dates or date ranges differ.");
  if (a.media !== b.media || a.engagement !== b.engagement)
    warnings.push("Filters or sources differ.");
  if (a.source !== b.source)
    warnings.push(
      "Research sources and engagement definitions differ. Engagement changes are unavailable across sources.",
    );
  if (
    a.includeFollowers !== b.includeFollowers &&
    Boolean(a.includeFollowers) !== Boolean(b.includeFollowers)
  )
    warnings.push("Follower enrichment settings differ.");
  if (samplingMethod(a) !== samplingMethod(b))
    warnings.push("Sampling approaches differ.");
  if (a.count !== b.count || a.analytics.count !== b.analytics.count)
    warnings.push("Requested or actual sample sizes differ.");
  const rows = [
    { label: "Posts", a: a.analytics.count, b: b.analytics.count },
    {
      label: "Average length",
      a: a.analytics.averageLength,
      b: b.analytics.averageLength,
    },
  ];
  for (const k of metrics)
    if (
      a.source === b.source &&
      a.analytics.averages[k] !== undefined &&
      b.analytics.averages[k] !== undefined
    )
      rows.push({
        label: `Average ${k}`,
        a: a.analytics.averages[k]!,
        b: b.analytics.averages[k]!,
      });
  if (
    a.source === b.source &&
    a.analytics.measuredCount &&
    b.analytics.measuredCount
  ) {
    rows.push({
      label: "Average engagement",
      a: a.analytics.total / a.analytics.measuredCount,
      b: b.analytics.total / b.analytics.measuredCount,
    });
  }
  for (const label of ["Images", "Video", "Text only", "Links"]) {
    const left = a.analytics.comparisons?.find((x) => x.label === label);
    const right = b.analytics.comparisons?.find((x) => x.label === label);
    if (left && right)
      rows.push({
        label: label + " (% of sample)",
        a: (left.count * 100) / a.analytics.count,
        b: (right.count * 100) / b.analytics.count,
      });
  }
  return { warnings, rows: rows.map((r) => ({ ...r, ...change(r.a, r.b) })) };
}
const graphemes =
  typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : undefined;
// X's published weights with approximate URL recognition.
export const characterCount = (text: string) => {
  const input = text
    .normalize("NFC")
    .replace(/https?:\/\/\S+/g, "a".repeat(23));
  const segments = graphemes
    ? Array.from(graphemes.segment(input), (entry) => entry.segment)
    : Array.from(input);
  return segments.reduce(
    (total, segment) =>
      total +
      (/[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3]/u.test(segment)
        ? 2
        : Array.from(segment).reduce(
            (n, char) =>
              n +
              (/^[\u0000-\u10ff\u2000-\u200d\u2010-\u201f\u2032-\u2037]$/u.test(
                char,
              )
                ? 1
                : 2),
            0,
          )),
    0,
  );
};
export const platformLimit = (platform?: Platform) =>
  platform === "Bluesky" ? 300 : 280;
export const draftLimit = (o: GenerateOptions) =>
  o.length === "Short"
    ? 120
    : o.length === "Medium"
      ? 210
      : platformLimit(o.platform);
export const draftCount = (text: string, platform?: Platform) =>
  platform === "Bluesky"
    ? graphemes
      ? Array.from(graphemes.segment(text)).length
      : Array.from(text).length
    : characterCount(text);
export const draftFits = (
  text: string,
  platform?: Platform,
  limit = platformLimit(platform),
) =>
  draftCount(text, platform) <= limit &&
  (platform !== "Bluesky" ||
    encodeURIComponent(
      Array.from(text)
        .map((c) => (/^[\uD800-\uDFFF]$/.test(c) ? "\uFFFD" : c))
        .join(""),
    ).replace(/%[0-9A-F]{2}/gi, "x").length <= 3000);
