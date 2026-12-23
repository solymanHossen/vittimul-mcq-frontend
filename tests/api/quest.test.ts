import { describe, it, expect, beforeEach } from "vitest"
import { NextRequest } from "next/server"
import { POST as loginPost } from "@/app/api/v1/auth/login/route"
import { GET as questGet, POST as questPost } from "@/app/api/v1/quest/route"
import { db } from "@/lib/server/db"
import { getPlatformState, resetPlatformState } from "@/lib/server/platform-store"
import { resetRateLimiter } from "@/lib/server/rate-limit"

async function loginAs(email: string, password: string): Promise<string> {
  const res = await loginPost(
    new NextRequest("http://localhost:3006/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    })
  )
  return (await res.json()).data.accessToken as string
}

describe("Subject Quest Game API", () => {
  let token: string

  beforeEach(async () => {
    resetRateLimiter()
    await db.reset({ seed: true })
    resetPlatformState()
    token = await loginAs("student@vittimul.com", "Student123!")
  })

  it("rejects unauthenticated requests", async () => {
    const res = await questGet(
      new NextRequest("http://localhost:3006/api/v1/quest")
    )
    expect(res.status).toBe(401)
  })

  it("returns subject overview and ordered topic campaign map", async () => {
    const hubRes = await questGet(
      new NextRequest("http://localhost:3006/api/v1/quest", {
        headers: { Authorization: `Bearer ${token}` },
      })
    )
    expect(hubRes.status).toBe(200)
    const hubBody = await hubRes.json()
    expect(hubBody.data.subjects.length).toBeGreaterThan(0)
    expect(hubBody.data.activeSubject).toBeNull()
    expect(hubBody.data.summary.totalTopics).toBeGreaterThan(0)

    const firstSubjectId = hubBody.data.subjects[0].id as string
    const subjectRes = await questGet(
      new NextRequest(
        `http://localhost:3006/api/v1/quest?subjectId=${encodeURIComponent(firstSubjectId)}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      )
    )
    expect(subjectRes.status).toBe(200)
    const subjectBody = await subjectRes.json()
    expect(subjectBody.data.activeSubject.id).toBe(firstSubjectId)
    expect(subjectBody.data.topics.length).toBeGreaterThan(0)
  })

  it("runs a full server-verified Boss Fight with prerequisite gate, lifelines, rescue, FSRS sync, and replay protection", async () => {
    const state = getPlatformState()
    const lockedTopic = state.topics.find((t) =>
      state.prerequisites.some((p) => p.topicId === t.id)
    )
    expect(lockedTopic).toBeDefined()

    // 0. Reject BOSS stage on prerequisite-locked topic
    const lockedRes = await questPost(
      new NextRequest("http://localhost:3006/api/v1/quest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "START",
          subjectId: lockedTopic!.subjectId,
          topicId: lockedTopic!.id,
          stage: "BOSS",
        }),
      })
    )
    expect(lockedRes.status).toBe(403)
    const lockedBody = await lockedRes.json()
    expect(lockedBody.code).toBe("TOPIC_LOCKED")

    const firstTopic = state.topics.find(
      (t) => !state.prerequisites.some((p) => p.topicId === t.id)
    )!
    expect(firstTopic).toBeDefined()

    // 1. START BOSS stage and verify no answer/explanation leaks
    const startRes = await questPost(
      new NextRequest("http://localhost:3006/api/v1/quest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "START",
          subjectId: firstTopic.subjectId,
          topicId: firstTopic.id,
          stage: "BOSS",
        }),
      })
    )
    expect(startRes.status).toBe(200)
    const startBody = await startRes.json()
    const questToken = startBody.data.questToken as string
    const questions = startBody.data.questions as Array<{
      id: string
      options: Array<{ optionKey: string; text: string; isCorrect?: boolean }>
      explanation?: string
    }>

    expect(questToken.length).toBeGreaterThan(20)
    expect(startBody.data.maxHearts).toBe(3)
    expect(startBody.data.bossMaxHp).toBe(questions.length)
    expect(questions.length).toBeGreaterThan(0)

    for (const q of questions) {
      expect(q.explanation).toBeUndefined()
      for (const opt of q.options) {
        expect(opt.isCorrect).toBeUndefined()
      }
    }

    // 2. Test 50/50 and MNEMONIC lifelines (must never eliminate correct key)
    const firstQ = questions[0]
    const authoritativeQ = state.questions.find((q) => q.id === firstQ.id)!
    const trueKey = authoritativeQ.options.find((o) => o.isCorrect)!.optionKey

    const fiftyRes = await questPost(
      new NextRequest("http://localhost:3006/api/v1/quest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "HINT",
          questToken,
          questionId: firstQ.id,
          hintType: "FIFTY_FIFTY",
        }),
      })
    )
    expect(fiftyRes.status).toBe(200)
    const fiftyBody = await fiftyRes.json()
    expect(fiftyBody.data.eliminatedKeys.length).toBeGreaterThan(0)
    expect(fiftyBody.data.eliminatedKeys).not.toContain(trueKey)

    // Repeat FIFTY_FIFTY in same run must be rejected
    const secondFiftyRes = await questPost(
      new NextRequest("http://localhost:3006/api/v1/quest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "HINT",
          questToken,
          questionId: firstQ.id,
          hintType: "FIFTY_FIFTY",
        }),
      })
    )
    expect(secondFiftyRes.status).toBe(400)
    const secondFiftyBody = await secondFiftyRes.json()
    expect(secondFiftyBody.code).toBe("LIFELINE_EXHAUSTED")

    const hintRes = await questPost(
      new NextRequest("http://localhost:3006/api/v1/quest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "HINT",
          questToken,
          questionId: firstQ.id,
          hintType: "MNEMONIC",
        }),
      })
    )
    expect(hintRes.status).toBe(200)
    const hintBody = await hintRes.json()
    expect(typeof hintBody.data.hintText).toBe("string")
    expect(hintBody.data.hintText.length).toBeGreaterThan(5)

    // 3. Reject out-of-quest question lookup
    const badAnswerRes = await questPost(
      new NextRequest("http://localhost:3006/api/v1/quest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "ANSWER",
          questToken,
          questionId: "q_non_existent_999",
          optionKey: "A",
        }),
      })
    )
    expect(badAnswerRes.status).toBe(400)

    // 4. Verify ANSWER feedback on a valid question
    const ansRes = await questPost(
      new NextRequest("http://localhost:3006/api/v1/quest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "ANSWER",
          questToken,
          questionId: firstQ.id,
          optionKey: trueKey,
        }),
      })
    )
    expect(ansRes.status).toBe(200)
    const ansBody = await ansRes.json()
    expect(ansBody.data.isCorrect).toBe(true)
    expect(ansBody.data.correctOptionKey).toBe(trueKey)

    // 5. Mistake Rescue start + verify
    const rescueStartRes = await questPost(
      new NextRequest("http://localhost:3006/api/v1/quest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "RESCUE_START",
          questToken,
        }),
      })
    )
    expect(rescueStartRes.status).toBe(200)
    const rescueStartBody = await rescueStartRes.json()
    const rescueQs = rescueStartBody.data.rescueQuestions as Array<{
      id: string
    }>
    expect(rescueQs.length).toBeGreaterThan(0)

    const rescueAnswers = rescueQs.map((rq) => {
      const ref = state.questions.find((q) => q.id === rq.id)!
      const key = ref.options.find((o) => o.isCorrect)!.optionKey
      return { questionId: rq.id, optionKey: key }
    })

    const rescueVerifyRes = await questPost(
      new NextRequest("http://localhost:3006/api/v1/quest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "RESCUE_VERIFY",
          questToken,
          answers: rescueAnswers,
        }),
      })
    )
    expect(rescueVerifyRes.status).toBe(200)
    const rescueVerifyBody = await rescueVerifyRes.json()
    expect(rescueVerifyBody.data.healed).toBe(true)

    // 6. COMPLETE Boss run with all correct answers
    const allCorrectAnswers = questions.map((q) => {
      const ref = state.questions.find((sq) => sq.id === q.id)!
      const key = ref.options.find((o) => o.isCorrect)!.optionKey
      return { questionId: q.id, optionKey: key, timeSpentSec: 8 }
    })

    const completeRes = await questPost(
      new NextRequest("http://localhost:3006/api/v1/quest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "COMPLETE",
          questToken,
          answers: allCorrectAnswers,
        }),
      })
    )
    expect(completeRes.status).toBe(201)
    const completeBody = await completeRes.json()
    expect(completeBody.data.accuracyPercent).toBe(100)
    expect(completeBody.data.bossDefeated).toBe(true)
    expect(completeBody.data.starsEarned).toBe(3)
    expect(completeBody.data.xpEarned).toBeGreaterThan(0)
    expect(completeBody.data.updatedMasteryScore).toBeGreaterThanOrEqual(80)

    // 7. Replay protection: submitting same questToken again must return 409
    const replayRes = await questPost(
      new NextRequest("http://localhost:3006/api/v1/quest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "COMPLETE",
          questToken,
          answers: allCorrectAnswers,
        }),
      })
    )
    expect(replayRes.status).toBe(409)
    const replayBody = await replayRes.json()
    expect(replayBody.code).toBe("QUEST_ALREADY_COMPLETED")
  })

  it("locks first submitted ANSWER server-side to block ANSWER->COMPLETE oracle tampering", async () => {
    const state = getPlatformState()
    const unlockedTopic = state.topics.find(
      (t) => !state.prerequisites.some((p) => p.topicId === t.id)
    )!

    const startRes = await questPost(
      new NextRequest("http://localhost:3006/api/v1/quest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "START",
          subjectId: unlockedTopic.subjectId,
          topicId: unlockedTopic.id,
          stage: "LEARN",
        }),
      })
    )
    expect(startRes.status).toBe(200)
    const startBody = await startRes.json()
    const questToken = startBody.data.questToken as string
    const questions = startBody.data.questions as Array<{ id: string }>
    const firstQ = questions[0]
    const refQ = state.questions.find((q) => q.id === firstQ.id)!
    const wrongKey = refQ.options.find((o) => !o.isCorrect)!.optionKey

    // Submit wrong answer during ANSWER check
    const wrongAnsRes = await questPost(
      new NextRequest("http://localhost:3006/api/v1/quest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "ANSWER",
          questToken,
          questionId: firstQ.id,
          optionKey: wrongKey,
        }),
      })
    )
    expect(wrongAnsRes.status).toBe(200)
    expect((await wrongAnsRes.json()).data.isCorrect).toBe(false)

    // Attempt to tamper COMPLETE payload with all correct keys
    const tamperedAnswers = questions.map((q) => {
      const ref = state.questions.find((sq) => sq.id === q.id)!
      const key = ref.options.find((o) => o.isCorrect)!.optionKey
      return { questionId: q.id, optionKey: key, timeSpentSec: 5 }
    })

    const completeRes = await questPost(
      new NextRequest("http://localhost:3006/api/v1/quest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "COMPLETE",
          questToken,
          answers: tamperedAnswers,
        }),
      })
    )
    expect(completeRes.status).toBe(201)
    const completeBody = await completeRes.json()
    // Locked wrong answer must prevent 100% score despite tampered COMPLETE payload
    expect(completeBody.data.accuracyPercent).toBeLessThan(100)
  })
})
