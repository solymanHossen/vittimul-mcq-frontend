import { describe, it, expect, beforeEach } from "vitest"
import { NextRequest } from "next/server"
import { POST as loginPost } from "@/app/api/v1/auth/login/route"
import { GET as archiveListGet } from "@/app/api/v1/archive/exams/route"
import { GET as archiveDetailGet } from "@/app/api/v1/archive/exams/[examId]/route"
import { POST as archivePracticePost } from "@/app/api/v1/archive/exams/[examId]/practice/route"
import { POST as archiveBookmarkPost } from "@/app/api/v1/archive/exams/[examId]/bookmark/route"
import { GET as adminArchiveListGet } from "@/app/api/v1/admin/archive/exams/route"
import { POST as adminArchiveOnePost } from "@/app/api/v1/admin/archive/exams/[examId]/archive/route"
import { POST as adminRestoreOnePost } from "@/app/api/v1/admin/archive/exams/[examId]/restore/route"
import { GET as adminArchiveHistoryGet } from "@/app/api/v1/admin/archive/exams/[examId]/history/route"
import { POST as adminArchiveBulkPost } from "@/app/api/v1/admin/archive/exams/bulk/route"
import { POST as adminArchiveAutoRunPost } from "@/app/api/v1/admin/archive/auto-run/route"
import { POST as startAttemptPost } from "@/app/api/v1/exams/[examId]/attempts/route"
import { POST as submitAttemptPost } from "@/app/api/v1/attempts/[attemptId]/submit/route"
import { db } from "@/lib/server/db"
import {
  getPlatformState,
  resetPlatformState,
} from "@/lib/server/platform-store"
import { resetArchiveMemoryStore } from "@/lib/server/archive-service"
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
  const json = await res.json()
  return {
    token: json.data.accessToken as string,
    userId: json.data.user.id as string,
  }
}

describe("World-Class Archive System: Lifecycle, Cursor Pagination, Filters, Practice Isolation & Edge Cases", () => {
  let studentToken: string
  let adminToken: string

  beforeEach(async () => {
    resetRateLimiter()
    await db.reset({ seed: true })
    resetPlatformState()
    resetArchiveMemoryStore()
    resetPlanState()

    studentToken = (await loginAs("student@vittimul.com", "Student123!")).token
    adminToken = (await loginAs("admin@vittimul.com", "Admin123!")).token
  })

  it("enforces admin RBAC, archives and restores exams with history & slug-conflict resolution", async () => {
    const state = getPlatformState()
    const targetExam = state.exams.find((e) => e.status === "PUBLISHED")!
    targetExam.slug = "bcs-special-mock"

    // Student cannot archive exams (403)
    const denied = await adminArchiveOnePost(
      req(
        `http://localhost:3006/api/v1/admin/archive/exams/${targetExam.id}/archive`,
        {
          method: "POST",
          token: studentToken,
          body: { reason: "Unauthorized attempt" },
        }
      ),
      { params: Promise.resolve({ examId: targetExam.id }) }
    )
    expect(denied.status).toBe(403)

    // Admin archives exam with year/session/reason
    const archived = await adminArchiveOnePost(
      req(
        `http://localhost:3006/api/v1/admin/archive/exams/${targetExam.id}/archive`,
        {
          method: "POST",
          token: adminToken,
          body: {
            reason: "Model test window closed",
            archiveYear: 2025,
            archiveSession: "46th BCS Batch",
          },
        }
      ),
      { params: Promise.resolve({ examId: targetExam.id }) }
    )
    expect(archived.status).toBe(200)
    expect((await archived.json()).data.previousStatus).toBe("PUBLISHED")

    // Simulate a newer active exam taking the original slug before restore
    state.exams.push({
      ...targetExam,
      id: "exam_new_slug_claimant",
      status: "PUBLISHED",
      slug: "bcs-special-mock",
    })

    // Restoring gracefully resolves slug collision instead of crashing
    const restored = await adminRestoreOnePost(
      req(
        `http://localhost:3006/api/v1/admin/archive/exams/${targetExam.id}/restore`,
        {
          method: "POST",
          token: adminToken,
          body: { targetStatus: "PUBLISHED", reason: "Re-opened for batch 2" },
        }
      ),
      { params: Promise.resolve({ examId: targetExam.id }) }
    )
    expect(restored.status).toBe(200)
    const restoredJson = await restored.json()
    expect(restoredJson.data.slugAdjusted).toBe(true)
    expect(restoredJson.data.slug).toContain("bcs-special-mock-restored-")

    // History records both ARCHIVED and RESTORED events
    const histRes = await adminArchiveHistoryGet(
      req(
        `http://localhost:3006/api/v1/admin/archive/exams/${targetExam.id}/history`,
        { token: adminToken }
      ),
      { params: Promise.resolve({ examId: targetExam.id }) }
    )
    expect(histRes.status).toBe(200)
    const history = (await histRes.json()).data.history as Array<{
      action: string
    }>
    expect(history.map((h) => h.action)).toEqual(["RESTORED", "ARCHIVED"])
  })

  it("supports cursor pagination, multi-facet filtering, bookmarking, and isolated archive practice retakes", async () => {
    const state = getPlatformState()
    const pubQIds = state.questions
      .filter((q) => q.status === "PUBLISHED")
      .slice(0, 4)
      .map((q) => q.id)

    // Seed 4 archived exams with distinct years, tracks, difficulty & attempt counts
    const baseTime = Date.now() - 10_000_000
    state.exams.push(
      {
        id: "exam_arc_1",
        title: "৪৬তম বিসিএস প্রিলি আর্কাইভ টেস্ট",
        slug: "arc-1",
        type: "LIVE_MODEL_TEST",
        targetTrack: "BCS",
        categoryCode: "BCS",
        categoryName: "BCS",
        visibility: "PUBLIC",
        status: "ARCHIVED",
        latestVersion: 1,
        durationMin: 30,
        marksPerCorrectCenti: 100,
        negativeMarkCenti: 50,
        difficulty: 3,
        archiveYear: 2025,
        archiveSession: "46th BCS",
        archivedAtMs: baseTime + 4000,
        totalAttempts: 420,
        shuffleQuestions: false,
        shuffleOptions: false,
        questionIds: pubQIds,
      },
      {
        id: "exam_arc_2",
        title: "Bangladesh Bank AD Mock 2024",
        slug: "arc-2",
        type: "PRACTICE",
        targetTrack: "BANK",
        categoryCode: "BANK",
        categoryName: "Bank Job",
        visibility: "PUBLIC",
        status: "ARCHIVED",
        latestVersion: 1,
        durationMin: 25,
        marksPerCorrectCenti: 100,
        negativeMarkCenti: 25,
        difficulty: 2,
        archiveYear: 2024,
        archiveSession: "BB AD 2024",
        archivedAtMs: baseTime + 3000,
        totalAttempts: 900,
        shuffleQuestions: false,
        shuffleOptions: false,
        questionIds: pubQIds,
      },
      {
        id: "exam_arc_3",
        title: "NTRCA 18th Preliminary Archive",
        slug: "arc-3",
        type: "PRACTICE",
        targetTrack: "NTRCA",
        categoryCode: "NTRCA",
        categoryName: "NTRCA",
        visibility: "PUBLIC",
        status: "ARCHIVED",
        latestVersion: 1,
        durationMin: 20,
        marksPerCorrectCenti: 100,
        negativeMarkCenti: 50,
        difficulty: 1,
        archiveYear: 2023,
        archiveSession: "18th NTRCA",
        archivedAtMs: baseTime + 2000,
        totalAttempts: 150,
        shuffleQuestions: false,
        shuffleOptions: false,
        questionIds: pubQIds,
      }
    )

    // 1. Cursor pagination (limit=2 -> page 1 has 2 items + nextCursor, page 2 has remaining without duplicates)
    const p1Res = await archiveListGet(
      req("http://localhost:3006/api/v1/archive/exams?limit=2&sort=newest", {
        token: studentToken,
      })
    )
    expect(p1Res.status).toBe(200)
    const p1 = (await p1Res.json()).data
    expect(p1.items).toHaveLength(2)
    expect(p1.hasMore).toBe(true)
    expect(p1.nextCursor).toBeTruthy()
    expect(p1.items[0].id).toBe("exam_arc_1")

    const p2Res = await archiveListGet(
      req(
        `http://localhost:3006/api/v1/archive/exams?limit=2&sort=newest&cursor=${encodeURIComponent(p1.nextCursor)}`,
        { token: studentToken }
      )
    )
    const p2 = (await p2Res.json()).data
    expect(p2.items).toHaveLength(1)
    expect(p2.hasMore).toBe(false)
    expect(p2.items[0].id).toBe("exam_arc_3")

    // 2. Sort by most_attempted puts exam_arc_2 (900 attempts) first
    const popularRes = await archiveListGet(
      req(
        "http://localhost:3006/api/v1/archive/exams?sort=most_attempted",
        { token: studentToken }
      )
    )
    expect((await popularRes.json()).data.items[0].id).toBe("exam_arc_2")

    // 3. Bengali keyword search + year filter
    const bnSearch = await archiveListGet(
      req(
        `http://localhost:3006/api/v1/archive/exams?q=${encodeURIComponent("বিসিএস")}&year=2025`,
        { token: studentToken }
      )
    )
    const bnItems = (await bnSearch.json()).data.items
    expect(bnItems).toHaveLength(1)
    expect(bnItems[0].id).toBe("exam_arc_1")

    // 4. Bookmark toggle & bookmarked filter
    const bmRes = await archiveBookmarkPost(
      req("http://localhost:3006/api/v1/archive/exams/exam_arc_2/bookmark", {
        method: "POST",
        token: studentToken,
      }),
      { params: Promise.resolve({ examId: "exam_arc_2" }) }
    )
    expect(bmRes.status).toBe(200)
    expect((await bmRes.json()).data).toEqual({
      examId: "exam_arc_2",
      isBookmarked: true,
      bookmarkCount: 1,
    })

    const savedOnly = await archiveListGet(
      req("http://localhost:3006/api/v1/archive/exams?bookmarked=true", {
        token: studentToken,
      })
    )
    expect((await savedOnly.json()).data.items.map((x: { id: string }) => x.id)).toEqual([
      "exam_arc_2",
    ])

    // 5. Start Archive Practice attempt -> strictly isRanked: false, isArchivePractice: true
    const practiceStart = await archivePracticePost(
      req("http://localhost:3006/api/v1/archive/exams/exam_arc_1/practice", {
        method: "POST",
        token: studentToken,
      }),
      { params: Promise.resolve({ examId: "exam_arc_1" }) }
    )
    expect(practiceStart.status).toBe(201)
    const attempt = (await practiceStart.json()).data.attempt
    expect(attempt.isRanked).toBe(false)
    expect(attempt.isArchivePractice).toBe(true)

    // Submit practice attempt -> review + solutions + attempted filter work cleanly
    const submitRes = await submitAttemptPost(
      req(`http://localhost:3006/api/v1/attempts/${attempt.id}/submit`, {
        method: "POST",
        token: studentToken,
        body: {
          answers: attempt.questions.map((q: { questionId: string }) => ({
            questionId: q.questionId,
            selectedOptionKey: "A",
            firstSelectedOptionKey: "A",
          })),
        },
      }),
      { params: Promise.resolve({ attemptId: attempt.id }) }
    )
    expect(submitRes.status).toBe(200)

    const attemptedOnly = await archiveListGet(
      req(
        "http://localhost:3006/api/v1/archive/exams?attemptStatus=ATTEMPTED",
        { token: studentToken }
      )
    )
    const attemptedItems = (await attemptedOnly.json()).data.items
    expect(attemptedItems).toHaveLength(1)
    expect(attemptedItems[0].id).toBe("exam_arc_1")
    expect(attemptedItems[0].userState.attempted).toBe(true)

    // Detail endpoint exposes immutable solutions
    const detailRes = await archiveDetailGet(
      req("http://localhost:3006/api/v1/archive/exams/exam_arc_1", {
        token: studentToken,
      }),
      { params: Promise.resolve({ examId: "exam_arc_1" }) }
    )
    expect(detailRes.status).toBe(200)
    const detail = (await detailRes.json()).data
    expect(detail.solutionsLocked).toBe(false)
    expect(detail.questions.length).toBeGreaterThan(0)
  })

  it("handles bulk archive/restore and gracefully allows mid-attempt submission when a live exam auto-archives", async () => {
    const state = getPlatformState()
    const liveExam = state.exams.find((e) => e.type === "LIVE_MODEL_TEST")!
    // Mark live exam as having ended 2 minutes ago
    liveExam.endsAtMs = Date.now() - 120_000

    // Learner started attempt BEFORE archival
    const startRes = await startAttemptPost(
      req(`http://localhost:3006/api/v1/exams/${liveExam.id}/attempts`, {
        method: "POST",
        token: studentToken,
      }),
      { params: Promise.resolve({ examId: liveExam.id }) }
    )
    expect(startRes.status).toBe(201)
    const attempt = (await startRes.json()).data.attempt

    // Admin triggers auto-archive of concluded live exams mid-attempt
    const autoRes = await adminArchiveAutoRunPost(
      req("http://localhost:3006/api/v1/admin/archive/auto-run", {
        method: "POST",
        token: adminToken,
      })
    )
    expect(autoRes.status).toBe(200)
    const autoData = (await autoRes.json()).data
    expect(autoData.archivedExamIds).toContain(liveExam.id)
    expect(autoData.activeAttemptsInGrace).toBeGreaterThanOrEqual(1)

    // Learner can STILL submit their in-progress attempt cleanly after archival!
    const submitRes = await submitAttemptPost(
      req(`http://localhost:3006/api/v1/attempts/${attempt.id}/submit`, {
        method: "POST",
        token: studentToken,
        body: {
          answers: attempt.questions.map((q: { questionId: string }) => ({
            questionId: q.questionId,
            selectedOptionKey: "A",
            firstSelectedOptionKey: "A",
          })),
        },
      }),
      { params: Promise.resolve({ attemptId: attempt.id }) }
    )
    expect(submitRes.status).toBe(200)

    // Bulk restore & admin overview check
    const bulkRes = await adminArchiveBulkPost(
      req("http://localhost:3006/api/v1/admin/archive/exams/bulk", {
        method: "POST",
        token: adminToken,
        body: {
          action: "RESTORE",
          examIds: [liveExam.id],
          targetStatus: "PUBLISHED",
        },
      })
    )
    expect(bulkRes.status).toBe(200)
    expect((await bulkRes.json()).data.succeeded).toBe(1)

    const adminList = await adminArchiveListGet(
      req("http://localhost:3006/api/v1/admin/archive/exams", {
        token: adminToken,
      })
    )
    expect(adminList.status).toBe(200)
  })
})
