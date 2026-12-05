export type Mode = "Demo" | "Live";
export const topics = [
  "Technology",
  "Gaming",
  "Finance",
  "Sports",
  "Entertainment",
  "Science",
  "Politics",
  "Artificial intelligence",
  "Business",
  "Fitness",
  "General",
  "Custom keyword",
] as const;
export const hours = [1, 6, 24, 72, 168, 720];
export type Metric = "likes" | "reposts" | "replies" | "quotes";
export type Post = {
  id: string;
  text: string;
  createdAt: string;
  author: string;
  username?: string;
  hasImage: boolean;
  metrics: Partial<Record<Metric, number>>;
  expiresAt?: string;
  cid?: string;
  did?: string;
  followers?: number;
  collectedAt?: string;
  imageCount?: number;
  hasVideo?: boolean;
  hasExternal?: boolean;
  hasQuote?: boolean;
  hashtags?: string[];
  mentions?: string[];
  links?: string[];
  languages?: string[];
  url?: string;
};
export type ResearchConfig = {
  topic: string;
  query: string;
  hours: number;
  count: number;
  engagement:
    | "All matching posts"
    | "Highest engagement"
    | "Most liked"
    | "Most reposted"
    | "Most replies"
    | "Most quotes"
    | "Most recent"
    | "Lowest engagement"
    | "Mixed engagement sample";
  media:
    "Any media" | "Text-only" | "Images only" | "Videos" | "External links";
  sampling?: Sampling;
  includeFollowers?: boolean;
};
export type Sampling = "Top-performing" | "Recent" | "Mixed engagement";
export type Source = "Demo" | "Live" | "Bluesky";
export const sourceLabel = (source: Source) =>
  ({
    Demo: "Demo · Synthetic Data",
    Live: "Legacy X Live",
    Bluesky: "Bluesky Live",
  })[source];
export type Platform = "X/Twitter" | "Bluesky";
export type Frequency = [string, number][];
export type Analytics = {
  count: number;
  averages: Partial<Record<Metric, number>>;
  total: number;
  medianEngagement: number;
  averageLength: number;
  medianLength: number;
  keywords: Frequency;
  hashtags: Frequency;
  hooks: Frequency;
  questions: number;
  lengths: number[];
  patterns: string[];
  medians?: Partial<Record<Metric, number>>;
  averageWords?: number;
  measuredCount?: number;
  followerEngagement?: { count: number; average: number };
  phrases?: Frequency;
  emojis?: Frequency;
  postingHours?: Frequency;
  engagementBands?: Frequency;
  comparisons?: {
    label: string;
    count: number;
    measured: number;
    average: number;
    perHour: number | null;
    averageLength: number;
    images: number;
  }[];
};
export type Dataset = ResearchConfig & {
  id: string;
  source: Source;
  candidateCount?: number;
  collectionWarnings?: string[];
  references?: { id: string; url: string; engagement: number }[];
  capturedAt: string;
  analytics: Analytics;
  summary?: string;
  posts: Post[];
};
export type Draft = {
  id: string;
  datasetId: string | null;
  datasetTopic: string;
  content: string;
  instructions: string;
  tone: string;
  origin: string;
  platform?: Platform;
  createdAt: string;
  updatedAt: string;
};
export type GenerateOptions = {
  platform?: Platform;
  instructions: string;
  tone: string;
  length: string;
  count: number;
};
