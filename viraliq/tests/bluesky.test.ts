import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addFollowerCounts,
  collectBluesky,
  normalizeBluesky,
} from "../src/bluesky";
import { compare, draftCount, filterPosts } from "../src/analytics";
import { generate, promptContext, research } from "../src/services";
import { ResearchConfig } from "../src/types";

const now = Date.parse("2026-12-04T12:00:00Z");
const createdAt = new Date(now - 600000).toISOString();
const raw = (id: number, likes?: number, embed?: object, date = createdAt) => ({
  uri: `at://did:plc:author/app.bsky.feed.post/${id}`,
  cid: "cid",
  author: { did: "did:plc:author", handle: "author.test" },
  record: { text: "AI & science #Hello", createdAt: date, langs: ["en"] },
  likeCount: likes,
  replyCount: "missing",
  embed,
});
const config: ResearchConfig = {
  topic: "Technology",
  query: "AI & science",
  hours: 24,
  count: 3,
  media: "Any media",
  engagement: "Highest engagement",
};
const json = (payload: unknown) => Response.json(payload);
const quoteWithVideo = {
  $type: "app.bsky.embed.recordWithMedia#view",
  record: { $type: "app.bsky.embed.record#view" },
  media: { $type: "app.bsky.embed.video#view" },
};

test("normalization preserves zero, skips malformed records and recognizes quote media", () => {
  const normalized = normalizeBluesky(raw(1, 0, quoteWithVideo), createdAt)!;
  assert.deepEqual(normalized.metrics, { likes: 0 });
  assert.equal(normalized.hasVideo, true);
  assert.equal(normalized.hasQuote, true);
  assert.equal(normalized.imageCount, 0);
  assert.equal(normalized.username, "author.test");
  assert.equal(normalized.cid, "cid");
  assert.deepEqual(normalized.hashtags, ["hello"]);
  assert.deepEqual(normalized.languages, ["en"]);
  assert.equal(
    normalized.url,
    "https://bsky.app/profile/did:plc:author/post/1",
  );
  assert.equal(normalizeBluesky(raw(1, 2, {}, "bad"), createdAt), undefined);
  assert.equal(
    normalizeBluesky({ ...raw(1), uri: "https://example.org" }, createdAt),
    undefined,
  );
  const external = normalizeBluesky(
    raw(2, undefined, {
      $type: "app.bsky.embed.external#view",
      external: {
        uri: "https://example.org",
        thumb: "https://example.org/image.png",
      },
    }),
    createdAt,
  )!;
  assert.equal(external.hasExternal, true);
  assert.equal(external.hasImage, false);
  assert.deepEqual(external.metrics, {});
  assert.deepEqual(
    filterPosts([external, normalized], { ...config, media: "Videos" }, now),
    [normalized],
  );
  assert.deepEqual(
    filterPosts([external, normalized], { ...config, media: "Text-only" }, now),
    [],
  );
});

test("search encodes filters, deduplicates across pages and stops at a repeated cursor", async () => {
  const urls: URL[] = [];
  const progress: object[] = [];
  const posts = await collectBluesky({ ...config, media: "Videos" }, now, {
    candidateLimit: 300,
    progress: (p) => progress.push(p),
    fetcher: async (input) => {
      urls.push(new URL(String(input)));
      return json(
        urls.length === 1
          ? { posts: [raw(1, 0, quoteWithVideo)], cursor: "a + b" }
          : {
              posts: [
                raw(1),
                raw(2, 10, quoteWithVideo, "2026-12-01T00:00:00Z"),
                null,
              ],
              cursor: "a + b",
            },
      );
    },
  });
  assert.equal(urls.length, 2);
  assert.equal(urls[0].searchParams.get("q"), config.query);
  assert.equal(urls[0].searchParams.get("limit"), "100");
  assert.equal(urls[0].searchParams.get("since"), "2026-12-03T12:00:00.000Z");
  assert.equal(urls[0].searchParams.get("until"), new Date(now).toISOString());
  assert.equal(urls[1].searchParams.get("cursor"), "a + b");
  assert.equal(posts.length, 2);
  assert.deepEqual(progress.at(-1), {
    pages: 2,
    candidates: 2,
    duplicates: 1,
    matches: 1,
    requested: 3,
  });
  assert.equal(filterPosts(posts, config, now).length, 1);
});

test("mixed collection uses both sorts and samples all engagement groups", async () => {
  const sorts: string[] = [];
  const mixed = { ...config, engagement: "Mixed engagement sample" as const };
  const posts = await collectBluesky(mixed, now, {
    fetcher: async (input) => {
      const sort = new URL(String(input)).searchParams.get("sort")!;
      sorts.push(sort);
      return json({
        posts: (sort === "latest"
          ? [0, 1, 2, 30, 40]
          : [30, 40, 50, 100, 200, 300]
        ).map((n) => raw(n, n)),
      });
    },
  });
  assert.deepEqual(sorts, ["latest", "top"]);
  assert.deepEqual(
    filterPosts(posts, mixed, now).map((p) => p.metrics.likes),
    [1, 40, 200],
  );
  assert.deepEqual(
    filterPosts(posts, { ...config, engagement: "Lowest engagement" }, now).map(
      (p) => p.metrics.likes,
    ),
    [0, 1, 2],
  );
  assert.deepEqual(
    filterPosts(posts, config, now).map((p) => p.metrics.likes),
    [300, 200, 100],
  );
});

test("empty, malformed, rate-limited, unavailable and failed public searches are explicit", async () => {
  await assert.rejects(
    research(config, "Live", { fetcher: async () => json({ posts: [] }) }),
    /No matching posts/,
  );
  await assert.rejects(
    collectBluesky(config, now, { fetcher: async () => json({ posts: {} }) }),
    /invalid response/,
  );
  let calls = 0;
  await assert.rejects(
    collectBluesky(config, now, {
      fetcher: async () => {
        calls++;
        return new Response(null, {
          status: 429,
          headers: { "Retry-After": "60" },
        });
      },
    }),
    /rate-limited/,
  );
  assert.equal(calls, 1);
  const hosts: string[] = [];
  await assert.rejects(
    collectBluesky(config, now, {
      fetcher: async (input) => {
        hosts.push(new URL(String(input)).hostname);
        return new Response(null, { status: 403 });
      },
    }),
    /declined the public search request/,
  );
  assert.deepEqual(hosts, ["public.api.bsky.app", "api.bsky.app"]);
  calls = 0;
  await assert.rejects(
    collectBluesky(config, now, {
      fetcher: async () => {
        calls++;
        throw new TypeError("network");
      },
    }),
    /Could not reach Bluesky/,
  );
  assert.equal(calls, 3);
});

test("cancellation aborts in-flight fetch and stops backoff", async () => {
  for (const backoff of [false, true]) {
    const controller = new AbortController();
    let calls = 0;
    const pending = collectBluesky(config, now, {
      signal: controller.signal,
      fetcher: async (_, init) => {
        calls++;
        if (backoff) return new Response(null, { status: 503 });
        return new Promise((_, reject) =>
          init?.signal?.addEventListener("abort", () =>
            reject(Error("aborted")),
          ),
        );
      },
    });
    setTimeout(() => controller.abort(), 20);
    await assert.rejects(pending, /Research cancelled/);
    assert.equal(calls, 1);
  }
});

test("profile enrichment deduplicates DIDs and preserves zero followers", async () => {
  const posts = [raw(1), raw(2)].map((p) => normalizeBluesky(p, createdAt)!);
  const enriched = await addFollowerCounts(posts, {
    fetcher: async (input) => {
      assert.deepEqual(new URL(String(input)).searchParams.getAll("actors"), [
        "did:plc:author",
      ]);
      return json({ profiles: [{ did: "did:plc:author", followersCount: 0 }] });
    },
  });
  assert.deepEqual(
    enriched.map((p) => p.followers),
    [0, 0],
  );
});

test("blocked cursor falls back to bounded date windows with the original sort", async () => {
  const queries: URLSearchParams[] = [];
  const live = await research(config, "Live", {
    candidateLimit: 300,
    fetcher: async (input) => {
      const query = new URL(String(input)).searchParams;
      queries.push(query);
      if (query.has("cursor")) return new Response(null, { status: 403 });
      const date = new Date(
        Date.parse(query.get("until")!) - 1000,
      ).toISOString();
      return json({
        cursor: "next",
        posts: [
          raw(1, 0, undefined, date),
          raw(queries.length, 1, undefined, date),
        ],
      });
    },
  });
  assert.equal(live.source, "Bluesky");
  assert.equal(live.analytics.count, 3);
  assert.equal(queries.length, 4);
  assert.ok(
    queries.every(
      (query) => query.get("sort") === "top" && query.get("q") === config.query,
    ),
  );
  assert.equal(queries[2].get("until"), queries[0].get("until"));
  assert.equal(queries[3].get("until"), queries[2].get("since"));
  assert.equal(queries[3].get("since"), queries[0].get("since"));
  assert.ok(queries.slice(2).every((query) => !query.has("cursor")));
  assert.match(live.collectionWarnings?.[0] ?? "", /blocked pagination.*403/);
});

test("live summaries feed local templates and legacy X engagement is not directly compared", async () => {
  const live = await research(config, "Live", {
    fetcher: async () =>
      json({
        posts: [
          raw(1, 0, undefined, new Date(Date.now() - 1000).toISOString()),
        ],
      }),
  });
  assert.equal(live.source, "Bluesky");
  assert.equal(live.analytics.averages.likes, 0);
  assert.equal(live.analytics.averages.replies, undefined);
  assert.equal(live.references?.length, 1);
  const context = JSON.stringify(promptContext(live));
  assert.ok(!context.includes("science #Hello"));
  const drafts = await generate(live, {
    instructions: "",
    tone: "Casual",
    length: "Long",
    count: 3,
    platform: "Bluesky",
  });
  assert.equal(drafts.posts.length, 3);
  assert.ok(drafts.origin.includes("Local templates"));
  assert.equal(draftCount("👨‍👩‍👧‍👦", "Bluesky"), 1);
  const comparison = compare(live, {
    ...live,
    source: "Live",
    hours: 168,
    sampling: "Recent",
  });
  assert.ok(
    comparison.warnings.some((w) => w.includes("engagement definitions")),
  );
  assert.ok(comparison.warnings.some((w) => w.includes("Sampling approaches")));
  assert.ok(!comparison.rows.some((r) => r.label === "Average likes"));
});
