/**
 * Likes and comments. Authorization lives here, in front of Directus:
 *  - only a pick the viewer may see has likes and comments visible to them;
 *  - only signed-in members may like or comment, and only on a published pick;
 *  - a comment may be deleted by its author, the pick's owner, or an admin.
 * While the migration that adds the collections is pending, reads say `available: false`
 * and writes answer 503 instead of failing inside Directus.
 */
import { ANON_PREVIEW_LIMIT } from "../../shared/preview.js";
import type { CommentCreateInput } from "../../shared/schemas.js";
import type { Comment, DiscoverResponse, FavoritesResponse, LikeResponse, PickSocial } from "../../shared/types.js";
import { isPickKind, type PickKind } from "../../shared/enums.js";
import { COLLECTIONS, type CommentRow, type MemberRow, type PickRow, type Storage } from "../storage.js";
import { badRequest, forbidden, notFound, unavailable } from "./errors.js";
import { canViewPick, isOwner, type Viewer } from "./permissions.js";
import { FEED_PAGE_SIZE, toPickDto } from "./picks.js";

/** At most this many favorites are listed. */
/** The most likes a member's favorites page looks back over (ids only; picks are read a page at a time). */
export const MAX_FAVORITES = 2000;

export function canInteract(viewer: Viewer, pick: Pick<PickRow, "status">): boolean {
  return !!viewer && pick.status === "published";
}

export function canDeleteComment(viewer: Viewer, comment: Pick<CommentRow, "member">, pick: Pick<PickRow, "member">): boolean {
  if (!viewer) return false;
  return comment.member?.id === viewer.id || isOwner(viewer, pick) || viewer.is_admin === true;
}

export function toCommentDto(row: CommentRow, viewer: Viewer, pick: Pick<PickRow, "member">): Comment {
  return {
    id: row.id,
    body: row.body,
    date_created: row.date_created,
    member: {
      id: row.member.id,
      username: row.member.username,
      display_name: row.member.display_name ?? null,
      avatar_url: row.member.avatar_url ?? null,
    },
    can_delete: canDeleteComment(viewer, row, pick),
  };
}

/** How many candidates discover mode reads, and how many it hands out at once. */
export const DISCOVER_SCAN = 300;
export const DISCOVER_BATCH = 200;
/** How many of the viewer's likes are checked; older likes than this may reappear. */
export const DISCOVER_LIKES_CHECKED = 2000;

export function createSocialService(storage: Storage) {
  async function available(): Promise<boolean> {
    const [likes, comments] = await Promise.all([
      storage.hasCollection(COLLECTIONS.likes),
      storage.hasCollection(COLLECTIONS.comments),
    ]);
    return likes && comments;
  }

  async function requireAvailable() {
    if (!(await available())) throw unavailable("Likes and comments are being set up — try again in a few minutes");
  }

  async function loadVisible(viewer: Viewer, pickId: string): Promise<PickRow> {
    const pick = await storage.getPick(pickId);
    if (!pick || !canViewPick(viewer, pick)) throw notFound("Thing not found");
    return pick;
  }

  async function loadInteractable(viewer: MemberRow, pickId: string): Promise<PickRow> {
    const pick = await loadVisible(viewer, pickId);
    if (!canInteract(viewer, pick)) throw forbidden("Drafts can't be liked or commented on");
    return pick;
  }

  const dislikesOn = () => storage.hasCollection(COLLECTIONS.dislikes);

  /**
   * The likes after a change, also stored on the pick so the feed can sort by them. Storing the
   * count is best effort: the like itself is what matters, and the backfill repairs any drift.
   */
  async function counted(pickId: string, viewer: Viewer): Promise<LikeResponse> {
    const state = await likeState(pickId, viewer);
    await storage.setLikeCount(pickId, state.likes).catch(() => undefined);
    return state;
  }

  async function likeState(pickId: string, viewer: Viewer): Promise<LikeResponse> {
    const [likes, dislikes] = await Promise.all([
      storage.listLikes(pickId),
      dislikesOn().then((on) => (on ? storage.listDislikes(pickId) : [])),
    ]);
    // Count members, not rows: even if a duplicate slipped in, one member is one like.
    const likers = new Set(likes.map((l) => l.member));
    // Should a member somehow hold both, the like wins: they can't count on both sides.
    const dislikers = new Set(dislikes.map((d) => d.member).filter((m) => !likers.has(m)));
    return {
      likes: likers.size,
      liked: !!viewer && likers.has(viewer.id),
      dislikes: dislikers.size,
      disliked: !!viewer && dislikers.has(viewer.id),
    };
  }

  return {
    /** The member's liked picks that they can still see, most recently liked first. */
    async favorites(viewer: MemberRow, page = 1): Promise<FavoritesResponse> {
      if (!(await storage.hasCollection(COLLECTIONS.likes))) return { available: false, picks: [], page, hasMore: false, total: 0 };
      const all = [...new Set(await storage.listLikedPickIds(viewer.id, MAX_FAVORITES))];
      const ids = all.slice((page - 1) * FEED_PAGE_SIZE, page * FEED_PAGE_SIZE);
      const more = { page, hasMore: all.length > page * FEED_PAGE_SIZE, total: all.length };
      if (!ids.length) return { available: true, picks: [], ...more };
      const rows = await storage.listPicks({ ids, limit: ids.length });
      const byId = new Map(rows.filter((r) => canViewPick(viewer, r)).map((r) => [r.id, r]));
      const picks = ids.flatMap((id) => {
        const row = byId.get(id);
        return row ? [toPickDto(row)] : [];
      });
      return { available: true, picks, ...more };
    },

    /**
     * Discover mode: published picks by other members that the viewer hasn't liked, newest
     * first. Skips are kept on the device (client/src/lib/discover.ts), not here.
     */
    async discover(viewer: MemberRow, kind?: PickKind): Promise<DiscoverResponse> {
      if (!(await storage.hasCollection(COLLECTIONS.likes))) return { available: false, picks: [] };
      const [rows, liked] = await Promise.all([
        storage.listPicks({ kind, notMemberId: viewer.id, status: "published", limit: DISCOVER_SCAN }),
        storage.listLikedPickIds(viewer.id, DISCOVER_LIKES_CHECKED),
      ]);
      const likedIds = new Set(liked);
      const picks = rows
        .filter((r) => isPickKind(r.kind) && !likedIds.has(r.id))
        .slice(0, DISCOVER_BATCH)
        .map(toPickDto);
      return { available: true, picks };
    },

    /** Signed out: the first published cards, best first, and how many there are in all. Nothing to like. */
    async discoverPreview(kind?: PickKind): Promise<DiscoverResponse> {
      const query = { kind, status: "published" as const };
      const [rows, total] = await Promise.all([storage.listPicks({ ...query, order: "best", limit: ANON_PREVIEW_LIMIT }), storage.countPicks(query)]);
      return { available: true, preview: true, total, picks: rows.filter((r) => isPickKind(r.kind)).map(toPickDto) };
    },

    async get(viewer: Viewer, pickId: string): Promise<PickSocial> {
      const pick = await loadVisible(viewer, pickId);
      const can_interact = canInteract(viewer, pick);
      if (!(await available()))
        return { available: false, likes: 0, liked: false, dislikes: 0, disliked: false, dislikes_available: false, can_interact: false, comments: [] };
      const [likes, comments, dislikes_available] = await Promise.all([likeState(pick.id, viewer), storage.listComments(pick.id), dislikesOn()]);
      return { available: true, ...likes, dislikes_available, can_interact, comments: comments.map((c) => toCommentDto(c, viewer, pick)) };
    },

    async like(viewer: MemberRow, pickId: string): Promise<LikeResponse> {
      await requireAvailable();
      const pick = await loadInteractable(viewer, pickId);
      await storage.createLike(pick.id, viewer.id);
      // Liking takes back a dislike.
      if (await dislikesOn()) await storage.deleteDislike(pick.id, viewer.id);
      return counted(pick.id, viewer);
    },

    async dislike(viewer: MemberRow, pickId: string): Promise<LikeResponse> {
      await requireAvailable();
      if (!(await dislikesOn())) throw unavailable("Dislikes are being set up — try again in a few minutes");
      const pick = await loadInteractable(viewer, pickId);
      await storage.createDislike(pick.id, viewer.id);
      // Disliking takes back a like (and with it, the favorite).
      await storage.deleteLike(pick.id, viewer.id);
      return counted(pick.id, viewer);
    },

    async undislike(viewer: MemberRow, pickId: string): Promise<LikeResponse> {
      await requireAvailable();
      if (!(await dislikesOn())) throw unavailable("Dislikes are being set up — try again in a few minutes");
      const pick = await loadVisible(viewer, pickId);
      await storage.deleteDislike(pick.id, viewer.id);
      return likeState(pick.id, viewer);
    },

    async unlike(viewer: MemberRow, pickId: string): Promise<LikeResponse> {
      await requireAvailable();
      const pick = await loadVisible(viewer, pickId);
      await storage.deleteLike(pick.id, viewer.id);
      return counted(pick.id, viewer);
    },

    async comment(viewer: MemberRow, pickId: string, input: CommentCreateInput): Promise<Comment> {
      await requireAvailable();
      const pick = await loadInteractable(viewer, pickId);
      if (!input.body) throw badRequest("Write something first");
      const row = await storage.createComment({ pick: pick.id, member: viewer.id, body: input.body });
      return toCommentDto(row, viewer, pick);
    },

    async deleteComment(viewer: MemberRow, commentId: string): Promise<void> {
      await requireAvailable();
      const comment = await storage.getComment(commentId);
      if (!comment) throw notFound("Comment not found");
      const pick = await storage.getPick(comment.pick);
      if (!pick || !canViewPick(viewer, pick)) throw notFound("Comment not found");
      if (!canDeleteComment(viewer, comment, pick)) throw forbidden("Only its author or the thing's owner can delete this");
      await storage.deleteComment(comment.id);
    },
  };
}
