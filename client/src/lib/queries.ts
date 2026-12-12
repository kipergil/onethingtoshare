import type { ShareDraft, ShareDraftRequest } from "@shared/share";
import { keepPreviousData, useMutation, useQuery, useQueryClient, useInfiniteQuery } from "@tanstack/react-query";
import type { PickKind } from "@shared/enums";
import type { PickCreateInput, PickUpdateInput, ProfileUpdateInput } from "@shared/schemas";
import type { FeedResponse, LinkPreview, Me, MeResponse, Pick, ProfileResponse, UploadedImage } from "@shared/types";
import { useApi } from "./api";

export const keys = {
  feed: (kind?: PickKind) => ["feed", kind ?? "all"] as const,
  profile: (username: string) => ["profile", username] as const,
  me: ["me"] as const,
  myPicks: ["me", "picks"] as const,
  pick: (id: string) => ["pick", id] as const,
};

export function useFeed(kind?: PickKind) {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: keys.feed(kind),
    initialPageParam: 1,
    queryFn: ({ pageParam }) => api.get<FeedResponse>(`/feed?page=${pageParam}${kind ? `&kind=${kind}` : ""}`),
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    placeholderData: keepPreviousData,
  });
}

export function useProfile(username: string) {
  const api = useApi();
  return useQuery({ queryKey: keys.profile(username), queryFn: () => api.get<ProfileResponse>(`/members/${encodeURIComponent(username)}`) });
}

export function useMe(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: keys.me, queryFn: () => api.get<MeResponse>("/me"), enabled, staleTime: 30_000 });
}

export function useMyPicks(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: keys.myPicks, queryFn: () => api.get<Pick[]>("/me/picks"), enabled });
}

export function usePick(id: string | undefined) {
  const api = useApi();
  return useQuery({ queryKey: keys.pick(id ?? ""), queryFn: () => api.get<Pick>(`/picks/${id}`), enabled: !!id });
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

export function useCreatePick() {
  const api = useApi();
  const invalidate = useInvalidatePicks();
  return useMutation({ mutationFn: (input: PickCreateInput) => api.post<Pick>("/picks", input), onSuccess: invalidate });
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
