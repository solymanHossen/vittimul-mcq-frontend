import { describe, it, expect, beforeEach } from "vitest"
import { NextRequest } from "next/server"
import { POST as loginPost } from "@/app/api/v1/auth/login/route"
import { POST as otpRequestPost } from "@/app/api/v1/auth/otp/request/route"
import { POST as otpVerifyPost } from "@/app/api/v1/auth/otp/verify/route"
import { POST as examsPost } from "@/app/api/v1/exams/route"
import { GET as summaryGet } from "@/app/api/v1/workspace/summary/route"
import {
  GET as questionBankGet,
  POST as questionBankPost,
} from "@/app/api/v1/question-bank/route"
import { GET as publicCategoriesGet } from "@/app/api/v1/categories/route"
import {
  GET as adminCategoriesGet,
  POST as adminCategoriesPost,
} from "@/app/api/v1/admin/categories/route"
import {
  PATCH as adminCategoryPatch,
  DELETE as adminCategoryDelete,
} from "@/app/api/v1/admin/categories/[id]/route"
import { POST as adminQbPost } from "@/app/api/v1/admin/question-bank/route"
import { GET as battlesGet, POST as battlesPost } from "@/app/api/v1/battles/route"
import { GET as aiTutorGet, POST as aiTutorPost } from "@/app/api/v1/ai-tutor/route"
import {
  GET as communityGet,
  POST as communityPost,
} from "@/app/api/v1/community/route"
import {
  GET as messagesGet,
  POST as messagesPost,
} from "@/app/api/v1/messages/route"
import { GET as leaderboardGet } from "@/app/api/v1/leaderboard/route"
import {
  GET as notificationsGet,
  POST as notificationsPost,
} from "@/app/api/v1/notifications/route"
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

describe("Unified Hub Modules & Mobile OTP API Suite", () => {
  let token: string

  beforeEach(async () => {
    resetRateLimiter()
    await db.reset({ seed: true })
    resetPlatformState()
    token = await loginAs("student@vittimul.com", "Student123!")
  })

  it("authenticates users via Mobile OTP request & verify flow", async () => {
    const reqRes = await otpRequestPost(
      new NextRequest("http://localhost:3006/api/v1/auth/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: "01700000001" }),
      })
    )
    expect(reqRes.status).toBe(200)
    const reqBody = await reqRes.json()
    expect(reqBody.data.phone).toBe("+8801700000001")
    expect(reqBody.data.devOtp).toMatch(/^\d{6}$/)

    const verRes = await otpVerifyPost(
      new NextRequest("http://localhost:3006/api/v1/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: "01700000001",
          otp: reqBody.data.devOtp,
        }),
      })
    )
    expect(verRes.status).toBe(200)
    const verBody = await verRes.json()
    expect(verBody.data.user.email).toBe("student@vittimul.com")
    expect(verBody.data.accessToken).toBeTruthy()
  })

  it("serves Question Bank folders & papers and launches Custom Practice exams", async () => {
    const qbRes = await questionBankGet(
      new NextRequest("http://localhost:3006/api/v1/question-bank", {
        headers: { Authorization: `Bearer ${token}` },
      })
    )
    expect(qbRes.status).toBe(200)
    const qbData = (await qbRes.json()).data
    expect(qbData.folders.length).toBeGreaterThanOrEqual(8)

    const paperId = qbData.folders[0].papers[0].id as string
    const paperRes = await questionBankGet(
      new NextRequest(
        `http://localhost:3006/api/v1/question-bank?paperId=${paperId}`,
        { headers: { Authorization: `Bearer ${token}` } }
      )
    )
    expect(paperRes.status).toBe(200)
    expect((await paperRes.json()).data.questions.length).toBeGreaterThan(0)

    const customExamRes = await examsPost(
      new NextRequest("http://localhost:3006/api/v1/exams", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mode: "CUSTOM_PRACTICE",
          subjectId: "sub_bd",
          maxQuestions: 5,
          title: "Constitution Rapid Sprint",
        }),
      })
    )
    expect(customExamRes.status).toBe(201)
    expect((await customExamRes.json()).data.exam.title).toBe(
      "Constitution Rapid Sprint"
    )
  })

  it("supports nested Question Bank folder hierarchy, breadcrumbs, and reusable canonical paper exams", async () => {
    const medRes = await questionBankGet(
      new NextRequest(
        "http://localhost:3006/api/v1/question-bank?folderId=qb_medical",
        { headers: { Authorization: `Bearer ${token}` } }
      )
    )
    expect(medRes.status).toBe(200)
    const medView = (await medRes.json()).data.folderView
    expect(medView.folder.id).toBe("qb_medical")
    expect(medView.childFolders.some((c: { id: string }) => c.id === "qb_dental")).toBe(true)

    const dentalRes = await questionBankGet(
      new NextRequest(
        "http://localhost:3006/api/v1/question-bank?folderId=qb_dental",
        { headers: { Authorization: `Bearer ${token}` } }
      )
    )
    expect(dentalRes.status).toBe(200)
    const dentalView = (await dentalRes.json()).data.folderView
    expect(dentalView.breadcrumbs.map((b: { id: string }) => b.id)).toEqual([
      "qb_medical",
      "qb_dental",
    ])
    expect(dentalView.papers.length).toBeGreaterThanOrEqual(4)
    expect(dentalView.papers[0].examId).toBeTruthy()

    const firstPaperId = dentalView.papers[0].id as string
    const ensure1 = await questionBankPost(
      new NextRequest("http://localhost:3006/api/v1/question-bank", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "ENSURE_PAPER_EXAM",
          paperId: firstPaperId,
        }),
      })
    )
    const ensure2 = await questionBankPost(
      new NextRequest("http://localhost:3006/api/v1/question-bank", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "ENSURE_PAPER_EXAM",
          paperId: firstPaperId,
        }),
      })
    )
    expect(ensure1.status).toBe(200)
    expect(ensure2.status).toBe(200)
    expect((await ensure1.json()).data.examId).toBe(
      (await ensure2.json()).data.examId
    )
  })

  it("manages 100% dynamic categories via Admin API and links nested Question Bank folders to newly created categories", async () => {
    const adminToken = await loginAs("admin@vittimul.com", "Admin123!")

    // Student cannot create categories (403)
    const studentBlocked = await adminCategoriesPost(
      new NextRequest("http://localhost:3006/api/v1/admin/categories", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: "Unauthorized Cat", code: "NOPE" }),
      })
    )
    expect(studentBlocked.status).toBe(403)

    // Admin creates a brand-new dynamic category (not in any hardcoded enum!)
    const createdRes = await adminCategoriesPost(
      new NextRequest("http://localhost:3006/api/v1/admin/categories", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          name: "HSC Science Board",
          code: "HSC_SCI",
          description: "Dynamic HSC board prep category",
        }),
      })
    )
    expect(createdRes.status).toBe(201)
    const createdCat = (await createdRes.json()).data.category
    expect(createdCat.code).toBe("HSC_SCI")

    // Public dynamic categories endpoint immediately exposes the new category
    const pubRes = await publicCategoriesGet(
      new NextRequest("http://localhost:3006/api/v1/categories")
    )
    expect(pubRes.status).toBe(200)
    const pubCats = (await pubRes.json()).data.categories as Array<{
      id: string
      code: string
    }>
    expect(pubCats.some((c) => c.id === createdCat.id && c.code === "HSC_SCI")).toBe(true)

    // Admin creates a Question Bank folder under the newly created dynamic category
    const folderRes = await adminQbPost(
      new NextRequest("http://localhost:3006/api/v1/admin/question-bank", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          entity: "FOLDER",
          name: "Dhaka Board HSC",
          shortCode: "DHB-HSC",
          subtitle: "Board past papers",
          categoryId: createdCat.id,
          parentId: null,
        }),
      })
    )
    expect(folderRes.status).toBe(201)
    expect((await folderRes.json()).data.folder.category).toBe("HSC_SCI")

    // Admin updates and deletes the dynamic category cleanly
    const patchRes = await adminCategoryPatch(
      new NextRequest(
        `http://localhost:3006/api/v1/admin/categories/${createdCat.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ name: "HSC Science & Math" }),
        }
      ),
      { params: Promise.resolve({ id: createdCat.id }) }
    )
    expect(patchRes.status).toBe(200)
    expect((await patchRes.json()).data.category.name).toBe(
      "HSC Science & Math"
    )

    const listRes = await adminCategoriesGet(
      new NextRequest("http://localhost:3006/api/v1/admin/categories", {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    )
    expect(listRes.status).toBe(200)

    const delRes = await adminCategoryDelete(
      new NextRequest(
        `http://localhost:3006/api/v1/admin/categories/${createdCat.id}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${adminToken}` },
        }
      ),
      { params: Promise.resolve({ id: createdCat.id }) }
    )
    expect(delRes.status).toBe(200)
  })

  it("supports Battle Arena matchmaking, AI Tutor chat, Community, Messages, Leaderboard & Summary", async () => {
    // 1. Battle Arena START + COMPLETE
    const startBat = await battlesPost(
      new NextRequest("http://localhost:3006/api/v1/battles", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: "START", questionCount: 5 }),
      })
    )
    expect(startBat.status).toBe(200)
    const batPayload = (await startBat.json()).data
    expect(batPayload.questions.length).toBeGreaterThan(0)
    expect(batPayload.battleToken).toBeTruthy()
    // Ensure answer keys & explanations are NOT leaked prior to answering
    expect(batPayload.questions[0].explanation).toBeUndefined()
    expect(batPayload.questions[0].options[0].isCorrect).toBeUndefined()

    const firstQ = batPayload.questions[0]
    const answerRes = await battlesPost(
      new NextRequest("http://localhost:3006/api/v1/battles", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "ANSWER",
          battleToken: batPayload.battleToken,
          questionId: firstQ.id,
          optionKey: firstQ.options[0].optionKey,
        }),
      })
    )
    expect(answerRes.status).toBe(200)
    expect((await answerRes.json()).data.correctOptionKey).toBeTruthy()

    const answers = batPayload.questions.map(
      (q: { id: string; options: Array<{ optionKey: string }> }) => ({
        questionId: q.id,
        optionKey: q.options[0].optionKey,
      })
    )
    const completeBat = await battlesPost(
      new NextRequest("http://localhost:3006/api/v1/battles", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "COMPLETE",
          battleToken: batPayload.battleToken,
          answers,
        }),
      })
    )
    expect(completeBat.status).toBe(201)
    expect(["WIN", "LOSS", "DRAW"]).toContain(
      (await completeBat.json()).data.match.outcome
    )

    // Replaying the same battleToken MUST be rejected (409)
    const replayBat = await battlesPost(
      new NextRequest("http://localhost:3006/api/v1/battles", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "COMPLETE",
          battleToken: batPayload.battleToken,
          answers,
        }),
      })
    )
    expect(replayBat.status).toBe(409)

    const batList = await battlesGet(
      new NextRequest("http://localhost:3006/api/v1/battles", {
        headers: { Authorization: `Bearer ${token}` },
      })
    )
    expect(batList.status).toBe(200)

    // 2. AI Tutor
    const tutorInit = await aiTutorGet(
      new NextRequest("http://localhost:3006/api/v1/ai-tutor", {
        headers: { Authorization: `Bearer ${token}` },
      })
    )
    expect(tutorInit.status).toBe(200)
    const sessionId = (await tutorInit.json()).data.sessions[0].id as string

    const tutorReply = await aiTutorPost(
      new NextRequest("http://localhost:3006/api/v1/ai-tutor", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "SEND_MESSAGE",
          sessionId,
          message: "Explain Newton's laws of motion",
        }),
      })
    )
    expect(tutorReply.status).toBe(200)
    expect((await tutorReply.json()).data.reply.content).toContain("Newton")

    // 3. Community create post & follow
    const postRes = await communityPost(
      new NextRequest("http://localhost:3006/api/v1/community", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "CREATE_POST",
          content: "Testing #bcs revision post",
          tags: ["bcs"],
        }),
      })
    )
    expect(postRes.status).toBe(201)
    const feedRes = await communityGet(
      new NextRequest("http://localhost:3006/api/v1/community?tag=bcs", {
        headers: { Authorization: `Bearer ${token}` },
      })
    )
    expect(feedRes.status).toBe(200)

    // 4. Messages
    const threadsRes = await messagesGet(
      new NextRequest("http://localhost:3006/api/v1/messages", {
        headers: { Authorization: `Bearer ${token}` },
      })
    )
    expect(threadsRes.status).toBe(200)
    const threadId = (await threadsRes.json()).data.threads[0].id as string
    const sendMsg = await messagesPost(
      new NextRequest("http://localhost:3006/api/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ threadId, content: "Ready for tonight's drill!" }),
      })
    )
    expect(sendMsg.status).toBe(201)

    // 5. Leaderboard, Workspace Summary & Notifications
    const lbRes = await leaderboardGet(
      new NextRequest("http://localhost:3006/api/v1/leaderboard", {
        headers: { Authorization: `Bearer ${token}` },
      })
    )
    expect(lbRes.status).toBe(200)
    expect((await lbRes.json()).data.entries.length).toBeGreaterThan(3)

    const sumRes = await summaryGet(
      new NextRequest("http://localhost:3006/api/v1/workspace/summary", {
        headers: { Authorization: `Bearer ${token}` },
      })
    )
    expect(sumRes.status).toBe(200)
    expect((await sumRes.json()).data.dailyOutput).toHaveLength(7)

    const ntfRes = await notificationsGet(
      new NextRequest("http://localhost:3006/api/v1/notifications", {
        headers: { Authorization: `Bearer ${token}` },
      })
    )
    expect(ntfRes.status).toBe(200)
    const markRead = await notificationsPost(
      new NextRequest("http://localhost:3006/api/v1/notifications", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      })
    )
    expect(markRead.status).toBe(200)
    expect((await markRead.json()).data.unreadCount).toBe(0)
  })
})
