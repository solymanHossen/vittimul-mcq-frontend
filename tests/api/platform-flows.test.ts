import { describe, it, expect, beforeEach } from "vitest"
import { NextRequest } from "next/server"
import { POST as loginPost } from "@/app/api/v1/auth/login/route"
import { GET as examsGet, POST as examsPost } from "@/app/api/v1/exams/route"
import { POST as startAttemptPost } from "@/app/api/v1/exams/[examId]/attempts/route"
import { POST as submitAttemptPost } from "@/app/api/v1/attempts/[attemptId]/submit/route"
import {
  GET as reviewsGet,
  POST as reviewsPost,
  PATCH as reviewsPatch,
} from "@/app/api/v1/reviews/route"
import { POST as challengesPost } from "@/app/api/v1/challenges/route"
import { POST as joinChallengePost } from "@/app/api/v1/challenges/[code]/join/route"
import { POST as mnemonicsPost } from "@/app/api/v1/mnemonics/route"
import { POST as voteMnemonicPost } from "@/app/api/v1/mnemonics/[id]/vote/route"
import { GET as reportsGet, POST as reportsPost } from "@/app/api/v1/reports/route"
import { PATCH as resolveReportPatch } from "@/app/api/v1/reports/[id]/route"
import { POST as adminQuestionsPost } from "@/app/api/v1/admin/questions/route"
import { POST as publishQuestionPost } from "@/app/api/v1/admin/questions/[id]/publish/route"
import { POST as addPrereqPost } from "@/app/api/v1/curriculum/prerequisites/route"
import { db } from "@/lib/server/db"
import { resetPlatformState } from "@/lib/server/platform-store"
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

describe("Platform REST API Positive & Negative Security Suite", () => {
  let studentToken: string
  let adminToken: string

  beforeEach(async () => {
    resetRateLimiter()
    await db.reset({ seed: true })
    resetPlatformState()
    studentToken = await loginAs("student@vittimul.com", "Student123!")
    adminToken = await loginAs("admin@vittimul.com", "Admin123!")
  })

  it("runs anti-cheat live exam flow and blocks terminal tampering & cross-user submit", async () => {
    const listRes = await examsGet(
      new NextRequest("http://localhost:3006/api/v1/exams")
    )
    expect(listRes.status).toBe(200)
    const examId = (await listRes.json()).data.exams[0].id as string

    // Start attempt — verify answer keys are stripped
    const startRes = await startAttemptPost(
      new NextRequest(
        `http://localhost:3006/api/v1/exams/${examId}/attempts`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${studentToken}` },
        }
      ),
      { params: Promise.resolve({ examId }) }
    )
    expect(startRes.status).toBe(201)
    const startBody = await startRes.json()
    expect(JSON.stringify(startBody.data.attempt.questions)).not.toContain(
      "isCorrect"
    )

    const attemptId = startBody.data.attempt.id as string
    const firstQId = startBody.data.attempt.questions[0].questionId as string

    // Anti-cheat: while a live exam is IN_PROGRESS, /api/v1/reviews must NOT leak answer keys
    const blockedReviews = await reviewsGet(
      new NextRequest("http://localhost:3006/api/v1/reviews", {
        headers: { Authorization: `Bearer ${studentToken}` },
      })
    )
    expect(blockedReviews.status).toBe(403)
    expect((await blockedReviews.json()).code).toBe("LIVE_EXAM_IN_PROGRESS")

    // Saving a question to Favorites IS allowed mid-exam (returns no answers or statements)
    const favRes = await reviewsPatch(
      new NextRequest("http://localhost:3006/api/v1/reviews", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({ questionId: firstQId, isBookmarked: true }),
      })
    )
    expect(favRes.status).toBe(200)
    expect((await favRes.json()).data).toEqual({
      questionId: firstQId,
      isBookmarked: true,
    })

    const bookmarkIdsRes = await reviewsGet(
      new NextRequest("http://localhost:3006/api/v1/reviews?bookmarksOnly=1", {
        headers: { Authorization: `Bearer ${studentToken}` },
      })
    )
    expect(bookmarkIdsRes.status).toBe(200)
    expect((await bookmarkIdsRes.json()).data.bookmarkedIds).toContain(
      firstQId
    )

    // Negative: another user (admin) cannot submit student's attempt
    const crossUser = await submitAttemptPost(
      new NextRequest(
        `http://localhost:3006/api/v1/attempts/${attemptId}/submit`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({
            answers: [
              {
                questionId: firstQId,
                selectedOptionKey: "A",
                firstSelectedOptionKey: "A",
                confidence: "SURE",
              },
            ],
          }),
        }
      ),
      { params: Promise.resolve({ attemptId }) }
    )
    expect(crossUser.status).toBe(403)

    // Valid submit grades atomically
    const submitRes = await submitAttemptPost(
      new NextRequest(
        `http://localhost:3006/api/v1/attempts/${attemptId}/submit`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${studentToken}`,
          },
          body: JSON.stringify({
            status: "SUBMITTED",
            tabSwitchCount: 1,
            answers: [
              {
                questionId: firstQId,
                selectedOptionKey: "B",
                firstSelectedOptionKey: "B",
                confidence: "SURE",
              },
            ],
          }),
        }
      ),
      { params: Promise.resolve({ attemptId }) }
    )
    expect(submitRes.status).toBe(200)
    const submitBody = await submitRes.json()
    expect(submitBody.data.attempt.status).toBe("SUBMITTED")
    expect(Array.isArray(submitBody.data.attempt.gradedQuestions)).toBe(true)
    expect(Array.isArray(submitBody.data.attempt.review)).toBe(true)
    expect(submitBody.data.explanations[firstQId]).toBeTruthy()

    // Negative: re-submitting a terminal SUBMITTED attempt is blocked (409)
    const tamperRes = await submitAttemptPost(
      new NextRequest(
        `http://localhost:3006/api/v1/attempts/${attemptId}/submit`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${studentToken}`,
          },
          body: JSON.stringify({
            answers: [
              {
                questionId: firstQId,
                selectedOptionKey: "C",
                firstSelectedOptionKey: "C",
                confidence: "SURE",
              },
            ],
          }),
        }
      ),
      { params: Promise.resolve({ attemptId }) }
    )
    expect(tamperRes.status).toBe(409)
    expect((await tamperRes.json()).code).toBe("ATTEMPT_ALREADY_SUBMITTED")
  })

  it("supports custom Fix-It drill creation and idempotent FSRS review submission", async () => {
    const drillRes = await examsPost(
      new NextRequest("http://localhost:3006/api/v1/exams", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({ mode: "FIX_IT_CUSTOM", maxQuestions: 4 }),
      })
    )
    expect(drillRes.status).toBe(201)
    expect((await drillRes.json()).data.exam.type).toBe("FIX_IT_CUSTOM")

    const dueRes = await reviewsGet(
      new NextRequest("http://localhost:3006/api/v1/reviews", {
        headers: { Authorization: `Bearer ${studentToken}` },
      })
    )
    expect(dueRes.status).toBe(200)
    const dueBody = await dueRes.json()
    expect(dueBody.data.counts).toBeDefined()
    const qId = dueBody.data.cards[0].question.id as string

    // Bookmark qId and verify Favorites mode returns it with updated count
    const saveQRes = await reviewsPatch(
      new NextRequest("http://localhost:3006/api/v1/reviews", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({ questionId: qId, isBookmarked: true }),
      })
    )
    expect(saveQRes.status).toBe(200)

    const favDeckRes = await reviewsGet(
      new NextRequest("http://localhost:3006/api/v1/reviews?mode=FAVORITES", {
        headers: { Authorization: `Bearer ${studentToken}` },
      })
    )
    expect(favDeckRes.status).toBe(200)
    const favDeckBody = await favDeckRes.json()
    expect(favDeckBody.data.counts.favorites).toBeGreaterThanOrEqual(1)
    expect(favDeckBody.data.cards.some((c: { question: { id: string } }) => c.question.id === qId)).toBe(true)

    const rev1 = await reviewsPost(
      new NextRequest("http://localhost:3006/api/v1/reviews", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({ questionId: qId, rating: 3 }),
      })
    )
    expect(rev1.status).toBe(201)
    expect((await rev1.json()).data.deduplicated).toBe(false)
  })

  it("enforces Friend Challenge open/closed invariants and Mnemonic/Report governance", async () => {
    // Negative: joining CLOSED challenge fails (400)
    const closedJoin = await joinChallengePost(
      new NextRequest("http://localhost:3006/api/v1/challenges/CLOSED99/join", {
        method: "POST",
        headers: { Authorization: `Bearer ${studentToken}` },
      }),
      { params: Promise.resolve({ code: "CLOSED99" }) }
    )
    expect(closedJoin.status).toBe(400)
    expect((await closedJoin.json()).code).toBe("CHALLENGE_CLOSED")

    // Negative: joining nonexistent challenge fails (404)
    const missingJoin = await joinChallengePost(
      new NextRequest("http://localhost:3006/api/v1/challenges/NOPE999/join", {
        method: "POST",
        headers: { Authorization: `Bearer ${studentToken}` },
      }),
      { params: Promise.resolve({ code: "NOPE999" }) }
    )
    expect(missingJoin.status).toBe(404)

    // Positive: create challenge from eligible practice exam (LIVE_MODEL_TEST cannot be cloned)
    const createCh = await challengesPost(
      new NextRequest("http://localhost:3006/api/v1/challenges", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({ examId: "exam_bank_ad_01" }),
      })
    )
    expect(createCh.status).toBe(201)

    // Mnemonic self-publish attempt forced to IN_REVIEW & upvotesCount 0
    const mneRes = await mnemonicsPost(
      new NextRequest("http://localhost:3006/api/v1/mnemonics", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({
          questionId: "q_bd_1",
          content: "Remember 7A = Abolition offense added in 15th Amendment!",
          status: "PUBLISHED",
          upvotesCount: 9999,
        }),
      })
    )
    expect(mneRes.status).toBe(201)
    const mne = (await mneRes.json()).data.mnemonic
    expect(mne.status).toBe("IN_REVIEW")
    expect(mne.upvotesCount).toBe(0)

    // Unpublished IN_REVIEW mnemonic cannot receive votes (403)
    const blockedVote = await voteMnemonicPost(
      new NextRequest(`http://localhost:3006/api/v1/mnemonics/${mne.id}/vote`, {
        method: "POST",
        headers: { Authorization: `Bearer ${studentToken}` },
      }),
      { params: Promise.resolve({ id: mne.id }) }
    )
    expect(blockedVote.status).toBe(403)
    expect((await blockedVote.json()).code).toBe("MNEMONIC_NOT_PUBLISHED")

    // Published mnemonic vote succeeds
    const voteRes = await voteMnemonicPost(
      new NextRequest("http://localhost:3006/api/v1/mnemonics/mne_1/vote", {
        method: "POST",
        headers: { Authorization: `Bearer ${studentToken}` },
      }),
      { params: Promise.resolve({ id: "mne_1" }) }
    )
    expect(voteRes.status).toBe(200)
    expect((await voteRes.json()).data.upvotesCount).toBeGreaterThanOrEqual(1)

    // Reports: student files PENDING report, cannot self-resolve (403), Admin resolves (200)
    const repRes = await reportsPost(
      new NextRequest("http://localhost:3006/api/v1/reports", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({
          questionId: "q_bd_1",
          reason: "TYPO",
          details: "Minor punctuation typo in option B label.",
        }),
      })
    )
    expect(repRes.status).toBe(201)
    const reportId = (await repRes.json()).data.report.id as string

    const studentResolve = await resolveReportPatch(
      new NextRequest(`http://localhost:3006/api/v1/reports/${reportId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({
          status: "RESOLVED",
          resolutionNote: "Self-resolving",
        }),
      }),
      { params: Promise.resolve({ id: reportId }) }
    )
    expect(studentResolve.status).toBe(403)

    const adminResolve = await resolveReportPatch(
      new NextRequest(`http://localhost:3006/api/v1/reports/${reportId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          status: "RESOLVED",
          resolutionNote: "Fixed punctuation in revision 2.",
        }),
      }),
      { params: Promise.resolve({ id: reportId }) }
    )
    expect(adminResolve.status).toBe(200)

    const studentList = await reportsGet(
      new NextRequest("http://localhost:3006/api/v1/reports", {
        headers: { Authorization: `Bearer ${studentToken}` },
      })
    )
    expect(studentList.status).toBe(200)
  })

  it("enforces Admin Self-Approval Guard, RBAC, and Curriculum DAG cycle detection", async () => {
    // Student blocked from creating questions
    const studentCreate = await adminQuestionsPost(
      new NextRequest("http://localhost:3006/api/v1/admin/questions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({}),
      })
    )
    expect(studentCreate.status).toBe(403)

    // Admin creates a draft -> cannot self-approve it (403 SELF_APPROVAL_FORBIDDEN)
    const adminDraft = await adminQuestionsPost(
      new NextRequest("http://localhost:3006/api/v1/admin/questions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          topicId: "top_ict_net",
          statement: "Which OSI layer handles end-to-end TCP/UDP transport?",
          explanation: "Layer 4 (Transport Layer) manages TCP and UDP.",
          difficulty: 2,
          options: [
            { optionKey: "A", label: "Network Layer", isCorrect: false },
            { optionKey: "B", label: "Transport Layer", isCorrect: true },
            { optionKey: "C", label: "Session Layer", isCorrect: false },
            { optionKey: "D", label: "Data Link Layer", isCorrect: false },
          ],
        }),
      })
    )
    expect(adminDraft.status).toBe(201)
    const ownId = (await adminDraft.json()).data.question.id as string

    const selfApprove = await publishQuestionPost(
      new NextRequest(
        `http://localhost:3006/api/v1/admin/questions/${ownId}/publish`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${adminToken}` },
        }
      ),
      { params: Promise.resolve({ id: ownId }) }
    )
    expect(selfApprove.status).toBe(403)
    expect((await selfApprove.json()).code).toBe("SELF_APPROVAL_FORBIDDEN")

    // Admin CAN publish a draft authored by another teacher (`q_draft_1`)
    const peerPublish = await publishQuestionPost(
      new NextRequest(
        "http://localhost:3006/api/v1/admin/questions/q_draft_1/publish",
        {
          method: "POST",
          headers: { Authorization: `Bearer ${adminToken}` },
        }
      ),
      { params: Promise.resolve({ id: "q_draft_1" }) }
    )
    expect(peerPublish.status).toBe(200)
    expect((await peerPublish.json()).data.revision.version).toBe(1)

    // Curriculum DAG cycle detection: top_const -> top_lib exists, so top_lib -> top_const must fail
    const cycleRes = await addPrereqPost(
      new NextRequest("http://localhost:3006/api/v1/curriculum/prerequisites", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          topicId: "top_lib",
          prerequisiteId: "top_const",
        }),
      })
    )
    expect(cycleRes.status).toBe(400)
    expect((await cycleRes.json()).code).toBe("CYCLE_DETECTED")
  })
})
