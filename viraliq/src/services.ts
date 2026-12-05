import {
  analyze,
  draftFits,
  draftLimit,
  engagement,
  filterPosts,
  samplingMethod,
} from "./analytics";
import { demoPosts } from "./demo";
import { Dataset, GenerateOptions, Mode, ResearchConfig, hours } from "./types";
import { uid } from "./id";
import {
  addFollowerCounts,
  checkCancelled,
  collectBluesky,
  CollectionOptions,
} from "./bluesky";
const base = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, "");
async function request<T>(path: string, body: unknown): Promise<T> {
  if (!base)
    throw Error(
      "Optional hosted AI is unavailable. Configure EXPO_PUBLIC_API_URL or select Local templates.",
    );
  const controller = new AbortController(),
    timer = setTimeout(() => controller.abort(), 60000);
  try {
    const r = await fetch(base + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await r.json();
    if (!r.ok) throw Error(data.error ?? `Service returned ${r.status}`);
    return data as T;
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError")
      throw Error(
        "The service timed out. Please retry. Your inputs have been preserved.",
      );
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
export async function research(
  config: ResearchConfig,
  mode: Mode,
  options: CollectionOptions & {
    analyzing?: () => void;
    enriching?: () => void;
  } = {},
): Promise<Dataset> {
  if (
    !config.topic.trim() ||
    (["Other", "Custom keyword"].includes(config.topic) && !config.query.trim())
  )
    throw Error("Enter a keyword for custom research.");
  if (config.query.length > 120)
    throw Error("Keep keywords under 120 characters.");
  if (
    !hours.includes(config.hours) ||
    !Number.isInteger(config.count) ||
    config.count < 1 ||
    config.count > 1000
  )
    throw Error("Choose a supported timeframe and sample size.");
  checkCancelled(options.signal);
  const now = Date.now();
  const collectionWarnings: string[] = [];
  const candidates =
    mode === "Demo"
      ? demoPosts(config.topic, now)
      : await collectBluesky(config, now, {
          ...options,
          onWarning: (message) => collectionWarnings.push(message),
        });
  checkCancelled(options.signal);
  let posts = filterPosts(candidates, config, now, mode === "Demo");
  if (!posts.length)
    throw Error(
      collectionWarnings[0] ??
        "No matching posts. Try a longer timeframe, fewer keywords, or a broader media filter.",
    );
  if (mode === "Live" && config.includeFollowers) {
    options.enriching?.();
    posts = await addFollowerCounts(posts, options);
  }
  options.analyzing?.();
  const dataset: Dataset = {
    ...config,
    id: uid(),
    source: mode === "Live" ? "Bluesky" : "Demo",
    sampling: samplingMethod(config),
    candidateCount: candidates.length,
    collectionWarnings: collectionWarnings.length
      ? collectionWarnings
      : undefined,
    capturedAt: new Date().toISOString(),
    posts,
    analytics: analyze(posts, now, mode === "Live"),
    references:
      mode === "Live"
        ? posts
            .filter((p) => p.url && Object.keys(p.metrics).length)
            .sort((a, b) => engagement(b) - engagement(a))
            .slice(0, 5)
            .map((p) => ({ id: p.id, url: p.url!, engagement: engagement(p) }))
        : undefined,
  };
  return dataset;
}
export const promptContext = (d: Dataset) => ({
  topic: d.topic,
  query: d.query,
  source: d.source,
  capturedAt: d.capturedAt,
  analytics: { ...d.analytics, hooks: undefined, phrases: undefined },
});
export function templates(d: Dataset, o: GenerateOptions): string[] {
  const subject =
    o.instructions
      .trim()
      .replace(/[\r\n]+/g, " ")
      .slice(0, 90) ||
    d.query ||
    d.topic.toLowerCase();
  const key = d.analytics.keywords[0]?.[0] ?? d.topic.toLowerCase();
  const starts: Record<string, string[]> = {
    Professional: [
      "A useful perspective:",
      "One practical priority:",
      "A question for your team:",
      "Consider this:",
      "A small experiment:",
    ],
    Casual: [
      "Been thinking about",
      "Here’s a thought on",
      "Quick question about",
      "A little reminder about",
      "Let’s talk about",
    ],
    Humorous: [
      "Plot twist:",
      "My brain has opened 47 tabs about",
      "Today’s side quest:",
      "Someone give a user manual to",
      "The group chat has thoughts on",
    ],
    Provocative: [
      "What if we questioned",
      "The uncomfortable question about",
      "Hot take: rethink",
      "It’s time to revisit",
      "Challenge the default on",
    ],
    Informative: [
      "A closer look at",
      "A useful starting point for",
      "Three things to consider about",
      "A quick note on",
      "One detail worth understanding:",
    ],
  };
  const endings = [
    `What would you test first?`,
    `Start small. Measure what changes.`,
    `The useful lesson is in the details.`,
    `Ask better questions before making bigger promises.`,
    `Progress starts with a thoughtful experiment.`,
  ];
  return Array.from({ length: o.count }, (_, i) => {
    let text = `${(starts[o.tone] ?? starts.Professional)[i]} ${subject}. ${endings[i]}`;
    if (o.length === "Long")
      text += ` The conversation around ${key} is a reminder to stay curious and learn in public.`;
    while (!draftFits(text, o.platform, draftLimit(o)))
      text = Array.from(text).slice(0, -1).join("");
    return text;
  });
}
export async function generate(
  d: Dataset,
  o: GenerateOptions,
  method: "Local templates" | "Hosted AI" | Mode = "Local templates",
) {
  if (method !== "Hosted AI")
    return { posts: templates(d, o), origin: "Local templates · not AI" };
  const response = await request<{ posts: string[] }>("/generate", {
    dataset: promptContext(d),
    options: o,
  });
  if (
    !Array.isArray(response.posts) ||
    response.posts.length !== o.count ||
    response.posts.some(
      (p) =>
        typeof p !== "string" ||
        !p.trim() ||
        !draftFits(p, o.platform, draftLimit(o)),
    )
  )
    throw Error("AI returned invalid drafts. Retry or select Local templates.");
  return { ...response, origin: "Hosted AI" };
}
