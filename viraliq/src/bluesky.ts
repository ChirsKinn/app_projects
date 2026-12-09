import { matchesPost, samplingMethod } from "./analytics";
import { Post, ResearchConfig } from "./types";

const endpoint = "https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts";
const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" ? (value as Record<string, unknown>) : {};
const string = (value: unknown) =>
  typeof value === "string" ? value : undefined;
const nonnegative = (value: unknown) =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : undefined;
const array = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : [];
const strings = (value: unknown) =>
  array(value).flatMap((v) => (typeof v === "string" ? [v] : []));
const webLink = (value: unknown) => {
  if (typeof value !== "string") return [];
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? [value]
      : [];
  } catch {
    return [];
  }
};

export function normalizeBluesky(
  value: unknown,
  collectedAt: string,
): Post | undefined {
  const post = object(value),
    record = object(post.record),
    author = object(post.author);
  const id = string(post.uri),
    text = string(record.text),
    createdAt = string(record.createdAt);
  const identity = id?.match(
    /^at:\/\/(did:[a-z0-9]+:[a-zA-Z0-9._:%-]+)\/app\.bsky\.feed\.post\/([a-zA-Z0-9._~:-]+)$/,
  );
  if (
    !id ||
    !identity ||
    text === undefined ||
    !createdAt ||
    !Number.isFinite(Date.parse(createdAt)) ||
    (record.$type !== undefined && record.$type !== "app.bsky.feed.post")
  )
    return;
  const handle = string(author.handle);
  const embeds = [object(record.embed), object(post.embed)];
  const media = embeds.map((embed) =>
    object(
      string(embed.$type)?.startsWith("app.bsky.embed.recordWithMedia")
        ? embed.media
        : embed,
    ),
  );
  const embedType = (embed: Record<string, unknown>, kind: string) =>
    [`app.bsky.embed.${kind}`, `app.bsky.embed.${kind}#view`].includes(
      string(embed.$type) ?? "",
    );
  const imageCount = Math.max(
    0,
    ...media.map((m) =>
      embedType(m, "images")
        ? array(m.images).filter((image) => image && typeof image === "object")
            .length
        : embedType(m, "gallery")
          ? array(m.items).filter((item) =>
              [
                "app.bsky.embed.gallery#image",
                "app.bsky.embed.gallery#viewImage",
              ].includes(string(object(item).$type) ?? ""),
            ).length
          : 0,
    ),
  );
  const features = array(record.facets)
    .flatMap((f) => array(object(f).features))
    .map(object);
  const facet = (type: string) =>
    features.filter((f) => f.$type === `app.bsky.richtext.facet#${type}`);
  const links = [
    ...new Set([
      ...facet("link").flatMap((f) => webLink(f.uri)),
      ...media
        .filter((m) => embedType(m, "external"))
        .flatMap((m) => webLink(object(m.external).uri)),
      ...(text.match(/https?:\/\/[^\s<>]+/g) ?? []).flatMap(webLink),
    ]),
  ];
  const metrics: Post["metrics"] = {};
  for (const [key, field] of [
    ["likes", "likeCount"],
    ["reposts", "repostCount"],
    ["replies", "replyCount"],
    ["quotes", "quoteCount"],
  ] as const) {
    const count = nonnegative(post[field]);
    if (count !== undefined) metrics[key] = count;
  }
  return {
    id,
    text,
    createdAt,
    collectedAt,
    author: string(author.displayName) || handle || identity[1],
    username: handle,
    followers: nonnegative(author.followersCount),
    did: identity[1],
    cid: string(post.cid),
    metrics,
    imageCount,
    hasImage: imageCount > 0,
    hasVideo: media.some((m) => embedType(m, "video")),
    hasExternal:
      links.length > 0 || media.some((m) => embedType(m, "external")),
    hasQuote: embeds.some(
      (e) => embedType(e, "record") || embedType(e, "recordWithMedia"),
    ),
    hashtags: [
      ...new Set(
        [
          ...strings(record.tags),
          ...facet("tag").flatMap((f) => strings([f.tag])),
          ...(text.match(/#[\p{L}\p{N}_]+/gu) ?? []).map((tag) => tag.slice(1)),
        ].map((tag) => tag.toLowerCase()),
      ),
    ],
    mentions: [...new Set(facet("mention").flatMap((f) => strings([f.did])))],
    links,
    languages: strings(record.langs),
    url: `https://bsky.app/profile/${identity[1]}/post/${encodeURIComponent(identity[2])}`,
  };
}

export type CollectionProgress = {
  pages: number;
  candidates: number;
  duplicates: number;
  matches: number;
  requested: number;
};
export type CollectionOptions = {
  signal?: AbortSignal;
  progress?: (progress: CollectionProgress) => void;
  fetcher?: typeof fetch;
  onWarning?: (message: string) => void;
  candidateLimit?: number;
};
export function checkCancelled(signal?: AbortSignal) {
  if (signal?.aborted) throw Error("Research cancelled.");
}
function pause(ms: number, signal?: AbortSignal) {
  checkCancelled(signal);
  return new Promise<void>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      reject(Error("Research cancelled."));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", abort, { once: true });
  });
}

class SearchAccessError extends Error {
  constructor(readonly status: number) {
    super(
      status === 403
        ? "Bluesky declined the public search request (HTTP 403)."
        : "Bluesky requires authentication for this search request (HTTP 401).",
    );
  }
}

async function page(
  url: string,
  { signal, fetcher = fetch }: CollectionOptions,
  field = "posts",
) {
  for (let attempt = 0; ; attempt++) {
    checkCancelled(signal);
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(abort, 12000);
    let delay = 400 * 2 ** attempt;
    let failure: string;
    try {
      let response: Response | undefined;
      try {
        response = await fetcher(url, {
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });
      } catch {
        checkCancelled(signal);
      }
      if (!response) {
        failure = controller.signal.aborted
          ? "Bluesky search timed out."
          : "Could not reach Bluesky. Check your connection.";
      } else if (response.ok) {
        const json: unknown = await response.json().catch(() => null);
        checkCancelled(signal);
        const payload = object(json);
        if (!Array.isArray(payload[field]))
          throw Error("Bluesky returned an invalid response.");
        return payload;
      } else if (response.status === 429) {
        const header = response.headers.get("Retry-After");
        const seconds =
          header && /^\d+(\.\d+)?$/.test(header) ? Number(header) : NaN;
        const retryAt = header ? Date.parse(header) : NaN;
        const wait = Number.isFinite(seconds)
          ? seconds * 1000
          : retryAt - Date.now();
        if (Number.isFinite(wait)) delay = Math.max(delay, wait);
        failure = "Bluesky rate-limited this search. Try again later.";
        if (delay > 3000) throw Error(failure);
      } else if ([401, 403].includes(response.status)) {
        throw new SearchAccessError(response.status);
      } else if (response.status >= 500) {
        failure = `Bluesky search is temporarily unavailable (HTTP ${response.status}).`;
      } else {
        throw Error(
          `Bluesky rejected the search (HTTP ${response.status}). Check the keyword and try again.`,
        );
      }
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
    if (attempt >= 2) throw Error(failure);
    await pause(delay, signal);
  }
}

const categories: Record<string, string> = {
  "Artificial intelligence":
    '"artificial intelligence" OR "machine learning" OR AI',
  General: "news OR culture OR community",
};

export async function collectBluesky(
  c: ResearchConfig,
  now: number,
  options: CollectionOptions = {},
) {
  const query = c.query.trim() || categories[c.topic] || c.topic;
  const configured = options.candidateLimit ?? 500;
  const limit = Math.min(
    2000,
    Math.max(
      c.count,
      Number.isFinite(configured) ? Math.floor(configured) : 500,
    ),
  );
  const method = samplingMethod(c);
  const sorts =
    method === "Mixed engagement"
      ? ["latest", "top"]
      : [method === "Recent" ? "latest" : "top"];
  const until = new Date(now).toISOString();
  const start = now - c.hours * 3600000;
  const since = new Date(start).toISOString();
  let endpointForSearch = endpoint;
  const candidates = new Map<string, Post>();
  const progress: CollectionProgress = {
    pages: 0,
    candidates: 0,
    duplicates: 0,
    matches: 0,
    requested: c.count,
  };
  let remaining = limit;
  for (const [index, sort] of sorts.entries()) {
    let budget =
      index === 0 && sorts.length === 2 ? Math.ceil(limit / 2) : remaining;
    const seen = new Set<string>();
    let cursor: string | undefined;
    let windows: { since: string; until: string }[] | undefined;
    for (let i = 0; budget > 0 && i < Math.ceil(limit / 100) + 2; i++) {
      const window = windows?.shift();
      if (windows && !window) break;
      const size = Math.min(100, budget);
      const params = {
        q: query,
        sort,
        since: window?.since ?? since,
        until: window?.until ?? until,
        limit: String(size),
        ...(cursor ? { cursor } : {}),
      };
      const queryString = Object.entries(params)
        .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
        .join("&");
      let result;
      try {
        try {
          result = await page(endpointForSearch + "?" + queryString, options);
        } catch (error) {
          if (
            endpointForSearch !== endpoint ||
            cursor ||
            !(error instanceof SearchAccessError)
          )
            throw error;
          endpointForSearch = endpoint.replace(
            "public.api.bsky.app",
            "api.bsky.app",
          );
          result = await page(endpointForSearch + "?" + queryString, options);
        }
      } catch (error) {
        checkCancelled(options.signal);
        if (
          cursor &&
          error instanceof SearchAccessError &&
          error.status === 403
        ) {
          // First-page searches can work even when the AppView refuses continuation.
          // Sample non-overlapping windows while keeping the original sort and date range.
          const count = Math.max(2, Math.ceil(budget / 100));
          windows = Array.from({ length: count }, (_, index) => ({
            since: new Date(
              now - Math.floor(((index + 1) * (now - start)) / count),
            ).toISOString(),
            until: new Date(
              now - Math.floor((index * (now - start)) / count),
            ).toISOString(),
          }));
          cursor = undefined;
          options.onWarning?.(
            "Bluesky blocked pagination (HTTP 403). Additional results use separate searches within the selected timeframe, so coverage may be incomplete.",
          );
          continue;
        }
        if (!candidates.size || !options.onWarning) throw error;
        const reason =
          error instanceof Error ? error.message : "Search request failed.";
        options.onWarning(
          (sort === "latest" ? "Recent" : "Top") +
            " search ended early. " +
            reason,
        );
        break;
      }
      progress.pages++;
      budget -= size;
      remaining -= size;
      const collectedAt = new Date().toISOString();
      for (const raw of array(result.posts).slice(0, size)) {
        const post = normalizeBluesky(raw, collectedAt);
        if (!post) continue;
        if (candidates.has(post.id)) {
          progress.duplicates++;
          continue;
        }
        candidates.set(post.id, post);
        if (matchesPost(post, c, now)) progress.matches++;
      }
      progress.candidates = candidates.size;
      options.progress?.({ ...progress });
      checkCancelled(options.signal);
      if (window) continue;
      cursor = string(result.cursor);
      if (!cursor || !array(result.posts).length) break;
      if (cursor.length > 4096 || seen.has(cursor)) {
        options.onWarning?.(
          "Bluesky returned an unusable pagination cursor. Collection ended early for this search.",
        );
        break;
      }
      seen.add(cursor);
    }
  }
  return [...candidates.values()];
}

export async function addFollowerCounts(
  posts: Post[],
  options: CollectionOptions,
) {
  const authors = [
    ...new Set(
      posts.flatMap((p) => (p.did && p.followers === undefined ? [p.did] : [])),
    ),
  ];
  const counts = new Map<string, number>();
  // Limit enrichment to two requests even for the largest samples.
  for (let offset = 0; offset < Math.min(50, authors.length); offset += 25) {
    const query = authors
      .slice(offset, offset + 25)
      .map((did) => "actors=" + encodeURIComponent(did))
      .join("&");
    try {
      const result = await page(
        "https://api.bsky.app/xrpc/app.bsky.actor.getProfiles?" + query,
        options,
        "profiles",
      );
      for (const raw of array(result.profiles)) {
        const profile = object(raw),
          count = nonnegative(profile.followersCount);
        if (typeof profile.did === "string" && count !== undefined)
          counts.set(profile.did, count);
      }
    } catch {
      checkCancelled(options.signal);
      break;
    }
  }
  return posts.map((p) =>
    p.did && counts.has(p.did) ? { ...p, followers: counts.get(p.did) } : p,
  );
}
