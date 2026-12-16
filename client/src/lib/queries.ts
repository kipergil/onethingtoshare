import type { Cover, CoverLookupRequest } from "@shared/covers";
import { track } from "@/lib/analytics";
import type { ShareDraft, ShareDraftRequest } from "@shared/share";
import { keepPreviousData, useMutation, useQuery, useQueryClient, useInfiniteQuery, type QueryClient } from "@tanstack/react-query";
import type { FeedSort, PickKind, PickStatus } from "@shared/enums";
import type { ChangeRequestCreateInput, ChangeReviewInput, CommentCreateInput, RemovalRequestInput, PickCreateInput, PickUpdateInput, ProfileUpdateInput } from "@shared/schemas";
import type { ChangeRequest, ChangeRequestList, CollectionDetailResponse, CollectionsResponse, StaffMember } from "@shared/types";
import type { ChangeRequestStatus, MemberRole } from "@shared/enums";
import type { AdjacentResponse, Comment, DiscoverResponse, FavoritesResponse, FeedResponse, FeedSectionsResponse, LikeResponse, LinkPreview, Me, MeResponse, MyPicksResponse, Pick, PickSocial, SimilarResponse, ProfileResponse, UploadedImage } from "@shared/types";
import { useCallback, useEffect, useMemo } from "react";
import { useApi } from "./api";

export const keys = {
  feed: (show?: string, flags: FeedFlags = {}) =>
    ["feed", show ?? "everything", flags.top ? "top" : "any", flags.img ? "img" : "-", flags.link ? "link" : "-", flags.q ?? "", flags.sort ?? "best"] as const,
  profile: (username: string) => ["profile", username] as const,
  me: ["me"] as const,
  myPicks: ["me", "picks"] as const,
  pick: (id: string) => ["pick", id] as const,
  social: (id: string) => ["social", id] as const,
  favorites: ["me", "favorites"] as const,
  // Not under "me": signed out it is a public first look, and "me" is cleared on sign-out.
  discover: (kind?: PickKind) => ["discover", kind ?? "all"] as const,
  collections: ["collections"] as const,
  collection: (slug: string) => ["collections", slug] as const,
  collectionPicks: (slug: string, refine = "") => ["me", "collections", slug, "picks", refine] as const,
};

/** Every collection's summary: public, and the same for everyone. */
export function useCollections() {
  const api = useApi();
  return useQuery({ queryKey: keys.collections, queryFn: () => api.get<CollectionsResponse>("/collections"), staleTime: 5 * 60_000 });
}

/** Starts loading the collections list ahead of a visit (a no-op while it is fresh). */
export function usePrefetchCollections() {
  const api = useApi();
  const qc = useQueryClient();
  return useCallback(
    () => void qc.prefetchQuery({ queryKey: keys.collections, queryFn: () => api.get<CollectionsResponse>("/collections"), staleTime: 5 * 60_000 }),
    [api, qc],
  );
}

/** One collection's summary and its split by type: public. */
export function useCollection(slug: string) {
  const api = useApi();
  return useQuery({
    queryKey: keys.collection(slug),
    queryFn: () => api.get<CollectionDetailResponse>(`/collections/${encodeURIComponent(slug)}`),
    staleTime: 5 * 60_000,
  });
}

/** A collection's picks, page by page, narrowed by `refine` (API query string). Members only: off until signed in. */
export function useCollectionPicks(slug: string, enabled: boolean, refine = "") {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: keys.collectionPicks(slug, refine),
    enabled,
    initialPageParam: 1,
    placeholderData: keepPreviousData,
    queryFn: ({ pageParam }) => api.get<FeedResponse>(`/collections/${encodeURIComponent(slug)}/picks?page=${pageParam}${refine ? `&${refine}` : ""}`),
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
  });
}

/**
 * Discover mode's candidates. Read once per visit: refetching mid-swipe would reshuffle the
 * deck under the member's thumb.
 */
export function useDiscover(kind?: PickKind) {
  const api = useApi();
  return useQuery({
    queryKey: keys.discover(kind),
    queryFn: () => api.get<DiscoverResponse>(kind ? `/discover?kind=${kind}` : "/discover"),
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

/** Like / unlike from discover mode: the favorites page and the pick's own counts are re-read later. */
export function useDiscoverLike() {
  const api = useApi();
  const qc = useQueryClient();
  const settle = (id: string) => {
    void qc.invalidateQueries({ queryKey: keys.favorites });
    void qc.invalidateQueries({ queryKey: keys.social(id) });
  };
  return useMemo(
    () => ({
      like: (id: string) => api.put<LikeResponse>(`/picks/${id}/like`).then((r) => (settle(id), r)),
      unlike: (id: string) => api.delWith<LikeResponse>(`/picks/${id}/like`).then((r) => (settle(id), r)),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [api, qc],
  );
}

/** `show` is the member's feed choice (shared/feed.ts), applied when no kind is chosen. */
/** Feed filters from the page address: top picks only, with a picture, with a link. */
export interface FeedFlags {
  top?: boolean;
  img?: boolean;
  link?: boolean;
  /** Search words. */
  q?: string;
  sort?: FeedSort;
}

/** The feed, narrowed to `show` (types and type:tag entries, comma-separated; none = everything). */
export function useFeed(show: string | undefined, enabled = true, flags: FeedFlags = {}) {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: keys.feed(show, flags),
    enabled,
    initialPageParam: 1,
    queryFn: ({ pageParam }) => {
      const q = new URLSearchParams({ page: String(pageParam) });
      if (show) q.set("show", show);
      if (flags.top) q.set("top", "1");
      if (flags.img) q.set("img", "1");
      if (flags.link) q.set("link", "1");
      if (flags.q) q.set("q", flags.q);
      if (flags.sort && flags.sort !== "best") q.set("sort", flags.sort);
      return api.get<FeedResponse>(`/feed?${q}`);
    },
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    placeholderData: keepPreviousData,
  });
}

export function useProfile(username: string) {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: keys.profile(username),
    initialPageParam: 1,
    queryFn: ({ pageParam }) => api.get<ProfileResponse>(`/members/${encodeURIComponent(username)}?page=${pageParam}`),
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
  });
}

export function useMe(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: keys.me, queryFn: () => api.get<MeResponse>("/me"), enabled, staleTime: 30_000 });
}

export interface MyPicksFilters {
  kind?: PickKind;
  status?: PickStatus;
  q?: string;
}

/** /me/picks with only the filters that are set. */
export function myPicksPath(filters: MyPicksFilters, page: number): string {
  const params = new URLSearchParams();
  if (filters.kind) params.set("kind", filters.kind);
  if (filters.status) params.set("status", filters.status);
  const q = filters.q?.trim();
  if (q) params.set("q", q);
  params.set("page", String(page));
  return `/me/picks?${params}`;
}

export function useMyPicks(filters: MyPicksFilters = {}, enabled = true) {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: [...keys.myPicks, filters.kind ?? "", filters.status ?? "", filters.q?.trim() ?? ""],
    initialPageParam: 1,
    placeholderData: keepPreviousData,
    queryFn: ({ pageParam }) => api.get<MyPicksResponse>(myPicksPath(filters, pageParam)),
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    enabled,
  });
}

/** How long a "More like this" list is reused without asking again, and kept after leaving. */
export const SIMILAR_STALE_MS = 10 * 60_000;
const SIMILAR_GC_MS = 30 * 60_000;

/**
 * "More like this" under a pick. It's the same for everyone and changes slowly, so it's kept
 * for a while and left alone when someone signs in or out. `enabled` lets the page wait until
 * the section is nearly on screen.
 */
export function useSimilar(id: string | undefined, enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: ["similar", id ?? ""],
    queryFn: () => api.get<SimilarResponse>(`/picks/${id}/similar`),
    enabled: !!id && enabled,
    staleTime: SIMILAR_STALE_MS,
    gcTime: SIMILAR_GC_MS,
  });
}

/** The feed's spotlight (trending, newest, most loved). Like "More like this", the same for everyone. */
export function useFeedSections() {
  const api = useApi();
  return useQuery({
    queryKey: ["sections"],
    queryFn: () => api.get<FeedSectionsResponse>("/feed/sections"),
    staleTime: SIMILAR_STALE_MS,
    gcTime: SIMILAR_GC_MS,
  });
}

const SECTION_KEYS = ["trending", "fresh", "loved"] as const;

/** Every pick inside a cached answer: a feed or profile's pages, a list, a profile's "ones", the spotlight. */
function picksIn(data: unknown): Pick[] {
  if (!data || typeof data !== "object") return [];
  const d = data as { pages?: unknown[]; picks?: unknown; ones?: unknown } & Partial<Record<(typeof SECTION_KEYS)[number], unknown>>;
  if (Array.isArray(d.pages)) return d.pages.flatMap(picksIn);
  const inSections = SECTION_KEYS.flatMap((k) => (Array.isArray(d[k]) ? (d[k] as Array<{ pick: Pick }>).map((i) => i.pick) : []));
  return [...(Array.isArray(d.picks) ? (d.picks as Pick[]) : []), ...(Array.isArray(d.ones) ? (d.ones as Pick[]) : []), ...inSections];
}

/** A pick already loaded by a list (the feed, a profile, "More like this"…), to show while its own page loads. */
export function findListedPick(qc: QueryClient, id: string): Pick | undefined {
  for (const query of qc.getQueryCache().getAll()) {
    if (query.queryKey[0] === "pick") continue;
    const found = picksIn(query.state.data).find((p) => p?.id === id);
    if (found) return found;
  }
  return undefined;
}

/**
 * One pick. Opened from a list, it shows at once from what the list already had, and the
 * full pick replaces it when it arrives (isPlaceholderData says which one is showing).
 */
/** The items before and after one, for Previous / Next on its page (server: picks.adjacent). */
export function useAdjacent(id: string | undefined, category: string | null, sort: FeedSort = "best") {
  const api = useApi();
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["adjacent", id ?? "", category ?? "", sort],
    queryFn: () => {
      const q = new URLSearchParams();
      if (category) q.set("category", category);
      if (sort !== "best") q.set("sort", sort);
      return api.get<AdjacentResponse>(`/picks/${id}/adjacent${q.size ? `?${q}` : ""}`);
    },
    enabled: !!id,
    staleTime: 60_000,
  });
  // Fetch the neighbours ahead, so stepping to one shows it straight away.
  const { prev, next } = query.data ?? {};
  useEffect(() => {
    for (const n of [prev, next]) {
      if (n) void qc.prefetchQuery({ queryKey: keys.pick(n.id), queryFn: () => api.get<Pick>(`/picks/${n.id}`), staleTime: 60_000 });
    }
  }, [prev, next, qc, api]);
  return query;
}

export function usePick(id: string | undefined) {
  const api = useApi();
  const qc = useQueryClient();
  return useQuery({
    queryKey: keys.pick(id ?? ""),
    queryFn: () => api.get<Pick>(`/picks/${id}`),
    enabled: !!id,
    placeholderData: () => (id ? findListedPick(qc, id) : undefined),
  });
}

function useInvalidatePicks() {
  const qc = useQueryClient();
  return () => Promise.all([
    qc.invalidateQueries({ queryKey: ["feed"] }),
    qc.invalidateQueries({ queryKey: ["profile"] }),
    qc.invalidateQueries({ queryKey: keys.me }),
    qc.invalidateQueries({ queryKey: ["pick"] }),
  ]);
}

/** Mark a pick as its member's one for exactly these slots ("*" and/or its tags). */
export function useSetMyOne(id: string) {
  const api = useApi();
  const invalidate = useInvalidatePicks();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (slots: string[]) =>
      api.put<{ pick: Pick; replaced: Array<{ id: string; title: string; slots: string[] }> }>(`/picks/${id}/my-one`, { slots }),
    onSuccess: (res) => {
      qc.setQueryData(keys.pick(id), res.pick);
      return Promise.all([invalidate(), qc.invalidateQueries({ queryKey: keys.myPicks })]);
    },
  });
}

export function useCreatePick() {
  const api = useApi();
  const invalidate = useInvalidatePicks();
  return useMutation({
    mutationFn: (input: PickCreateInput) => api.post<Pick>("/picks", input),
    onSuccess: (pick) => {
      track("create_pick", { kind: pick.kind, with_image: Boolean(pick.image_url || pick.images?.length), with_link: Boolean(pick.link_url) });
      return invalidate();
    },
  });
}

export function useUpdatePick(id: string) {
  const api = useApi();
  const invalidate = useInvalidatePicks();
  return useMutation({ mutationFn: (input: PickUpdateInput) => api.patch<Pick>(`/picks/${id}`, input), onSuccess: invalidate });
}

export function useDeletePick() {
  const api = useApi();
  const invalidate = useInvalidatePicks();
  return useMutation({ mutationFn: (id: string) => api.del(`/picks/${id}`), onSuccess: invalidate });
}

export function useUpdateProfile() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ProfileUpdateInput) => api.patch<Me>("/me", input),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: keys.me }), qc.invalidateQueries({ queryKey: ["profile"] })]),
  });
}

export function useLinkPreview() {
  const api = useApi();
  return useMutation({ mutationFn: (url: string) => api.post<LinkPreview>("/link-preview", { url }) });
}

/** A catalogue cover for what the member typed; null when nothing clearly matches. */
export function useFindCover() {
  const api = useApi();
  return useMutation({
    mutationFn: async (q: CoverLookupRequest) => (await api.post<{ cover: Cover | null }>("/covers/find", q)).cover,
  });
}

/** Reads a forwarded message (and its link) into a draft. Nothing is saved. */
export function useShareDraft() {
  const api = useApi();
  return useMutation({ mutationFn: (req: ShareDraftRequest) => api.post<ShareDraft>("/share/draft", req) });
}

/** Uploads one (already resized) image; the server checks its bytes and returns the file id. */
export function useUploadImage() {
  const api = useApi();
  return useMutation({ mutationFn: (file: Blob) => api.upload<UploadedImage>("/uploads", file) });
}

export function useFavorites() {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: keys.favorites,
    initialPageParam: 1,
    queryFn: ({ pageParam }) => api.get<FavoritesResponse>(`/me/favorites?page=${pageParam}`),
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
  });
}

/** Likes and comments on a pick. Re-read when who's signed in changes (liked / can_delete depend on it). */
export function usePickSocial(id: string | undefined, viewer: string | null) {
  const api = useApi();
  return useQuery({
    queryKey: [...keys.social(id ?? ""), viewer ?? "anon"],
    queryFn: () => api.get<PickSocial>(`/picks/${id}/social`),
    enabled: !!id,
  });
}

/** Like or unlike, shown at once and rolled back if the server says no. */
export type Reaction = "like" | "dislike";
type ReactionState = { likes: number; liked: boolean; dislikes: number; disliked: boolean };

/**
 * The counts after the viewer turns a like or dislike on or off. One excludes the other, as on
 * the server: liking takes back a dislike, and disliking takes back a like.
 */
export function applyReaction<T extends ReactionState>(s: T, reaction: Reaction, on: boolean): T {
  const next = { ...s };
  const drop = (r: Reaction) => {
    if (r === "like" && next.liked) Object.assign(next, { liked: false, likes: Math.max(0, next.likes - 1) });
    if (r === "dislike" && next.disliked) Object.assign(next, { disliked: false, dislikes: Math.max(0, next.dislikes - 1) });
  };
  if (!on) {
    drop(reaction);
    return next;
  }
  drop(reaction === "like" ? "dislike" : "like");
  if (reaction === "like" && !next.liked) Object.assign(next, { liked: true, likes: next.likes + 1 });
  if (reaction === "dislike" && !next.disliked) Object.assign(next, { disliked: true, dislikes: next.dislikes + 1 });
  return next;
}

export function useReact(id: string, viewer: string | null) {
  const api = useApi();
  const qc = useQueryClient();
  const key = [...keys.social(id), viewer ?? "anon"];
  return useMutation({
    mutationFn: ({ reaction, on }: { reaction: Reaction; on: boolean }) =>
      on ? api.put<LikeResponse>(`/picks/${id}/${reaction}`) : api.delWith<LikeResponse>(`/picks/${id}/${reaction}`),
    onMutate: async ({ reaction, on }) => {
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<PickSocial>(key);
      if (before) qc.setQueryData<PickSocial>(key, applyReaction(before, reaction, on));
      return { before };
    },
    onError: (_err, _like, ctx) => {
      if (ctx?.before) qc.setQueryData(key, ctx.before);
    },
    onSuccess: (res, { reaction, on }) => {
      track(on ? reaction : `un${reaction}`, { item_id: id });
      qc.setQueryData<PickSocial>(key, (old) => (old ? { ...old, ...res } : old));
      void qc.invalidateQueries({ queryKey: keys.favorites });
    },
  });
}

export function useAddComment(id: string, viewer: string | null) {
  const api = useApi();
  const qc = useQueryClient();
  const key = [...keys.social(id), viewer ?? "anon"];
  return useMutation({
    mutationFn: (input: CommentCreateInput) => api.post<Comment>(`/picks/${id}/comments`, input),
    onSuccess: (comment) => {
      track("comment", { item_id: id });
      qc.setQueryData<PickSocial>(key, (old) => (old ? { ...old, comments: [...old.comments, comment] } : old));
      void qc.invalidateQueries({ queryKey: keys.social(id) });
    },
  });
}

export function useDeleteComment(id: string, viewer: string | null) {
  const api = useApi();
  const qc = useQueryClient();
  const key = [...keys.social(id), viewer ?? "anon"];
  return useMutation({
    mutationFn: (commentId: string) => api.del(`/comments/${commentId}`),
    onSuccess: (_res, commentId) => {
      qc.setQueryData<PickSocial>(key, (old) => (old ? { ...old, comments: old.comments.filter((c) => c.id !== commentId) } : old));
      void qc.invalidateQueries({ queryKey: keys.social(id) });
    },
  });
}

/** Suggested changes the viewer may review ("review") or made themselves ("mine"). */
export function useChanges(scope: "review" | "mine", status: ChangeRequestStatus, enabled = true, pick?: string) {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: ["changes", scope, status, pick ?? "all"] as const,
    enabled,
    initialPageParam: 1,
    queryFn: ({ pageParam }) => {
      const q = new URLSearchParams({ scope, status, page: String(pageParam) });
      if (pick) q.set("pick", pick);
      return api.get<ChangeRequestList>(`/changes?${q}`);
    },
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
  });
}

export function useSuggestChange(pickId: string) {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ChangeRequestCreateInput) => api.post<ChangeRequest>(`/picks/${pickId}/changes`, input),
    onSuccess: () => {
      track("change_request", { type: "edit", item_id: pickId });
      return qc.invalidateQueries({ queryKey: ["changes"] });
    },
  });
}

export function useRequestRemoval(pickId: string) {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RemovalRequestInput) => api.post<ChangeRequest>(`/picks/${pickId}/removal`, input),
    onSuccess: () => {
      track("change_request", { type: "removal", item_id: pickId });
      return qc.invalidateQueries({ queryKey: ["changes"] });
    },
  });
}

export function useReviewChange() {
  const api = useApi();
  const qc = useQueryClient();
  const invalidatePicks = useInvalidatePicks();
  return useMutation({
    mutationFn: ({ id, ...input }: ChangeReviewInput & { id: string }) => api.post<ChangeRequest>(`/changes/${id}/review`, input),
    onSuccess: async (saved) => {
      await qc.invalidateQueries({ queryKey: ["changes"] });
      if (saved.status === "approved") await invalidatePicks();
    },
  });
}

export function useStaffMembers(q: string, staffOnly: boolean, enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: ["admin-members", q, staffOnly] as const,
    enabled,
    placeholderData: keepPreviousData,
    queryFn: () => {
      const p = new URLSearchParams();
      if (q.trim()) p.set("q", q.trim());
      if (staffOnly) p.set("staff", "1");
      return api.get<{ members: StaffMember[] }>(`/admin/members?${p}`);
    },
  });
}

export function useSetRole() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, role }: { id: string; role: MemberRole }) => api.patch<StaffMember>(`/admin/members/${id}`, { role }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-members"] }),
  });
}
