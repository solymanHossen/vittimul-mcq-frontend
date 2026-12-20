import { beforeEach, describe, expect, it } from "vitest"
import { NextRequest } from "next/server"
import { POST as loginPost } from "@/app/api/v1/auth/login/route"
import {
  GET as adminExamsGet,
  POST as adminExamsPost,
  PATCH as adminExamsPatch,
} from "@/app/api/v1/admin/exams/route"
import { GET as examsListGet } from "@/app/api/v1/exams/route"
import { GET as curriculumGet } from "@/app/api/v1/curriculum/route"
import { POST as videoProgressPost } from "@/app/api/v1/videos/[videoId]/progress/route"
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

describe("Exam ↔ Study Material Linking, Video Filtering & Watched Progress", () => {
  beforeEach(async () => {
    resetRateLimiter()
    await db.reset({ seed: true })
    resetPlatformState()
    resetPlanState()
  })

  it("allows Admin to link Study Material subject + YouTube video to an exam, filters videos by examId, and marks videos as Watched", async () => {
    const adminToken = await loginAs("admin@vittimul.com", "Admin123!")
    const studentToken = await loginAs("student@vittimul.com", "Student123!")

    // 1. Admin creates an exam with linked Study Material Subject + direct YouTube Video Lesson
    const createRes = await adminExamsPost(
      req("http://localhost:3006/api/v1/admin/exams", {
        method: "POST",
        token: adminToken,
        body: {
          title: "48th BCS Constitution & Affairs Mega Live",
          type: "LIVE_MODEL_TEST",
          categoryId: "BCS",
          subjectId: "sub_bd",
          durationMin: 30,
          marksPerCorrectCenti: 100,
          negativeMarkCenti: 25,
          youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
          videoTitle: "Constitution Full Revision Class",
          videoDurationSec: 120,
          requireVideoBeforeExam: false,
          minVideoWatchPercent: 80,
        },
      })
    )
    expect(createRes.status).toBe(201)
    const createdExam = (await createRes.json()).data.exam
    expect(createdExam.subjectId).toBe("sub_bd")
    expect(createdExam.subjectName).toBe("Bangladesh Affairs")
    expect(createdExam.videoLesson?.youtubeVideoId).toBe("dQw4w9WgXcQ")

    // 2. Admin list returns linked subject metadata
    const adminListRes = await adminExamsGet(
      req("http://localhost:3006/api/v1/admin/exams", { token: adminToken })
    )
    expect(adminListRes.status).toBe(200)
    const adminExams = (await adminListRes.json()).data.exams as Array<{
      id: string
      subjectId: string | null
      subjectName: string | null
    }>
    const listedExam = adminExams.find((e) => e.id === createdExam.id)
    expect(listedExam?.subjectId).toBe("sub_bd")
    expect(listedExam?.subjectName).toBe("Bangladesh Affairs")

    // 3. Student exams catalog returns subject metadata, video count & 0% initial watch progress
    const studentExamsRes = await examsListGet(
      req("http://localhost:3006/api/v1/exams?tab=ALL&page=1&pageSize=20", {
        token: studentToken,
      })
    )
    expect(studentExamsRes.status).toBe(200)
    const studentExam = (
      (await studentExamsRes.json()).data.exams as Array<{
        id: string
        subjectId: string | null
        subjectName: string | null
        videoWatchedPercent: number | null
        studyMaterialVideoCount: number
      }>
    ).find((e) => e.id === createdExam.id)
    expect(studentExam?.subjectId).toBe("sub_bd")
    expect(studentExam?.subjectName).toBe("Bangladesh Affairs")
    expect(studentExam?.videoWatchedPercent).toBe(0)
    expect(studentExam?.studyMaterialVideoCount).toBeGreaterThanOrEqual(2)

    // 4. Curriculum API filtered by examId returns direct video FIRST + linked subject videos + linkedExams option
    const filteredCurrRes = await curriculumGet(
      req(
        `http://localhost:3006/api/v1/curriculum?examId=${encodeURIComponent(createdExam.id)}`,
        { token: studentToken }
      )
    )
    expect(filteredCurrRes.status).toBe(200)
    const filteredCurr = (await filteredCurrRes.json()).data
    expect(
      (filteredCurr.linkedExams as Array<{ id: string }>).some(
        (ex) => ex.id === createdExam.id
      )
    ).toBe(true)
    expect(filteredCurr.videoItems.length).toBeGreaterThanOrEqual(2)
    expect(filteredCurr.videoItems[0].id).toBe(createdExam.videoLesson.id)
    expect(filteredCurr.videoItems[0].subjectId).toBe("sub_bd")

    // 5. Student watches the direct YouTube video across verified heartbeat intervals to >= 80%
    const vidId = createdExam.videoLesson.id as string
    for (let step = 1; step <= 4; step++) {
      const progressRes = await videoProgressPost(
        req(`http://localhost:3006/api/v1/videos/${vidId}/progress`, {
          method: "POST",
          token: studentToken,
          body: {
            watchedDeltaSec: 25,
            currentTimeSec: step * 25,
            durationSec: 120,
            ended: step === 4,
          },
        }),
        { params: Promise.resolve({ videoId: vidId }) }
      )
      expect(progressRes.status).toBe(200)
    }

    // 6. Both /curriculum?examId=... and /exams now report Watched progress (>= 80% & completedAtMs)
    const afterCurrRes = await curriculumGet(
      req(
        `http://localhost:3006/api/v1/curriculum?examId=${encodeURIComponent(createdExam.id)}`,
        { token: studentToken }
      )
    )
    const afterCurr = (await afterCurrRes.json()).data
    expect(afterCurr.videoProgress[vidId]?.watchPercent).toBeGreaterThanOrEqual(
      80
    )
    expect(afterCurr.videoProgress[vidId]?.completedAtMs).not.toBeNull()

    const afterExamsRes = await examsListGet(
      req("http://localhost:3006/api/v1/exams?tab=ALL&page=1&pageSize=20", {
        token: studentToken,
      })
    )
    const afterStudentExam = (
      (await afterExamsRes.json()).data.exams as Array<{
        id: string
        videoWatchedPercent: number | null
      }>
    ).find((e) => e.id === createdExam.id)
    expect(afterStudentExam?.videoWatchedPercent).toBeGreaterThanOrEqual(80)

    // 7. Student takes and submits the linked exam — Study Materials API reports exact attempt count & overview stats
    const startRes = await startAttemptPost(
      req(`http://localhost:3006/api/v1/exams/${createdExam.id}/attempts`, {
        method: "POST",
        token: studentToken,
      }),
      { params: Promise.resolve({ examId: createdExam.id }) }
    )
    expect(startRes.status).toBe(201)
    const attempt = (await startRes.json()).data.attempt
    const submitRes = await submitAttemptPost(
      req(`http://localhost:3006/api/v1/attempts/${attempt.id}/submit`, {
        method: "POST",
        token: studentToken,
        body: {
          answers: attempt.questions.map((q: { questionId: string }) => ({
            questionId: q.questionId,
            selectedOptionKey: "A",
            firstSelectedOptionKey: "A",
            confidence: "SURE",
            timeSpentSec: 5,
          })),
        },
      }),
      { params: Promise.resolve({ attemptId: attempt.id }) }
    )
    expect(submitRes.status).toBe(200)

    const statsCurrRes = await curriculumGet(
      req(
        `http://localhost:3006/api/v1/curriculum?examId=${encodeURIComponent(createdExam.id)}`,
        { token: studentToken }
      )
    )
    const statsCurr = (await statsCurrRes.json()).data
    expect(statsCurr.examAttempts[createdExam.id]?.attemptCount).toBe(1)
    expect(statsCurr.videoAttempts[vidId]?.attemptCount).toBeGreaterThanOrEqual(
      1
    )
    expect(statsCurr.subjectAttempts.sub_bd?.attemptCount).toBeGreaterThanOrEqual(
      1
    )
    expect(statsCurr.studyStats.totalCompletedAttempts).toBeGreaterThanOrEqual(1)
    expect(statsCurr.studyStats.uniqueExamsTaken).toBeGreaterThanOrEqual(1)
    expect(statsCurr.studyStats.videosWatched).toBeGreaterThanOrEqual(1)

    // 8. Admin can update ONLY subjectId via PATCH without clobbering the attached YouTube video
    const patchRes = await adminExamsPatch(
      req("http://localhost:3006/api/v1/admin/exams", {
        method: "PATCH",
        token: adminToken,
        body: {
          id: createdExam.id,
          subjectId: "sub_bn",
        },
      })
    )
    expect(patchRes.status).toBe(200)
    const patched = (await patchRes.json()).data
    expect(patched.subjectId).toBe("sub_bn")
    expect(patched.subjectName).toBe("Bangla Language & Literature")
    expect(patched.videoLesson?.id).toBe(vidId)
  })
})
