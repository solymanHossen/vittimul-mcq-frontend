import { beforeEach, describe, expect, it } from "vitest"
import { NextRequest } from "next/server"
import { POST as loginPost } from "@/app/api/v1/auth/login/route"
import { POST as adminExamsPost, PATCH as adminExamsPatch } from "@/app/api/v1/admin/exams/route"
import { POST as startAttemptPost } from "@/app/api/v1/exams/[examId]/attempts/route"
import { POST as submitAttemptPost } from "@/app/api/v1/attempts/[attemptId]/submit/route"
import { GET as examResultGet } from "@/app/api/v1/exams/[examId]/result/route"
import { GET as attemptsListGet } from "@/app/api/v1/attempts/route"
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
  headers.set("x-forwarded-for", options.ip ?? "198.51.100.77")
  if (options.token) headers.set("authorization", `Bearer ${options.token}`)
  if (options.body !== undefined) headers.set("content-type", "application/json")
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

describe("Live MCQ Anti-Leak Result Sealing & Official Merit List Release", () => {
  beforeEach(async () => {
    resetRateLimiter()
    await db.reset({ seed: true })
    resetPlatformState()
    resetPlanState()
  })

  it("seals answers, explanations & scores while a windowed Live Exam is active, blocks retakes, and publishes official merit list once closed", async () => {
    const adminToken = await loginAs("admin@vittimul.com", "Admin123!")
    const studentToken = await loginAs("student@vittimul.com", "Student123!")

    // 1. Admin creates a windowed Live Model Test closing 2 hours in the future
    const futureCloseIso = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString()
    const createRes = await adminExamsPost(
      req("http://localhost:3006/api/v1/admin/exams", {
        method: "POST",
        token: adminToken,
        body: {
          title: "48th BCS Windowed Live Test",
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
    const createdExam = (await createRes.json()).data.exam
    expect(createdExam.endsAtMs).toBeGreaterThan(Date.now())

    // 2. Student starts the Live Exam and submits early
    const startRes = await startAttemptPost(
      req(`http://localhost:3006/api/v1/exams/${createdExam.id}/attempts`, {
        method: "POST",
        token: studentToken,
      }),
      { params: Promise.resolve({ examId: createdExam.id }) }
    )
    expect(startRes.status).toBe(201)
    const startedAttempt = (await startRes.json()).data.attempt
    expect(startedAttempt.questions.length).toBeGreaterThan(0)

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
    const submitJson = (await submitRes.json()).data

    // Anti-leak assertion: result MUST be sealed with zero answers/scores/explanations leaked!
    expect(submitJson.resultPublished).toBe(false)
    expect(submitJson.resultReleaseAtMs).toBeGreaterThan(Date.now())
    expect(submitJson.participantCount).toBe(1)
    expect(submitJson.meritList).toBeNull()
    expect(submitJson.explanations).toEqual({})
    expect(submitJson.attempt.totalAnswered).toBe(
      startedAttempt.questions.length
    )
    expect(submitJson.attempt.finalScoreCenti).toBeUndefined()
    expect(submitJson.attempt.gradedQuestions).toBeUndefined()

    // 3. Student CANNOT start a second attempt while the live exam window is still open
    const secondStartRes = await startAttemptPost(
      req(`http://localhost:3006/api/v1/exams/${createdExam.id}/attempts`, {
        method: "POST",
        token: studentToken,
      }),
      { params: Promise.resolve({ examId: createdExam.id }) }
    )
    expect(secondStartRes.status).toBe(409)
    expect((await secondStartRes.json()).code).toBe(
      "LIVE_EXAM_ALREADY_SUBMITTED"
    )

    // 4. Attempting to peek via GET /api/v1/exams/[examId]/result OR GET /api/v1/attempts leaks nothing
    const sealedResultRes = await examResultGet(
      req(`http://localhost:3006/api/v1/exams/${createdExam.id}/result`, {
        token: studentToken,
      }),
      { params: Promise.resolve({ examId: createdExam.id }) }
    )
    expect(sealedResultRes.status).toBe(200)
    const sealedResult = (await sealedResultRes.json()).data
    expect(sealedResult.resultPublished).toBe(false)
    expect(sealedResult.explanations).toEqual({})
    expect(sealedResult.attempt.finalScoreCenti).toBeUndefined()

    const attemptsListRes = await attemptsListGet(
      req("http://localhost:3006/api/v1/attempts", { token: studentToken })
    )
    const listed = (await attemptsListRes.json()).data.attempts.find(
      (a: { id: string }) => a.id === startedAttempt.id
    )
    expect(listed.resultPublished).toBe(false)
    expect(listed.finalScoreCenti).toBe(0)
    expect(listed.totalCorrect).toBe(0)

    // 5. Admin publishes results (closes live window) -> Full official score, merit list & solutions unlock!
    const publishRes = await adminExamsPatch(
      req("http://localhost:3006/api/v1/admin/exams", {
        method: "PATCH",
        token: adminToken,
        body: { id: createdExam.id, publishResultsNow: true },
      })
    )
    expect(publishRes.status).toBe(200)

    const unlockedRes = await examResultGet(
      req(`http://localhost:3006/api/v1/exams/${createdExam.id}/result`, {
        token: studentToken,
      }),
      { params: Promise.resolve({ examId: createdExam.id }) }
    )
    expect(unlockedRes.status).toBe(200)
    const unlocked = (await unlockedRes.json()).data
    expect(unlocked.resultPublished).toBe(true)
    expect(unlocked.attempt.review.length).toBe(startedAttempt.questions.length)
    expect(Object.keys(unlocked.explanations).length).toBe(
      startedAttempt.questions.length
    )
    expect(unlocked.meritList).not.toBeNull()
    expect(unlocked.meritList.totalParticipants).toBe(1)
    expect(unlocked.meritList.userRank).toBe(1)
    expect(unlocked.meritList.topScorers[0].isCurrentUser).toBe(true)
  })

  it("releases results immediately for PRACTICE exams even if endsAt is in the future", async () => {
    const adminToken = await loginAs("admin@vittimul.com", "Admin123!")
    const studentToken = await loginAs("student@vittimul.com", "Student123!")

    const createRes = await adminExamsPost(
      req("http://localhost:3006/api/v1/admin/exams", {
        method: "POST",
        token: adminToken,
        body: {
          title: "Instant Practice Set",
          type: "PRACTICE",
          categoryId: "BCS",
          durationMin: 15,
          endsAtIso: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        },
      })
    )
    expect(createRes.status).toBe(201)
    const practiceExam = (await createRes.json()).data.exam

    const startRes = await startAttemptPost(
      req(`http://localhost:3006/api/v1/exams/${practiceExam.id}/attempts`, {
        method: "POST",
        token: studentToken,
      }),
      { params: Promise.resolve({ examId: practiceExam.id }) }
    )
    const attempt = (await startRes.json()).data.attempt

    const submitRes = await submitAttemptPost(
      req(`http://localhost:3006/api/v1/attempts/${attempt.id}/submit`, {
        method: "POST",
        token: studentToken,
        body: {
          status: "SUBMITTED",
          tabSwitchCount: 0,
          answers: attempt.questions.map((q: { questionId: string }) => ({
            questionId: q.questionId,
            selectedOptionKey: "A",
            firstSelectedOptionKey: "A",
            eliminatedOptionKeys: [],
            confidence: "SURE",
            timeSpentSec: 4,
            changedCount: 0,
          })),
        },
      }),
      { params: Promise.resolve({ attemptId: attempt.id }) }
    )
    const data = (await submitRes.json()).data
    expect(data.resultPublished).toBe(true)
    expect(data.attempt.review.length).toBe(attempt.questions.length)
    expect(Object.keys(data.explanations).length).toBe(attempt.questions.length)
  })
})
