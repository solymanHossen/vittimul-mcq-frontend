import { beforeEach, describe, expect, it } from "vitest"
import { NextRequest } from "next/server"
import { POST as login } from "@/app/api/v1/auth/login/route"
import { GET, POST, DELETE as CLEAR_COMPLETED } from "@/app/api/v1/preparation/route"
import { PATCH, DELETE } from "@/app/api/v1/preparation/[id]/route"
import { GET as QB_GET } from "@/app/api/v1/question-bank/route"
import { POST as startAttemptPost } from "@/app/api/v1/exams/[examId]/attempts/route"
import { POST as submitAttemptPost } from "@/app/api/v1/attempts/[attemptId]/submit/route"
import { db } from "@/lib/server/db"
import {
  getPlatformState,
  resetPlatformState,
} from "@/lib/server/platform-store"
import { getHubState } from "@/lib/server/hub-store"
import { resetPreparationMemoryStore } from "@/lib/server/preparation-service"
import {
  createMemoryDeck,
  resetMemoryDecks,
} from "@/lib/server/deck-memory-store"
import { resetRateLimiter } from "@/lib/server/rate-limit"

function req(path = "", token?: string, method = "GET", body?: unknown) {
  return new NextRequest(`http://localhost/api/v1/preparation${path}`, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body ? { "content-type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
}
async function tokenFor(email: string, password: string) {
  const res = await login(
    new NextRequest("http://localhost/api/v1/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    })
  )
  const data = (await res.json()).data
  return { token: data.accessToken as string, userId: data.user.id as string }
}
const context = (id: string) => ({ params: Promise.resolve({ id }) })

describe("Private preparation API", () => {
  let student: { token: string; userId: string }
  let admin: { token: string; userId: string }
  beforeEach(async () => {
    resetRateLimiter()
    await db.reset({ seed: true })
    resetPlatformState()
    resetPreparationMemoryStore()
    resetMemoryDecks()
    student = await tokenFor("student@vittimul.com", "Student123!")
    admin = await tokenFor("admin@vittimul.com", "Admin123!")
  })

  it("requires authentication for every operation", async () => {
    expect((await GET(req())).status).toBe(401)
    expect(
      (
        await POST(
          req("", undefined, "POST", { kind: "STUDY", subjectId: "sub_bd" })
        )
      ).status
    ).toBe(401)
    expect(
      (
        await PATCH(
          req("/missing", undefined, "PATCH", { completed: true }),
          context("missing")
        )
      ).status
    ).toBe(401)
    expect(
      (await DELETE(req("/missing", undefined, "DELETE"), context("missing")))
        .status
    ).toBe(401)
    expect(
      (await CLEAR_COMPLETED(req("?scope=completed", undefined, "DELETE")))
        .status
    ).toBe(401)
  })

  it("resolves source labels and links, deduplicates saves, and keeps users isolated", async () => {
    const create = () =>
      POST(
        req("", student.token, "POST", {
          kind: "STUDY",
          subjectId: "sub_bd",
          topicId: "top_const",
        })
      )
    const first = await (await create()).json()
    const second = await (await create()).json()
    expect(second.data.item.id).toBe(first.data.item.id)
    expect(first.data.item.title).toBe(
      getPlatformState().topics.find((t) => t.id === "top_const")!.name
    )
    expect(
      new URL(first.data.item.href, "http://localhost").searchParams.get("q")
    ).toBe(first.data.item.title)
    const other = await (await GET(req("", admin.token))).json()
    expect(other.data.items).toEqual([])
    expect(
      (
        await PATCH(
          req(`/${first.data.item.id}`, admin.token, "PATCH", {
            completed: true,
          }),
          context(first.data.item.id)
        )
      ).status
    ).toBe(404)
    expect(
      (
        await DELETE(
          req(`/${first.data.item.id}`, admin.token, "DELETE"),
          context(first.data.item.id)
        )
      ).status
    ).toBe(404)
    expect(
      (await (await GET(req("", student.token))).json()).data.counts.all
    ).toBe(1)
  })

  it("supports completion, per-kind filtering, global counts, and filtered pagination", async () => {
    const created: string[] = []
    for (const payload of [
      { kind: "STUDY", subjectId: "sub_bd" },
      {
        kind: "PRACTICE",
        subjectId: "sub_bd",
        questionCount: 15,
        difficulty: 3,
      },
      { kind: "EXAM", examId: "exam_bcs_47_live" },
    ]) {
      const res = await (
        await POST(req("", student.token, "POST", payload))
      ).json()
      created.push(res.data.item.id)
    }
    await PATCH(
      req(`/${created[0]}`, student.token, "PATCH", { completed: true }),
      context(created[0]!)
    )
    const filtered = await (
      await GET(
        req("?kind=PRACTICE&status=active&pageSize=1&page=999", student.token)
      )
    ).json()
    expect(filtered.data.items).toHaveLength(1)
    expect(filtered.data.items[0]).toMatchObject({
      kind: "PRACTICE",
      questionCount: 15,
      difficulty: 3,
      completed: false,
    })
    expect(filtered.data.counts).toEqual({
      all: 3,
      study: 1,
      exam: 1,
      practice: 1,
      review: 0,
      paper: 0,
      mistakes: 0,
      completed: 1,
      pinned: 0,
    })
    expect(filtered.data.pagination).toMatchObject({
      total: 1,
      page: 1,
      pageSize: 1,
    })
    const completed = await (
      await GET(req("?status=completed", student.token))
    ).json()
    expect(completed.data.items).toHaveLength(1)
    expect(completed.data.items[0].id).toBe(created[0])
    await DELETE(
      req(`/${created[1]}`, student.token, "DELETE"),
      context(created[1]!)
    )
    expect(
      (await (await GET(req("", student.token))).json()).data.counts.all
    ).toBe(2)
  })

  it("re-adding a completed configuration reactivates the same item", async () => {
    const body = { kind: "PRACTICE", subjectId: "sub_bd", questionCount: 20 }
    const first = (
      await (await POST(req("", student.token, "POST", body))).json()
    ).data.item
    await PATCH(
      req(`/${first.id}`, student.token, "PATCH", { completed: true }),
      context(first.id)
    )
    const savedAgain = (
      await (await POST(req("", student.token, "POST", body))).json()
    ).data.item
    expect(savedAgain).toMatchObject({
      id: first.id,
      completed: false,
      available: true,
    })
    expect(
      (await (await GET(req("", student.token))).json()).data.counts.all
    ).toBe(1)
  })

  it("rejects invalid config, subject/topic mismatch, draft and another user's private references", async () => {
    for (const body of [
      { kind: "PRACTICE", subjectId: "sub_bd", questionCount: 0 },
      { kind: "PRACTICE", subjectId: "sub_bd", questionCount: 101 },
      { kind: "STUDY", subjectId: "sub_bd", href: "https://example.com" },
      { kind: "REVIEW", deckId: "x", userId: admin.userId },
    ])
      expect((await POST(req("", student.token, "POST", body))).status).toBe(
        400
      )
    expect(
      (
        await POST(
          req("", student.token, "POST", {
            kind: "STUDY",
            subjectId: "sub_bd",
            topicId: "top_bn_gram",
          })
        )
      ).status
    ).toBe(404)
    const state = getPlatformState()
    state.exams.push({
      ...state.exams[0]!,
      id: "other_private",
      ownerId: admin.userId,
      visibility: "PRIVATE",
    })
    state.exams.push({ ...state.exams[0]!, id: "draft_exam", status: "DRAFT" })
    for (const examId of ["other_private", "draft_exam", "missing"])
      expect(
        (await POST(req("", student.token, "POST", { kind: "EXAM", examId })))
          .status
      ).toBe(404)
    expect((await GET(req("?kind=INVALID", student.token))).status).toBe(400)
  })

  it("saves review deck references without exposing cards or answers and rejects others' decks", async () => {
    const deck = createMemoryDeck(student.userId, {
      name: "My saved questions",
    })
    expect(deck.ok).toBe(true)
    if (!deck.ok) throw new Error("Deck creation failed")
    const response = await (
      await POST(
        req("", student.token, "POST", { kind: "REVIEW", deckId: deck.deck.id })
      )
    ).json()
    expect(response.data.item.href).toBe(
      `/practice?deck=${deck.deck.id}&view=review`
    )
    expect(response.data.item).not.toHaveProperty("cards")
    expect(response.data.item).not.toHaveProperty("answers")
    expect(
      (
        await POST(
          req("", admin.token, "POST", { kind: "REVIEW", deckId: deck.deck.id })
        )
      ).status
    ).toBe(404)
  })

  it("does not retain source labels after a saved source becomes private", async () => {
    const exam = getPlatformState().exams[0]!
    await POST(
      req("", student.token, "POST", { kind: "EXAM", examId: exam.id })
    )
    exam.visibility = "PRIVATE"
    exam.ownerId = admin.userId
    const data = await (await GET(req("", student.token))).json()
    expect(data.data.items[0]).toMatchObject({
      title: "Unavailable item",
      href: "/preparation",
      available: false,
    })
    expect(JSON.stringify(data.data.items)).not.toContain(exam.title)
  })

  it("supports keysOnly map, search query q, and clearing only completed items", async () => {
    const first = (
      await (
        await POST(
          req("", student.token, "POST", {
            kind: "STUDY",
            subjectId: "sub_bd",
            topicId: "top_const",
          })
        )
      ).json()
    ).data.item
    const second = (
      await (
        await POST(
          req("", student.token, "POST", {
            kind: "EXAM",
            examId: "exam_bcs_47_live",
          })
        )
      ).json()
    ).data.item

    // STUDY href opens subjects view with topicId & q
    const studyUrl = new URL(first.href, "http://localhost")
    expect(studyUrl.searchParams.get("view")).toBe("subjects")
    expect(studyUrl.searchParams.get("topicId")).toBe("top_const")

    // Mark first completed
    await PATCH(
      req(`/${first.id}`, student.token, "PATCH", { completed: true }),
      context(first.id)
    )

    // keysOnly returns compact map with activeCount
    const keysRes = await (
      await GET(req("?keysOnly=1", student.token))
    ).json()
    expect(keysRes.data.activeCount).toBe(1)
    expect(keysRes.data.keys["STUDY:sub_bd:top_const"]).toEqual({
      id: first.id,
      completed: true,
    })
    expect(keysRes.data.keys["EXAM:exam_bcs_47_live"]).toEqual({
      id: second.id,
      completed: false,
    })

    // Search q filters by resolved title
    const searchRes = await (
      await GET(req("?q=BCS", student.token))
    ).json()
    expect(searchRes.data.items).toHaveLength(1)
    expect(searchRes.data.items[0].id).toBe(second.id)

    // Invalid clear scope returns 400
    expect(
      (await CLEAR_COMPLETED(req("?scope=all", student.token, "DELETE"))).status
    ).toBe(400)

    // Clear completed deletes only completed items for this user
    const clearRes = await CLEAR_COMPLETED(
      req("?scope=completed", student.token, "DELETE")
    )
    expect(clearRes.status).toBe(200)
    expect((await clearRes.json()).data.deletedCount).toBe(1)

    const remaining = await (await GET(req("", student.token))).json()
    expect(remaining.data.counts.all).toBe(1)
    expect(remaining.data.items[0].id).toBe(second.id)
  })

  it("supports PAPER & MISTAKES kinds, live exam attempt progress, pinning, target dates, notes, and practice config editing", async () => {
    const paper = getHubState().questionBankFolders.flatMap((f) => f.papers)[0]!
    const paperRes = await POST(
      req("", student.token, "POST", {
        kind: "PAPER",
        paperId: paper.id,
        pinned: true,
        targetDate: "2027-01-05",
        note: "রিভিশন দিতে হবে",
      })
    )
    expect(paperRes.status).toBe(201)
    const paperItem = (await paperRes.json()).data.item
    expect(paperItem).toMatchObject({
      kind: "PAPER",
      pinned: true,
      targetDateIso: "2027-01-05",
      note: "রিভিশন দিতে হবে",
    })
    expect(paperItem.href).toContain(`?paper=${paper.id}`)

    // Question Bank papers picker endpoint returns flat searchable papers
    const pickerRes = await QB_GET(
      new NextRequest("http://localhost/api/v1/question-bank?papers=1&page=1&pageSize=6", {
        headers: { authorization: `Bearer ${student.token}` },
      })
    )
    expect(pickerRes.status).toBe(200)
    expect((await pickerRes.json()).data.papers.length).toBeGreaterThan(0)

    // Save MISTAKES drill + PRACTICE item
    const mistakesRes = await POST(
      req("", student.token, "POST", {
        kind: "MISTAKES",
        subjectId: "sub_bd",
        questionCount: 15,
      })
    )
    expect(mistakesRes.status).toBe(201)
    const practice1 = (
      await (
        await POST(
          req("", student.token, "POST", {
            kind: "PRACTICE",
            subjectId: "sub_bd",
            questionCount: 20,
            difficulty: 3,
          })
        )
      ).json()
    ).data.item
    const practice2 = (
      await (
        await POST(
          req("", student.token, "POST", {
            kind: "PRACTICE",
            subjectId: "sub_bd",
            questionCount: 30,
          })
        )
      ).json()
    ).data.item

    // Edit practice1 questionCount & note cleanly, and block colliding configKey with 409
    const editOk = await PATCH(
      req(`/${practice1.id}`, student.token, "PATCH", {
        questionCount: 25,
        difficulty: null,
        note: "ফোকাসড সেশন",
      }),
      context(practice1.id)
    )
    expect(editOk.status).toBe(200)
    expect((await editOk.json()).data.item).toMatchObject({
      questionCount: 25,
      note: "ফোকাসড সেশন",
    })
    const editConflict = await PATCH(
      req(`/${practice2.id}`, student.token, "PATCH", { questionCount: 25 }),
      context(practice2.id)
    )
    expect(editConflict.status).toBe(409)

    // Save an exam, take & submit it -> live progress metadata reflects attempt count & readyToComplete
    await POST(
      req("", student.token, "POST", {
        kind: "EXAM",
        examId: "exam_bcs_47_live",
      })
    )
    const startRes = await startAttemptPost(
      new NextRequest("http://localhost/api/v1/exams/exam_bcs_47_live/attempts", {
        method: "POST",
        headers: { authorization: `Bearer ${student.token}` },
      }),
      { params: Promise.resolve({ examId: "exam_bcs_47_live" }) }
    )
    const started = (await startRes.json()).data.attempt
    await submitAttemptPost(
      new NextRequest(`http://localhost/api/v1/attempts/${started.id}/submit`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${student.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          answers: started.questions.map((q: { questionId: string }) => ({
            questionId: q.questionId,
            selectedOptionKey: "A",
            firstSelectedOptionKey: "A",
            confidence: "SURE",
            timeSpentSec: 5,
          })),
        }),
      }),
      { params: Promise.resolve({ attemptId: started.id }) }
    )

    // Pinned paper item sorts FIRST, and exam item exposes live attemptCount >= 1 + readyToComplete
    const allList = (await (await GET(req("", student.token))).json()).data
    expect(allList.items[0].id).toBe(paperItem.id)
    const examItem = allList.items.find(
      (i: { examId?: string }) => i.examId === "exam_bcs_47_live"
    )
    expect(examItem?.live?.attemptCount).toBe(1)
    expect(examItem?.live?.readyToComplete).toBe(true)

    // pinnedOnly=1 returns only pinned items
    const pinnedRes = (
      await (await GET(req("?pinnedOnly=1", student.token))).json()
    ).data
    expect(pinnedRes.items).toHaveLength(1)
    expect(pinnedRes.items[0].id).toBe(paperItem.id)
  })
})
