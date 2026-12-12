import type { PickKind, PickStatus, Tier } from "./enums.js";
import type { TierLimits } from "./limits.js";

export interface PublicMember {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  bio?: string | null;
}

export interface Pick {
  id: string;
  kind: PickKind;
  title: string;
  creator: string | null;
  note: string | null;
  season: number;
  link_url: string | null;
  image_url?: string | null;
  place?: string | null;
  status: PickStatus;
  date_created: string;
  date_updated: string | null;
  member: PublicMember;
}

export interface Me extends PublicMember {
  tier: Tier;
  is_admin: boolean;
  has_billing: boolean;
}

export interface SeasonUsage {
  season: number;
  byKind: Partial<Record<PickKind, number>>;
  createdToday: number;
}

export interface MeResponse {
  member: Me;
  limits: TierLimits;
  usage: SeasonUsage;
}

export interface FeedResponse {
  picks: Pick[];
  page: number;
  hasMore: boolean;
}

export interface ProfileResponse {
  member: PublicMember;
  picks: Pick[];
}

export interface LinkPreview {
  url: string;
  title: string | null;
  description: string | null;
  image: string | null;
  siteName: string | null;
}

export interface AppStatus {
  status: "healthy" | "degraded" | "down";
  pendingMigration: string[];
  directus: "ok" | "unreachable";
  checkedAt: string;
}

export interface AppConfig {
  billingEnabled: boolean;
}

export interface ApiErrorBody {
  error: string;
  code: string;
  details?: unknown;
}
