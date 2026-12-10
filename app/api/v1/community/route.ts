import { randomUUID } from "node:crypto"
import type { NextRequest } from "next/server"
import { z } from "zod"
import { authenticateRequest } from "@/lib/server/auth-service"
import { getHubState, getUserFollows } from "@/lib/server/hub-store"
import {
  apiError,
  apiSuccess,
  apiValidationError,
  parseJsonBody,
} from "@/lib/server/response"

const communityActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_POST"),
    content: z.string().trim().min(3, "Post cannot be empty").max(1500),
    tags: z.array(z.string().trim().min(1).max(30)).max(5).default([]),
  }),
  z.object({
    action: z.literal("CREATE_REEL"),
    subject: z.string().trim().min(2).max(40),
    title: z.string().trim().min(3).max(80),
    tip: z.string().trim().min(5).max(400),
  }),
  z.object({
    action: z.literal("TOGGLE_LIKE"),
    postId: z.string().min(1),
  }),
  z.object({
    action: z.literal("TOGGLE_BOOKMARK"),
    postId: z.string().min(1),
  }),
  z.object({
    action: z.literal("ADD_COMMENT"),
    postId: z.string().min(1),
    content: z.string().trim().min(2).max(500),
  }),
  z.object({
    action: z.literal("TOGGLE_FOLLOW"),
    targetUserId: z.string().min(1),
  }),
])

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const hub = getHubState()
  const tag = (request.nextUrl.searchParams.get("tag") ?? "")
    .trim()
    .toLowerCase()
    .replace(/^#/, "")
  const followingIds = getUserFollows(auth.user.id)

  const posts = tag
    ? hub.communityPosts.filter((p) =>
        p.tags.some((t) => t.toLowerCase() === tag)
      )
    : hub.communityPosts

  const tagCounts = new Map<string, number>()
  for (const post of hub.communityPosts) {
    for (const t of post.tags) {
      const norm = t.toLowerCase()
      tagCounts.set(norm, (tagCounts.get(norm) ?? 0) + 1)
    }
  }
  const trendingTags = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name]) => name)

  return apiSuccess(
    {
      posts,
      reels: hub.studyReels,
      trendingTags:
        trendingTags.length > 0
          ? trendingTags
          : ["vittimul", "bcs", "notes", "english"],
      risingStars: hub.risingStars,
      followingIds,
      followersCount: 12,
      followingCount: followingIds.length,
    },
    "Community feed retrieved."
  )
}

export async function POST(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const body = await parseJsonBody(request)
  if (!body.ok) {
    return apiError("Invalid JSON request body", 400, "INVALID_JSON")
  }

  const parsed = communityActionSchema.safeParse(body.data)
  if (!parsed.success) {
    return apiValidationError(parsed.error)
  }

  const hub = getHubState()
  const authorName = auth.user.name || auth.user.email.split("@")[0] || "Aspirant"
  const authorHandle = `@${authorName.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 14) || "user"}`

  if (parsed.data.action === "CREATE_POST") {
    const cleanTags = parsed.data.tags
      .map((t) => t.toLowerCase().replace(/^#/, ""))
      .filter(Boolean)
    const post = {
      id: `post_${randomUUID().slice(0, 10)}`,
      authorId: auth.user.id,
      authorName,
      authorHandle,
      authorBadge: auth.user.role === "ADMIN" ? "Mentor" : "Aspirant",
      content: parsed.data.content,
      tags: cleanTags.length > 0 ? cleanTags : ["vittimul", "notes"],
      likedBy: [],
      bookmarkedBy: [],
      comments: [],
      createdAtMs: Date.now(),
    }
    hub.communityPosts.unshift(post)
    hub.xpBonusByUser[auth.user.id] = (hub.xpBonusByUser[auth.user.id] ?? 0) + 5
    return apiSuccess({ post }, "Post published.", 201)
  }

  if (parsed.data.action === "CREATE_REEL") {
    const reel = {
      id: `reel_${randomUUID().slice(0, 10)}`,
      authorName,
      subject: parsed.data.subject,
      title: parsed.data.title,
      tip: parsed.data.tip,
      durationLabel: "30s read",
      views: 1,
      createdAtMs: Date.now(),
    }
    hub.studyReels.unshift(reel)
    hub.xpBonusByUser[auth.user.id] = (hub.xpBonusByUser[auth.user.id] ?? 0) + 8
    return apiSuccess({ reel }, "Study reel shared.", 201)
  }

  if (parsed.data.action === "TOGGLE_FOLLOW") {
    const following = getUserFollows(auth.user.id)
    const idx = following.indexOf(parsed.data.targetUserId)
    if (idx >= 0) {
      following.splice(idx, 1)
    } else {
      following.push(parsed.data.targetUserId)
    }
    return apiSuccess(
      {
        followingIds: [...following],
        followingCount: following.length,
      },
      "Follow state updated."
    )
  }

  const targetPostId = parsed.data.postId
  const post = hub.communityPosts.find((p) => p.id === targetPostId)
  if (!post) {
    return apiError("Post not found.", 404, "POST_NOT_FOUND")
  }

  if (parsed.data.action === "TOGGLE_LIKE") {
    const idx = post.likedBy.indexOf(auth.user.id)
    if (idx >= 0) post.likedBy.splice(idx, 1)
    else post.likedBy.push(auth.user.id)
    return apiSuccess({ post }, "Like updated.")
  }

  if (parsed.data.action === "TOGGLE_BOOKMARK") {
    const idx = post.bookmarkedBy.indexOf(auth.user.id)
    if (idx >= 0) post.bookmarkedBy.splice(idx, 1)
    else post.bookmarkedBy.push(auth.user.id)
    return apiSuccess({ post }, "Bookmark updated.")
  }

  post.comments.push({
    id: `cmt_${randomUUID().slice(0, 10)}`,
    authorId: auth.user.id,
    authorName,
    content: parsed.data.content,
    createdAtMs: Date.now(),
  })
  return apiSuccess({ post }, "Comment added.", 201)
}
