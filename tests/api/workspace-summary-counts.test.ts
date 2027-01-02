import { beforeEach, describe, expect, it } from "vitest"
import { NextRequest } from "next/server"
import { POST as loginPost } from "@/app/api/v1/auth/login/route"
import { GET as getSummary } from "@/app/api/v1/workspace/summary/route"
import { GET as getExams } from "@/app/api/v1/exams/route"
import { GET as getRoutine } from "@/app/api/v1/routine/route"
import { db } from "@/lib/server/db"
import {
  getPlatformState,
  resetPlatformState,
} from "@/lib/server/platform-store"
import { pushUserNotification } from "@/lib/server/hub-store"
import { resetEcosystemMemoryStore } from "@/lib/server/ecosystem-service"
import { resetRateLimiter } from "@/lib/server/rate-limit"

async function loginStudent() {
  const res = await loginPost(
    new NextRequest("http://localhost:3006/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "student@vittimul.com",
        password: "Student123!",
      }),
    })
  )
  const json = await res.json()
  return {
    token: json.data.accessToken as string,
    userId: json.data.user.id as string,
  }
}

function authedGet(url: string, token: string) {
  return new NextRequest(url, {
    method: "GET",
    headers: { authorization: `Bearer ${token}` },
  })
}

describe("Workspace summary & live exam badge counts consistency", () => {
  let token = ""
  let userId = ""

  beforeEach(async () => {
    resetRateLimiter()
    await db.reset({ seed: true })
    resetPlatformState()
    resetEcosystemMemoryStore()
    const auth = await loginStudent()
    token = auth.token
    userId = auth.userId
  })

  it("keeps sidebar liveExamCount, dashboard liveExamCount, catalog live count, and routine agenda strictly synchronized while excluding ended, upcoming, and other users' private exams", async () => {
    const state = getPlatformState()
    const now = Date.now()

    // Inject 1 ended live exam, 1 upcoming live exam, and 1 other user's private live exam
    state.exams.push(
      {
        id: "exam_ended_demo",
        title: "Ended Live Exam",
        type: "LIVE_MODEL_TEST",
        targetTrack: "BCS",
        categoryCode: "BCS",
        categoryName: "BCS",
        visibility: "PUBLIC",
        status: "PUBLISHED",
        latestVersion: 1,
        durationMin: 20,
        marksPerCorrectCenti: 100,
        negativeMarkCenti: 25,
        shuffleQuestions: true,
        shuffleOptions: true,
        startsAtMs: now - 3 * 24 * 60 * 60 * 1000,
        endsAtMs: now - 24 * 60 * 60 * 1000,
        questionIds: [],
      },
      {
        id: "exam_upcoming_demo",
        title: "Upcoming Live Exam",
        type: "LIVE_MODEL_TEST",
        targetTrack: "BANK",
        categoryCode: "BANK",
        categoryName: "Bank",
        visibility: "PUBLIC",
        status: "PUBLISHED",
        latestVersion: 1,
        durationMin: 30,
        marksPerCorrectCenti: 100,
        negativeMarkCenti: 25,
        shuffleQuestions: true,
        shuffleOptions: true,
        startsAtMs: now + 24 * 60 * 60 * 1000,
        endsAtMs: now + 48 * 60 * 60 * 1000,
        questionIds: [],
      },
      {
        id: "exam_private_other",
        title: "Private Other User Live Exam",
        type: "LIVE_MODEL_TEST",
        targetTrack: "BCS",
        categoryCode: "BCS",
        categoryName: "BCS",
        visibility: "PRIVATE",
        ownerId: "someone_else",
        status: "PUBLISHED",
        latestVersion: 1,
        durationMin: 15,
        marksPerCorrectCenti: 100,
        negativeMarkCenti: 25,
        shuffleQuestions: true,
        shuffleOptions: true,
        questionIds: [],
      }
    )

    const [shellRes, summaryRes, liveCatalogRes, routineRes] =
      await Promise.all([
        getSummary(
          authedGet("http://localhost/api/v1/workspace/summary?shell=true", token)
        ),
        getSummary(
          authedGet("http://localhost/api/v1/workspace/summary", token)
        ),
        getExams(authedGet("http://localhost/api/v1/exams?tab=LIVE", token)),
        getRoutine(authedGet("http://localhost/api/v1/routine", token)),
      ])

    expect(shellRes.status).toBe(200)
    expect(summaryRes.status).toBe(200)
    expect(liveCatalogRes.status).toBe(200)
    expect(routineRes.status).toBe(200)

    const shellJson = await shellRes.json()
    const summaryJson = await summaryRes.json()
    const catalogJson = await liveCatalogRes.json()
    const routineJson = await routineRes.json()

    const liveIds = (catalogJson.data.exams as Array<{ id: string }>).map(
      (e) => e.id
    )
    expect(liveIds).not.toContain("exam_ended_demo")
    expect(liveIds).not.toContain("exam_upcoming_demo")
    expect(liveIds).not.toContain("exam_private_other")

    expect(shellJson.data.liveExamCount).toBe(catalogJson.data.counts.live)
    expect(summaryJson.data.liveExamCount).toBe(catalogJson.data.counts.live)
    expect(routineJson.data.todayAgenda.totalLiveExams).toBe(
      catalogJson.data.counts.live
    )
  })

  it("reports true unreadNotificationCount beyond 25 notifications", async () => {
    for (let i = 0; i < 30; i++) {
      pushUserNotification(userId, {
        title: `Notice ${i}`,
        body: `Message ${i}`,
        type: "SYSTEM",
        href: "/notifications",
      })
    }

    const shellRes = await getSummary(
      authedGet("http://localhost/api/v1/workspace/summary?shell=true", token)
    )
    const shellJson = await shellRes.json()
    expect(shellJson.data.unreadNotificationCount).toBeGreaterThanOrEqual(30)
  })
})
