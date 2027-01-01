import { beforeEach, describe, expect, it } from "vitest"
import { NextRequest } from "next/server"
import { POST as loginPost } from "@/app/api/v1/auth/login/route"
import { db } from "@/lib/server/db"
import { resetPlatformState } from "@/lib/server/platform-store"
import { resetRateLimiter } from "@/lib/server/rate-limit"
import { resetEcosystemMemoryStore } from "@/lib/server/ecosystem-service"
import { GET as getSearch } from "@/app/api/v1/search/route"
import { GET as getRoutine } from "@/app/api/v1/routine/route"
import {
  GET as getMistakes,
  POST as postMistakeRetest,
} from "@/app/api/v1/mistakes/route"
import { GET as getResults } from "@/app/api/v1/results/route"
import {
  GET as getResources,
  POST as postResource,
} from "@/app/api/v1/study-resources/route"
import {
  GET as getKnowledge,
  POST as postKnowledge,
} from "@/app/api/v1/knowledge/route"
import { getPlatformState } from "@/lib/server/platform-store"
import {
  GET as getReadStatus,
  POST as postReadStatus,
} from "@/app/api/v1/read-status/route"
import { GET as getQuestionStats } from "@/app/api/v1/questions/[questionId]/stats/route"
import { GET as getQuestionBank } from "@/app/api/v1/question-bank/route"
import { POST as startAttempt } from "@/app/api/v1/exams/[examId]/attempts/route"
import { POST as submitAttempt } from "@/app/api/v1/attempts/[attemptId]/submit/route"
import { POST as postChallenge } from "@/app/api/v1/challenges/route"
import { getDhakaDateForDb, getDhakaStartOfTodayUtc } from "@/lib/server/hub-db"
import {
  buildShortStudentCode,
  formatOptionKeyLabel,
  formatQuestionNumber,
} from "@/lib/bangla"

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

async function loginStudent(): Promise<string> {
  return loginAs("student@vittimul.com", "Student123!")
}

function makeAuthedRequest(
  url: string,
  token: string,
  options?: { method?: string; body?: unknown }
) {
  return new NextRequest(url, {
    method: options?.method ?? "GET",
    headers: {
      authorization: `Bearer ${token}`,
      ...(options?.body ? { "content-type": "application/json" } : {}),
    },
    ...(options?.body ? { body: JSON.stringify(options.body) } : {}),
  })
}

describe("Modern Exam & Study Ecosystem APIs", () => {
  let token = ""

  beforeEach(async () => {
    resetRateLimiter()
    await db.reset({ seed: true })
    resetPlatformState()
    resetEcosystemMemoryStore()
    token = await loginStudent()
  })

  it("supports OMR exam mode with extra time, Subject-Wise Mark Sheet, Cutoff, Crowd Stats, Mistakes Bank, and Central Results", async () => {
    // 1. Start attempt in OMR mode
    const startReq = makeAuthedRequest(
      "http://localhost/api/v1/exams/exam_bcs_47_live/attempts",
      token,
      { method: "POST", body: { examMode: "OMR" } }
    )
    const startRes = await startAttempt(startReq, {
      params: Promise.resolve({ examId: "exam_bcs_47_live" }),
    })
    expect(startRes.status).toBe(201)
    const startJson = await startRes.json()
    expect(startJson.data.attempt.examMode).toBe("OMR")
    const attempt = startJson.data.attempt
    expect(attempt.questions.length).toBeGreaterThan(0)

    // 2. Submit answers (answer 1st correctly or wrongly, skip last)
    const answers = attempt.questions.map(
      (q: { questionId: string }, idx: number) => ({
        questionId: q.questionId,
        selectedOptionKey: idx === 0 ? "B" : idx === 1 ? "A" : null,
        firstSelectedOptionKey: idx === 0 ? "B" : idx === 1 ? "A" : null,
        eliminatedOptionKeys: [],
        confidence: "SURE" as const,
        timeSpentSec: 12,
        changedCount: 0,
      })
    )

    const submitReq = makeAuthedRequest(
      `http://localhost/api/v1/attempts/${attempt.id}/submit`,
      token,
      {
        method: "POST",
        body: { status: "SUBMITTED", tabSwitchCount: 0, answers },
      }
    )
    const submitRes = await submitAttempt(submitReq, {
      params: Promise.resolve({ attemptId: attempt.id }),
    })
    expect(submitRes.status).toBe(200)
    const submitJson = await submitRes.json()
    expect(submitJson.data.resultPublished).toBe(true)
    expect(submitJson.data.attempt.examMode).toBe("OMR")
    expect(Array.isArray(submitJson.data.attempt.subjectMarkSheet)).toBe(true)
    expect(submitJson.data.attempt.subjectMarkSheet.length).toBeGreaterThan(0)
    expect(submitJson.data.attempt.review[0].crowdStats).toBeDefined()
    expect(
      submitJson.data.attempt.review[0].crowdStats.totalRespondents
    ).toBeGreaterThan(0)
    expect(typeof submitJson.data.meritList.cutoffMarkCenti).toBe("number")
    expect(typeof submitJson.data.meritList.passedCount).toBe("number")

    // 3. Per-question stats endpoint
    const qId = attempt.questions[0].questionId as string
    const statsRes = await getQuestionStats(
      makeAuthedRequest(
        `http://localhost/api/v1/questions/${qId}/stats`,
        token
      ),
      { params: Promise.resolve({ questionId: qId }) }
    )
    expect(statsRes.status).toBe(200)
    const statsJson = await statsRes.json()
    expect(statsJson.data.stats.totalRespondents).toBeGreaterThan(0)

    // 4. Mistakes & Unanswered bank + 1-click retest
    const mistakesRes = await getMistakes(
      makeAuthedRequest(
        "http://localhost/api/v1/mistakes?outcome=ALL&scope=ALL",
        token
      )
    )
    expect(mistakesRes.status).toBe(200)
    const mistakesJson = await mistakesRes.json()
    expect(mistakesJson.data.items.length).toBeGreaterThan(0)

    const retestRes = await postMistakeRetest(
      makeAuthedRequest("http://localhost/api/v1/mistakes", token, {
        method: "POST",
        body: { scope: "ALL", maxQuestions: 5 },
      })
    )
    expect(retestRes.status).toBe(201)
    const retestJson = await retestRes.json()
    expect(retestJson.data.exam.id).toBeTruthy()

    // 5. Central Results history
    const resultsRes = await getResults(
      makeAuthedRequest("http://localhost/api/v1/results", token)
    )
    expect(resultsRes.status).toBe(200)
    const resultsJson = await resultsRes.json()
    expect(resultsJson.data.results.length).toBeGreaterThan(0)
    expect(resultsJson.data.results[0].subjectPreview.length).toBeGreaterThan(0)
    const pagedResults = await (await getResults(makeAuthedRequest("http://localhost/api/v1/results?page=999&pageSize=1", token))).json()
    expect(pagedResults.data.results).toHaveLength(1)
    expect(pagedResults.data.pagination.total).toBe(resultsJson.data.results.length)
    expect(pagedResults.data.pagination.page).toBe(pagedResults.data.pagination.totalPages)
  })

  it("returns Routine calendar, Smart Search hits, Study Resources, Knowledge Hub, Multi-Lens Bank, and Checked Read Status", async () => {
    // Routine & Today's Agenda
    const routineRes = await getRoutine(
      makeAuthedRequest("http://localhost/api/v1/routine", token)
    )
    expect(routineRes.status).toBe(200)
    const routineJson = await routineRes.json()
    expect(routineJson.data.todayAgenda).toBeDefined()
    expect(Array.isArray(routineJson.data.items)).toBe(true)
    const routinePage = await (await getRoutine(makeAuthedRequest("http://localhost/api/v1/routine?page=1&pageSize=1", token))).json()
    expect(routinePage.data.items.length).toBeLessThanOrEqual(1)
    expect(routinePage.data.pagination.total).toBe(routineJson.data.items.length)
    expect(routinePage.data.todayAgenda).toEqual(routineJson.data.todayAgenda)
    if (routineJson.data.items.length > 1) {
      const nextPage = await (await getRoutine(makeAuthedRequest("http://localhost/api/v1/routine?page=2&pageSize=1", token))).json()
      expect(nextPage.data.items[0].id).not.toBe(routinePage.data.items[0].id)
    }

    // Global Smart Search
    const searchRes = await getSearch(
      makeAuthedRequest(
        "http://localhost/api/v1/search?q=%E0%A6%B8%E0%A6%82%E0%A6%AC%E0%A6%BF%E0%A6%A7%E0%A6%BE%E0%A6%A8&scope=ALL",
        token
      )
    )
    expect(searchRes.status).toBe(200)
    const searchJson = await searchRes.json()
    expect(searchJson.data.questions.length).toBeGreaterThan(0)

    // Study Resources (PDFs, Syllabus, OMR)
    const resourcesRes = await getResources(
      makeAuthedRequest("http://localhost/api/v1/study-resources", token)
    )
    expect(resourcesRes.status).toBe(200)
    const resourcesJson = await resourcesRes.json()
    expect(resourcesJson.data.resources.length).toBeGreaterThanOrEqual(4)

    // Knowledge Hub (Dynamic Info, Current Affairs, Encyclopedia, Corrections)
    const knowledgeRes = await getKnowledge(
      makeAuthedRequest("http://localhost/api/v1/knowledge", token)
    )
    expect(knowledgeRes.status).toBe(200)
    const knowledgeJson = await knowledgeRes.json()
    expect(knowledgeJson.data.entries.length).toBeGreaterThanOrEqual(4)

    // Multi-Lens Question Bank (Topic Guru + Authorities)
    const topicsRes = await getQuestionBank(
      makeAuthedRequest(
        "http://localhost/api/v1/question-bank?lens=topics",
        token
      )
    )
    expect(topicsRes.status).toBe(200)
    const topicsJson = await topicsRes.json()
    expect(topicsJson.data.topics.length).toBeGreaterThan(0)

    const authRes = await getQuestionBank(
      makeAuthedRequest(
        "http://localhost/api/v1/question-bank?lens=authorities",
        token
      )
    )
    expect(authRes.status).toBe(200)
    const authJson = await authRes.json()
    expect(authJson.data.authorities.length).toBeGreaterThan(0)

    // Checked / Unchecked read-status toggle
    const setRes = await postReadStatus(
      makeAuthedRequest("http://localhost/api/v1/read-status", token, {
        method: "POST",
        body: { entityType: "EXAM", entityId: "exam_bcs_47_live", checked: true },
      })
    )
    expect(setRes.status).toBe(200)
    const getRes = await getReadStatus(
      makeAuthedRequest(
        "http://localhost/api/v1/read-status?entityType=EXAM",
        token
      )
    )
    const getJson = await getRes.json()
    expect(getJson.data.checkedIds).toContain("exam_bcs_47_live")
  })

  it("enforces authentication, staff RBAC, and anti-leak protection for sealed live exam questions", async () => {
    // 1. Unauthenticated requests rejected with 401
    const unauthSearch = await getSearch(
      new NextRequest("http://localhost/api/v1/search?q=test")
    )
    expect(unauthSearch.status).toBe(401)
    const unauthMistakes = await getMistakes(
      new NextRequest("http://localhost/api/v1/mistakes")
    )
    expect(unauthMistakes.status).toBe(401)
    const unauthStats = await getQuestionStats(
      new NextRequest("http://localhost/api/v1/questions/q_bd_1/stats"),
      { params: Promise.resolve({ questionId: "q_bd_1" }) }
    )
    expect(unauthStats.status).toBe(401)

    // 2. Student cannot publish Study Resources or Knowledge Entries (403)
    const forbiddenRes = await postResource(
      makeAuthedRequest("http://localhost/api/v1/study-resources", token, {
        method: "POST",
        body: { title: "Unauthorized PDF", kind: "PDF_LECTURE" },
      })
    )
    expect(forbiddenRes.status).toBe(403)
    const forbiddenKnowledge = await postKnowledge(
      makeAuthedRequest("http://localhost/api/v1/knowledge", token, {
        method: "POST",
        body: {
          title: "Unauthorized Entry",
          kind: "DYNAMIC_INFO",
          content: "Test content here",
        },
      })
    )
    expect(forbiddenKnowledge.status).toBe(403)

    // 3. Sealed live exam questions are excluded from Smart Search & Crowd Stats
    const state = getPlatformState()
    const liveExam = state.exams.find((e) => e.id === "exam_bcs_47_live")!
    liveExam.endsAtMs = Date.now() + 3600_000 // currently running sealed live exam
    const sealedQId = liveExam.questionIds[0]!

    const sealedStatsRes = await getQuestionStats(
      makeAuthedRequest(
        `http://localhost/api/v1/questions/${sealedQId}/stats`,
        token
      ),
      { params: Promise.resolve({ questionId: sealedQId }) }
    )
    expect(sealedStatsRes.status).toBe(404)

    const sealedSearchRes = await getSearch(
      makeAuthedRequest(
        "http://localhost/api/v1/search?q=%E0%A6%B8%E0%A6%82%E0%A6%AC%E0%A6%BF%E0%A6%A7%E0%A6%BE%E0%A6%A8&scope=QUESTIONS",
        token
      )
    )
    expect(sealedSearchRes.status).toBe(200)
    const sealedSearchJson = await sealedSearchRes.json()
    const leaked = (sealedSearchJson.data.questions as Array<{ id: string }>).some(
      (q) => liveExam.questionIds.includes(q.id)
    )
    expect(leaked).toBe(false)
  })

  it("enforces study-resource URL protocol XSS validation, premium paywall masking, read-status column bounds, challenge live-exam guard, and Dhaka UTC midnight", async () => {
    const adminToken = await loginAs("admin@vittimul.com", "Admin123!")

    // 1. Reject javascript: / data: URLs in Study Resource creation
    const xssRes = await postResource(
      makeAuthedRequest("http://localhost/api/v1/study-resources", adminToken, {
        method: "POST",
        body: {
          title: "Malicious PDF",
          kind: "PDF_LECTURE",
          fileUrl: "javascript:alert(1)",
        },
      })
    )
    expect(xssRes.status).toBe(400)

    // 2. Create a paid premium resource with empty optional FK strings (normalized to null)
    const paidCreateRes = await postResource(
      makeAuthedRequest("http://localhost/api/v1/study-resources", adminToken, {
        method: "POST",
        body: {
          title: "Pro Secret Sheet",
          kind: "PDF_LECTURE",
          fileUrl: "https://example.com/secret.pdf",
          contentMd: "Premium exclusive notes",
          isFree: false,
          subjectId: "",
          categoryId: "",
        },
      })
    )
    expect(paidCreateRes.status).toBe(201)

    // 3. FREE student sees resource metadata as locked (fileUrl & contentMd stripped), while admin sees full content
    const studentList = await getResources(
      makeAuthedRequest("http://localhost/api/v1/study-resources", token)
    )
    const studentItems = (await studentList.json()).data.resources as Array<{
      title: string
      isLocked?: boolean
      fileUrl: string | null
      contentMd: string | null
    }>
    const lockedSheet = studentItems.find((r) => r.title === "Pro Secret Sheet")
    expect(lockedSheet).toBeDefined()
    expect(lockedSheet?.isLocked).toBe(true)
    expect(lockedSheet?.fileUrl).toBeNull()
    expect(lockedSheet?.contentMd).toBeNull()

    const adminList = await getResources(
      makeAuthedRequest("http://localhost/api/v1/study-resources", adminToken)
    )
    const adminItems = (await adminList.json()).data.resources as Array<{
      title: string
      isLocked?: boolean
      fileUrl: string | null
      contentMd: string | null
    }>
    const unlockedSheet = adminItems.find((r) => r.title === "Pro Secret Sheet")
    expect(unlockedSheet?.isLocked).toBe(false)
    expect(unlockedSheet?.fileUrl).toBe("https://example.com/secret.pdf")
    expect(unlockedSheet?.contentMd).toBe("Premium exclusive notes")

    // 4. Reject >30-char entityId in read-status (matches MySQL VARCHAR(30))
    const longIdRes = await postReadStatus(
      makeAuthedRequest("http://localhost/api/v1/read-status", token, {
        method: "POST",
        body: {
          entityType: "PAPER",
          entityId: "x".repeat(35),
          checked: true,
        },
      })
    )
    expect(longIdRes.status).toBe(400)

    // 5. Reject cloning LIVE_MODEL_TEST into a Friend Challenge in memory mode too
    const liveChallengeRes = await postChallenge(
      makeAuthedRequest("http://localhost/api/v1/challenges", token, {
        method: "POST",
        body: { examId: "exam_bcs_47_live", expiresInHours: 24 },
      })
    )
    expect(liveChallengeRes.status).toBe(404)

    // 6. getDhakaStartOfTodayUtc is strictly 6 hours earlier than getDhakaDateForDb and <= now
    const nowMs = Date.UTC(2026, 11, 31, 20, 0, 0) // 02:00 AM Dhaka next day
    const dbDate = getDhakaDateForDb(nowMs)
    const utcStart = getDhakaStartOfTodayUtc(nowMs)
    expect(dbDate.getTime() - utcStart.getTime()).toBe(6 * 60 * 60 * 1000)
    expect(utcStart.getTime()).toBeLessThanOrEqual(nowMs)
  })

  it("formats Bangla option labels, numerals, and short student IDs cleanly", () => {
    expect(formatOptionKeyLabel("B", "BANGLA")).toBe("খ")
    expect(formatOptionKeyLabel("C", "AUTO", "বাংলাদেশের সংবিধান")).toBe("গ")
    expect(formatOptionKeyLabel("C", "AUTO", "English Grammar")).toBe("C")
    expect(formatQuestionNumber(12, "BANGLA")).toBe("১২)")
    expect(buildShortStudentCode("usr_demo_student")).toMatch(/^VM-\d{4}$/)
  })
})
