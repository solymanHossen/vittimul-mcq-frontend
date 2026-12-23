import { beforeEach, describe, expect, it } from "vitest"
import { NextRequest } from "next/server"
import { POST as loginPost } from "@/app/api/v1/auth/login/route"
import {
  POST as adminExamsPost,
  PATCH as adminExamsPatch,
} from "@/app/api/v1/admin/exams/route"
import {
  POST as adminCurriculumPost,
  DELETE as adminCurriculumDelete,
} from "@/app/api/v1/admin/curriculum/route"
import { GET as videoGateGet } from "@/app/api/v1/exams/[examId]/video-gate/route"
import { POST as startAttemptPost } from "@/app/api/v1/exams/[examId]/attempts/route"
import { POST as recordVideoProgressPost } from "@/app/api/v1/videos/[videoId]/progress/route"
import { db } from "@/lib/server/db"
import { resetPlatformState } from "@/lib/server/platform-store"
import { resetPlanState } from "@/lib/server/plan-service"
import { resetRateLimiter } from "@/lib/server/rate-limit"

function req(
  url: string,
  options: { method?: string; token?: string; body?: unknown } = {}
) {
  const { method = "GET", token, body } = options
  const headers: Record<string, string> = {}
  if (token) headers["Authorization"] = `Bearer ${token}`
  if (body !== undefined) headers["Content-Type"] = "application/json"
  return new NextRequest(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
}

async function loginAs(email: string, password: string) {
  const res = await loginPost(
    req("http://localhost:3006/api/v1/auth/login", {
      method: "POST",
      body: { email, password },
    })
  )
  const json = (await res.json()) as {
    data: { accessToken: string; user: { id: string } }
  }
  return {
    token: json.data.accessToken,
    userId: json.data.user.id,
  }
}

describe("YouTube Watch-Before-Exam MCQ Gate System", () => {
  let studentToken: string
  let adminToken: string

  beforeEach(async () => {
    resetRateLimiter()
    await db.reset({ seed: true })
    resetPlatformState()
    resetPlanState()

    studentToken = (await loginAs("student@vittimul.com", "Student123!")).token
    adminToken = (await loginAs("admin@vittimul.com", "Admin123!")).token
  })

  it("enforces YouTube watch threshold server-side before unlocking MCQ attempt and supports admin video management", async () => {
    // 1. Admin creates a YouTube lesson under Curriculum
    const createVidRes = await adminCurriculumPost(
      req("http://localhost:3006/api/v1/admin/curriculum", {
        method: "POST",
        token: adminToken,
        body: {
          entity: "VIDEO",
          youtubeUrl: "https://youtu.be/aqz-KE-bpKQ",
          title: "Constitution Overview Class",
          durationSec: 100,
        },
      })
    )
    expect(createVidRes.status).toBe(201)
    const createdVidJson = (await createVidRes.json()) as {
      data: { video: { id: string; youtubeVideoId: string } }
    }
    expect(createdVidJson.data.video.youtubeVideoId).toBe("aqz-KE-bpKQ")

    // 2. Admin creates an Exam gated by a YouTube lesson (80% required)
    const createExamRes = await adminExamsPost(
      req("http://localhost:3006/api/v1/admin/exams", {
        method: "POST",
        token: adminToken,
        body: {
          title: "BCS Constitution Video + MCQ Test",
          type: "PRACTICE",
          categoryId: "BCS",
          durationMin: 15,
          marksPerCorrectCenti: 100,
          negativeMarkCenti: 25,
          youtubeUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
          videoTitle: "Constitution Full Lecture",
          videoDurationSec: 100,
          requireVideoBeforeExam: true,
          minVideoWatchPercent: 80,
        },
      })
    )
    expect(createExamRes.status).toBe(201)
    const examJson = (await createExamRes.json()) as {
      data: {
        exam: {
          id: string
          videoLessonId: string
          requireVideoBeforeExam: boolean
          minVideoWatchPercent: number
        }
      }
    }
    const examId = examJson.data.exam.id
    const videoId = examJson.data.exam.videoLessonId
    expect(examJson.data.exam.requireVideoBeforeExam).toBe(true)
    expect(examJson.data.exam.minVideoWatchPercent).toBe(80)

    // 3. Student checks video-gate status -> locked (0% / 80%)
    const gateBeforeRes = await videoGateGet(
      req(`http://localhost:3006/api/v1/exams/${examId}/video-gate`, {
        token: studentToken,
      }),
      { params: Promise.resolve({ examId }) }
    )
    expect(gateBeforeRes.status).toBe(200)
    const gateBefore = (await gateBeforeRes.json()) as {
      data: { gate: { canStartExam: boolean; requireVideoBeforeExam: boolean } }
    }
    expect(gateBefore.data.gate.canStartExam).toBe(false)

    // 4. Attempting to start exam without watching is blocked with 403 VIDEO_PREREQUISITE_REQUIRED
    const blockedRes = await startAttemptPost(
      req(`http://localhost:3006/api/v1/exams/${examId}/attempts`, {
        method: "POST",
        token: studentToken,
      }),
      { params: Promise.resolve({ examId }) }
    )
    expect(blockedRes.status).toBe(403)
    const blockedJson = (await blockedRes.json()) as { code: string }
    expect(blockedJson.code).toBe("VIDEO_PREREQUISITE_REQUIRED")

    // 5. Huge skip-cheat delta (>60s) is rejected by validator
    const cheatRes = await recordVideoProgressPost(
      req(`http://localhost:3006/api/v1/videos/${videoId}/progress`, {
        method: "POST",
        token: studentToken,
        body: {
          watchedDeltaSec: 500,
          currentTimeSec: 99,
          durationSec: 100,
        },
      }),
      { params: Promise.resolve({ videoId }) }
    )
    expect(cheatRes.status).toBe(400)

    // 6. Student watches honestly in heartbeats: 30s + 30s + 25s = 85%
    for (const [delta, pos] of [
      [30, 30],
      [30, 60],
      [25, 85],
    ] as const) {
      const hbRes = await recordVideoProgressPost(
        req(`http://localhost:3006/api/v1/videos/${videoId}/progress`, {
          method: "POST",
          token: studentToken,
          body: {
            watchedDeltaSec: delta,
            currentTimeSec: pos,
            durationSec: 100,
          },
        }),
        { params: Promise.resolve({ videoId }) }
      )
      expect(hbRes.status).toBe(200)
    }

    // 7. Gate is now unlocked (85% >= 80%) and MCQ attempt starts cleanly
    const gateAfterRes = await videoGateGet(
      req(`http://localhost:3006/api/v1/exams/${examId}/video-gate`, {
        token: studentToken,
      }),
      { params: Promise.resolve({ examId }) }
    )
    const gateAfter = (await gateAfterRes.json()) as {
      data: {
        gate: { canStartExam: boolean; progress: { watchPercent: number } }
      }
    }
    expect(gateAfter.data.gate.canStartExam).toBe(true)
    expect(gateAfter.data.gate.progress.watchPercent).toBeGreaterThanOrEqual(80)

    const unlockedRes = await startAttemptPost(
      req(`http://localhost:3006/api/v1/exams/${examId}/attempts`, {
        method: "POST",
        token: studentToken,
      }),
      { params: Promise.resolve({ examId }) }
    )
    expect(unlockedRes.status).toBe(201)

    // 8. Admin can remove the video gate from the exam & delete curriculum video
    const removeGateRes = await adminExamsPatch(
      req("http://localhost:3006/api/v1/admin/exams", {
        method: "PATCH",
        token: adminToken,
        body: { id: examId, removeVideo: true },
      })
    )
    expect(removeGateRes.status).toBe(200)

    const delVidRes = await adminCurriculumDelete(
      req(
        `http://localhost:3006/api/v1/admin/curriculum?entity=VIDEO&id=${createdVidJson.data.video.id}`,
        {
          method: "DELETE",
          token: adminToken,
        }
      )
    )
    expect(delVidRes.status).toBe(200)
  })
})
