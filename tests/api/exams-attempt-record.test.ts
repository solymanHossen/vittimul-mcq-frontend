import { beforeEach, describe, expect, it } from "vitest"
import { NextRequest } from "next/server"
import { POST as loginPost } from "@/app/api/v1/auth/login/route"
import {
  POST as adminExamsPost,
  PATCH as adminExamsPatch,
} from "@/app/api/v1/admin/exams/route"
import { GET as examsListGet } from "@/app/api/v1/exams/route"
import { POST as startAttemptPost } from "@/app/api/v1/exams/[examId]/attempts/route"
import { POST as submitAttemptPost } from "@/app/api/v1/attempts/[attemptId]/submit/route"
import { db } from "@/lib/server/db"
import { resetPlatformState } from "@/lib/server/platform-store"
import { resetPlanState } from "@/lib/server/plan-service"
import { resetRateLimiter } from "@/lib/server/rate-limit"

function req(
  url: string,
  options: {
    method?: string
    token?: string
    body?: unknown
    ip?: string
  } = {}
): NextRequest {
  const headers = new Headers()
  headers.set("x-forwarded-for", options.ip ?? "198.51.100.88")
  if (options.token) headers.set("authorization", `Bearer ${options.token}`)
  if (options.body !== undefined) {
    headers.set("content-type", "application/json")
  }
  return new NextRequest(url, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  })
}

async function loginAs(email: string, password: string): Promise<string> {
  const res = await loginPost(
    req("http://localhost:3006/api/v1/auth/login", {
      method: "POST",
      body: { email, password },
    })
  )
  const json = await res.json()
  expect(res.status).toBe(200)
  return json.data.accessToken as string
}

describe("GET /api/v1/exams userAttempt records & attemptStatus filtering", () => {
  beforeEach(async () => {
    resetRateLimiter()
    await db.reset({ seed: true })
    resetPlatformState()
    resetPlanState()
  })

  it("tracks in-progress, sealed submission (anti-leak), released score, and attemptStatus filter", async () => {
    const adminToken = await loginAs("admin@vittimul.com", "Admin123!")
    const studentToken = await loginAs("student@vittimul.com", "Student123!")

    // Create a windowed Live Model Test
    const futureCloseIso = new Date(
      Date.now() + 2 * 60 * 60 * 1000
    ).toISOString()
    const createRes = await adminExamsPost(
      req("http://localhost:3006/api/v1/admin/exams", {
        method: "POST",
        token: adminToken,
        body: {
          title: "49th BCS Live Record Verification",
          type: "LIVE_MODEL_TEST",
          categoryId: "BCS",
          durationMin: 20,
          marksPerCorrectCenti: 100,
          negativeMarkCenti: 25,
          endsAtIso: futureCloseIso,
        },
      })
    )
    expect(createRes.status).toBe(201)
    const exam = (await createRes.json()).data.exam

    // 1. Before starting: userAttempt is null and exam appears under UNATTEMPTED
    const unattemptedRes = await examsListGet(
      req(
        "http://localhost:3006/api/v1/exams?tab=LIVE&attemptStatus=UNATTEMPTED&pageSize=60",
        { token: studentToken }
      )
    )
    expect(unattemptedRes.status).toBe(200)
    const unattemptedData = (await unattemptedRes.json()).data
    const beforeExam = unattemptedData.exams.find(
      (e: { id: string }) => e.id === exam.id
    )
    expect(beforeExam).toBeDefined()
    expect(beforeExam.userAttempt).toBeNull()

    // 2. Start attempt -> catalog reports active inProgressAttemptId and lists under ATTEMPTED
    const startRes = await startAttemptPost(
      req(`http://localhost:3006/api/v1/exams/${exam.id}/attempts`, {
        method: "POST",
        token: studentToken,
      }),
      { params: Promise.resolve({ examId: exam.id }) }
    )
    expect(startRes.status).toBe(201)
    const startedAttempt = (await startRes.json()).data.attempt

    const inProgressListRes = await examsListGet(
      req(
        "http://localhost:3006/api/v1/exams?tab=LIVE&attemptStatus=ATTEMPTED&pageSize=60",
        { token: studentToken }
      )
    )
    const inProgressData = (await inProgressListRes.json()).data
    const inProgressExam = inProgressData.exams.find(
      (e: { id: string }) => e.id === exam.id
    )
    expect(inProgressExam).toBeDefined()
    expect(inProgressExam.userAttempt.inProgressAttemptId).toBe(
      startedAttempt.id
    )
    expect(inProgressExam.userAttempt.attemptCount).toBe(0)
    expect(inProgressData.counts.attempted).toBeGreaterThanOrEqual(1)

    // 3. Submit while live window is still open -> record exists, resultSealed=true, zero score leaked!
    const submitRes = await submitAttemptPost(
      req(
        `http://localhost:3006/api/v1/attempts/${startedAttempt.id}/submit`,
        {
          method: "POST",
          token: studentToken,
          body: {
            status: "SUBMITTED",
            tabSwitchCount: 0,
            answers: startedAttempt.questions.map(
              (q: { questionId: string }) => ({
                questionId: q.questionId,
                selectedOptionKey: "A",
                firstSelectedOptionKey: "A",
                eliminatedOptionKeys: [],
                confidence: "SURE",
                timeSpentSec: 5,
                changedCount: 0,
              })
            ),
          },
        }
      ),
      { params: Promise.resolve({ attemptId: startedAttempt.id }) }
    )
    expect(submitRes.status).toBe(200)

    const sealedListRes = await examsListGet(
      req("http://localhost:3006/api/v1/exams?tab=LIVE&pageSize=60", {
        token: studentToken,
      })
    )
    const sealedExam = (await sealedListRes.json()).data.exams.find(
      (e: { id: string }) => e.id === exam.id
    )
    expect(sealedExam.userAttempt).toMatchObject({
      attemptCount: 1,
      inProgressAttemptId: null,
      latestAttemptId: startedAttempt.id,
      bestScoreCenti: null,
      latestScoreCenti: null,
      bestAccuracyPct: null,
      totalCorrect: null,
      totalWrong: null,
      totalSkipped: null,
      passedCutoff: null,
      resultSealed: true,
    })

    // 4. Publish live results -> catalog unlocks real score & accuracy!
    const publishRes = await adminExamsPatch(
      req("http://localhost:3006/api/v1/admin/exams", {
        method: "PATCH",
        token: adminToken,
        body: { id: exam.id, publishResultsNow: true },
      })
    )
    expect(publishRes.status).toBe(200)

    const publishedListRes = await examsListGet(
      req("http://localhost:3006/api/v1/exams?tab=ALL&pageSize=60", {
        token: studentToken,
      })
    )
    const publishedExam = (await publishedListRes.json()).data.exams.find(
      (e: { id: string }) => e.id === exam.id
    )
    expect(publishedExam.userAttempt).toMatchObject({
      attemptCount: 1,
      inProgressAttemptId: null,
      latestAttemptId: startedAttempt.id,
      resultSealed: false,
    })
    expect(typeof publishedExam.userAttempt.bestScoreCenti).toBe("number")
    expect(typeof publishedExam.userAttempt.bestAccuracyPct).toBe("number")
    expect(typeof publishedExam.userAttempt.totalCorrect).toBe("number")
  })
})
