import { beforeEach, describe, expect, it } from "vitest"
import { NextRequest } from "next/server"
import { db } from "@/lib/server/db"
import { getHubState, pushUserNotification } from "@/lib/server/hub-store"
import { signAccessToken } from "@/lib/server/jwt"
import {
  formatNotificationRelativeTime,
  formatUnreadBadge,
  getNotificationCategory,
  groupNotificationsByDay,
  parseNotificationBigIntId,
  sanitizeNotificationHref,
} from "@/lib/notifications"
import {
  DELETE as notificationsDelete,
  GET as notificationsGet,
  POST as notificationsPost,
} from "@/app/api/v1/notifications/route"
import {
  DELETE as notificationItemDelete,
  PATCH as notificationItemPatch,
} from "@/app/api/v1/notifications/[id]/route"

const BASE = "http://localhost:3006"

describe("Modern Notification System (helpers + API)", () => {
  let token = ""
  let userId = ""

  beforeEach(async () => {
    await db.reset({ seed: true })
    getHubState().notificationsByUser = {}
    const user = await db.users.findByEmail("student@vittimul.com")
    expect(user).not.toBeNull()
    userId = user!.id
    token = await signAccessToken({
      userId: user!.id,
      email: user!.email,
      name: user!.name,
      role: user!.role,
      isActive: user!.isActive,
      emailVerified: user!.emailVerified,
      tokenVersion: user!.tokenVersion,
    })
  })

  it("sanitizes hrefs, parses BigInt IDs strictly, formats badges and relative times", () => {
    expect(sanitizeNotificationHref("/exams/abc")).toBe("/exams/abc")
    expect(sanitizeNotificationHref("javascript:alert(1)")).toBe("/dashboard")
    expect(sanitizeNotificationHref("//evil.com/phish")).toBe("/dashboard")
    expect(sanitizeNotificationHref("https://evil.com")).toBe("/dashboard")
    expect(sanitizeNotificationHref("/safe\\path")).toBe("/dashboard")

    expect(parseNotificationBigIntId("42")).toBe(BigInt(42))
    expect(parseNotificationBigIntId("0")).toBeNull()
    expect(parseNotificationBigIntId("-5")).toBeNull()
    expect(parseNotificationBigIntId("abc")).toBeNull()

    expect(formatUnreadBadge(0)).toBe("")
    expect(formatUnreadBadge(7)).toBe("7")
    expect(formatUnreadBadge(150)).toBe("99+")

    expect(getNotificationCategory("LIVE_EXAM")).toBe("EXAMS")
    expect(getNotificationCategory("REVIEW_DUE")).toBe("STUDY")
    expect(getNotificationCategory("BATTLE_RESULT")).toBe("SOCIAL")
    expect(getNotificationCategory("PAYMENT")).toBe("SYSTEM")

    const now = new Date("2026-12-31T12:00:00Z").getTime()
    expect(formatNotificationRelativeTime(now - 20_000, now)).toBe("Just now")
    expect(formatNotificationRelativeTime(now - 10 * 60_000, now)).toBe(
      "10m ago"
    )
    expect(formatNotificationRelativeTime(now - 3 * 3600_000, now)).toBe(
      "3h ago"
    )

    const grouped = groupNotificationsByDay(
      [
        {
          id: "1",
          type: "LIVE_EXAM",
          category: "EXAMS",
          title: "Today item",
          body: "b",
          href: "/exams",
          read: false,
          readAtMs: null,
          createdAtMs: now - 3600_000,
        },
        {
          id: "2",
          type: "REVIEW_DUE",
          category: "STUDY",
          title: "Earlier item",
          body: "b",
          href: "/practice",
          read: true,
          readAtMs: now,
          createdAtMs: now - 4 * 86_400_000,
        },
      ],
      now
    )
    expect(grouped.map((g) => g.label)).toEqual(["Today", "Earlier"])
  })

  it("supports lightweight summary polling with ETag + 304 Not Modified", async () => {
    const firstRes = await notificationsGet(
      new NextRequest(`${BASE}/api/v1/notifications?summary=1`, {
        headers: { Authorization: `Bearer ${token}` },
      })
    )
    expect(firstRes.status).toBe(200)
    const etag = firstRes.headers.get("etag")
    expect(etag).toBeTruthy()
    const firstJson = await firstRes.json()
    expect(firstJson.data.unreadCount).toBe(2)

    const secondRes = await notificationsGet(
      new NextRequest(`${BASE}/api/v1/notifications?summary=1`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "If-None-Match": etag!,
        },
      })
    )
    expect(secondRes.status).toBe(304)
  })

  it("filters by unread/category, paginates with cursor, toggles read, deletes, and clears read", async () => {
    pushUserNotification(userId, {
      type: "PAYMENT",
      title: "Pro Plan Activated",
      body: "Welcome to Pro.",
      href: "/plans",
    })

    const examsRes = await notificationsGet(
      new NextRequest(
        `${BASE}/api/v1/notifications?filter=UNREAD&category=EXAMS`,
        { headers: { Authorization: `Bearer ${token}` } }
      )
    )
    expect(examsRes.status).toBe(200)
    const examsData = (await examsRes.json()).data
    expect(examsData.notifications).toHaveLength(1)
    expect(examsData.notifications[0].category).toBe("EXAMS")

    const page1 = await notificationsGet(
      new NextRequest(`${BASE}/api/v1/notifications?limit=2`, {
        headers: { Authorization: `Bearer ${token}` },
      })
    )
    const p1 = (await page1.json()).data
    expect(p1.notifications).toHaveLength(2)
    expect(p1.hasMore).toBe(true)
    expect(p1.nextCursor).toBeTruthy()

    const page2 = await notificationsGet(
      new NextRequest(
        `${BASE}/api/v1/notifications?limit=2&cursor=${p1.nextCursor}`,
        { headers: { Authorization: `Bearer ${token}` } }
      )
    )
    const p2 = (await page2.json()).data
    expect(p2.notifications.length).toBeGreaterThanOrEqual(1)

    // Toggle single item read -> unread
    const targetId = p1.notifications[0].id as string
    const markOne = await notificationItemPatch(
      new NextRequest(`${BASE}/api/v1/notifications/${targetId}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ read: true }),
      }),
      { params: Promise.resolve({ id: targetId }) }
    )
    expect(markOne.status).toBe(200)
    expect((await markOne.json()).data.notification.read).toBe(true)

    const unreadOne = await notificationItemPatch(
      new NextRequest(`${BASE}/api/v1/notifications/${targetId}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ read: false }),
      }),
      { params: Promise.resolve({ id: targetId }) }
    )
    expect(unreadOne.status).toBe(200)
    expect((await unreadOne.json()).data.notification.read).toBe(false)

    // Delete single item
    const delOne = await notificationItemDelete(
      new NextRequest(`${BASE}/api/v1/notifications/${targetId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      }),
      { params: Promise.resolve({ id: targetId }) }
    )
    expect(delOne.status).toBe(200)

    // Mark all read, then clear read
    const markAll = await notificationsPost(
      new NextRequest(`${BASE}/api/v1/notifications`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      })
    )
    expect((await markAll.json()).data.unreadCount).toBe(0)

    const cleared = await notificationsDelete(
      new NextRequest(`${BASE}/api/v1/notifications`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      })
    )
    expect(cleared.status).toBe(200)
    expect((await cleared.json()).data.removedCount).toBeGreaterThanOrEqual(1)
  })

  it("blocks unauthenticated access and isolates notifications between users", async () => {
    const unauth = await notificationsGet(
      new NextRequest(`${BASE}/api/v1/notifications`)
    )
    expect(unauth.status).toBe(401)

    const admin = await db.users.findByEmail("admin@vittimul.com")
    const adminToken = await signAccessToken({
      userId: admin!.id,
      email: admin!.email,
      name: admin!.name,
      role: admin!.role,
      isActive: admin!.isActive,
      emailVerified: admin!.emailVerified,
      tokenVersion: admin!.tokenVersion,
    })
    const created = pushUserNotification(admin!.id, {
      type: "SYSTEM",
      title: "Admin-only notice",
      body: "Secret",
      href: "/admin",
    })
    const crossRead = await notificationItemPatch(
      new NextRequest(`${BASE}/api/v1/notifications/${created.id}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ read: true }),
      }),
      { params: Promise.resolve({ id: created.id }) }
    )
    expect(crossRead.status).toBe(404)

    const crossDel = await notificationItemDelete(
      new NextRequest(`${BASE}/api/v1/notifications/${created.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      }),
      { params: Promise.resolve({ id: created.id }) }
    )
    expect(crossDel.status).toBe(404)

    // Admin can still read their own notification
    const ownRead = await notificationItemPatch(
      new NextRequest(`${BASE}/api/v1/notifications/${created.id}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ read: true }),
      }),
      { params: Promise.resolve({ id: created.id }) }
    )
    expect(ownRead.status).toBe(200)
  })
})
