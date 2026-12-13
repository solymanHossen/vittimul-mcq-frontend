import type { NextRequest } from "next/server"
import { z } from "zod"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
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

async function handleGetCommunity(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const tag =
    (request.nextUrl.searchParams.get("tag") ?? "")
      .trim()
      .toLowerCase()
      .replace(/^#/, "") || undefined

  const feed = await hubDb.community.getFeed(auth.user.id, tag)
  return apiSuccess(feed, "Community feed retrieved.")
}

async function handlePostCommunity(request: NextRequest) {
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

  if (parsed.data.action === "CREATE_POST") {
    const post = await hubDb.community.createPost(
      auth.user,
      parsed.data.content,
      parsed.data.tags
    )
    return apiSuccess({ post }, "Post published.", 201)
  }

  if (parsed.data.action === "CREATE_REEL") {
    const reel = await hubDb.community.createReel(auth.user, parsed.data)
    return apiSuccess({ reel }, "Study reel shared.", 201)
  }

  if (parsed.data.action === "TOGGLE_FOLLOW") {
    const follow = await hubDb.community.toggleFollow(
      auth.user.id,
      parsed.data.targetUserId
    )
    return apiSuccess(follow, "Follow state updated.")
  }

  const authorName =
    auth.user.name || auth.user.email.split("@")[0] || "Aspirant"
  const post = await hubDb.community.mutatePost(
    auth.user.id,
    authorName,
    parsed.data.action,
    parsed.data.postId,
    parsed.data.action === "ADD_COMMENT" ? parsed.data.content : undefined
  )
  if (!post) {
    return apiError("Post not found.", 404, "POST_NOT_FOUND")
  }

  return apiSuccess(
    { post },
    parsed.data.action === "ADD_COMMENT" ? "Comment added." : "Post updated.",
    parsed.data.action === "ADD_COMMENT" ? 201 : 200
  )
}

export const GET = withApiGuard(handleGetCommunity, {
  rateLimit: { scope: "community-read", ...RATE_LIMIT_POLICIES.read },
})

export const POST = withApiGuard(handlePostCommunity, {
  rateLimit: { scope: "community-write", ...RATE_LIMIT_POLICIES.mutation },
})
