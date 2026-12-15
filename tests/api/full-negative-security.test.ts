import { describe, it, expect, beforeEach } from "vitest"
import { NextRequest } from "next/server"
import { POST as registerPost } from "@/app/api/v1/auth/register/route"
import { POST as verifyEmailPost } from "@/app/api/v1/auth/verify-email/route"
import { POST as loginPost } from "@/app/api/v1/auth/login/route"
import { GET as meGet } from "@/app/api/v1/auth/me/route"
import {
  GET as decksGet,
  POST as decksPost,
} from "@/app/api/v1/decks/route"
import {
  GET as deckDetailGet,
  PATCH as deckDetailPatch,
  DELETE as deckDetailDelete,
} from "@/app/api/v1/decks/[deckId]/route"
import { POST as deckCardsPost } from "@/app/api/v1/decks/[deckId]/cards/route"
import {
  PATCH as deckCardPatch,
  DELETE as deckCardDelete,
} from "@/app/api/v1/decks/[deckId]/cards/[cardId]/route"
import { GET as favoritesGet } from "@/app/api/v1/favorites/route"
import {
  GET as reviewsGet,
  POST as reviewsPost,
  PATCH as reviewsPatch,
} from "@/app/api/v1/reviews/route"
import {
  GET as adminQuestionsGet,
  POST as adminQuestionsPost,
} from "@/app/api/v1/admin/questions/route"
import {
  GET as adminUsersGet,
  PATCH as adminUsersPatch,
} from "@/app/api/v1/admin/users/route"
import { GET as adminPlansGet } from "@/app/api/v1/admin/plans/route"
import { POST as adminCouponsPost } from "@/app/api/v1/admin/coupons/route"
import { GET as adminPaymentsGet } from "@/app/api/v1/admin/payments/route"
import { POST as adminGrantPost } from "@/app/api/v1/admin/subscriptions/grant/route"
import { POST as adminCategoriesPost } from "@/app/api/v1/admin/categories/route"
import { GET as auditLogsGet } from "@/app/api/v1/audit-logs/route"
import { PATCH as resolveReportPatch } from "@/app/api/v1/reports/[id]/route"
import { POST as startAttemptPost } from "@/app/api/v1/exams/[examId]/attempts/route"
import { POST as submitAttemptPost } from "@/app/api/v1/attempts/[attemptId]/submit/route"
import { POST as messagesPost } from "@/app/api/v1/messages/route"
import { POST as communityPost } from "@/app/api/v1/community/route"
import { POST as challengesPost } from "@/app/api/v1/challenges/route"
import { POST as battlesPost } from "@/app/api/v1/battles/route"
import { POST as aiTutorPost } from "@/app/api/v1/ai-tutor/route"
import { POST as checkoutPost } from "@/app/api/v1/plans/checkout/route"
import { POST as quotePost } from "@/app/api/v1/plans/quote/route"
import { POST as cancelSubPost } from "@/app/api/v1/plans/subscription/cancel/route"
import { POST as webhookPost } from "@/app/api/v1/plans/webhook/route"
import { db } from "@/lib/server/db"
import { resetPlatformState, getPlatformState } from "@/lib/server/platform-store"
import { resetMemoryDecks } from "@/lib/server/deck-memory-store"
import { resetPlanState } from "@/lib/server/plan-service"
import { resetRateLimiter } from "@/lib/server/rate-limit"

function req(
  url: string,
  options: {
    method?: string
    token?: string
    body?: unknown
    rawBody?: string
    headers?: Record<string, string>
  } = {}
) {
  const { method = "GET", token, body, rawBody, headers = {} } = options
  const finalHeaders: Record<string, string> = { ...headers }
  if (token) finalHeaders["Authorization"] = `Bearer ${token}`
  if (body !== undefined && !finalHeaders["Content-Type"]) {
    finalHeaders["Content-Type"] = "application/json"
  }
  return new NextRequest(url, {
    method,
    headers: finalHeaders,
    body:
      rawBody !== undefined
        ? rawBody
        : body !== undefined
          ? JSON.stringify(body)
          : undefined,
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

async function registerVerifiedUser(email: string, name: string) {
  const regRes = await registerPost(
    req("http://localhost:3006/api/v1/auth/register", {
      method: "POST",
      body: { name, email, password: "Password123!" },
    })
  )
  const regJson = await regRes.json()
  await verifyEmailPost(
    req("http://localhost:3006/api/v1/auth/verify-email", {
      method: "POST",
      body: { email, otp: regJson.data.devVerificationOtp },
    })
  )
  return loginAs(email, "Password123!")
}

describe("Project-Wide A-to-Z Negative & Adversarial Test Suite", () => {
  let studentToken: string
  let studentId: string
  let adminToken: string
  let adminId: string

  beforeEach(async () => {
    resetRateLimiter()
    await db.reset({ seed: true })
    resetPlatformState()
    resetMemoryDecks()
    resetPlanState()

    const s = await loginAs("student@vittimul.com", "Student123!")
    studentToken = s.token
    studentId = s.userId
    const a = await loginAs("admin@vittimul.com", "Admin123!")
    adminToken = a.token
    adminId = a.userId
  })

  describe("1. Authentication, Tokens, Origin CSRF & Payload Bounds", () => {
    it("blocks tampered JWT, malformed Bearer header, and unauthenticated requests across protected routes", async () => {
      const badToken = "eyJhbGciOiJIUzI1NiJ9.tampered.sig"
      const endpoints = [
        () => meGet(req("http://localhost:3006/api/v1/auth/me", { token: badToken })),
        () => decksGet(req("http://localhost:3006/api/v1/decks", { token: badToken })),
        () => favoritesGet(req("http://localhost:3006/api/v1/favorites", { token: badToken })),
        () => reviewsGet(req("http://localhost:3006/api/v1/reviews", { token: badToken })),
        () => adminUsersGet(req("http://localhost:3006/api/v1/admin/users")),
        () =>
          startAttemptPost(
            req("http://localhost:3006/api/v1/exams/exam_1/attempts", {
              method: "POST",
            }),
            { params: Promise.resolve({ examId: "exam_1" }) }
          ),
      ]
      for (const invoke of endpoints) {
        const res = await invoke()
        expect(res.status).toBe(401)
        expect((await res.json()).code).toBe("UNAUTHORIZED")
      }
    })

    it("blocks Cross-Origin CSRF attacks on mutating requests while keeping GET allowed", async () => {
      const evilOrigin = await decksPost(
        req("http://localhost:3006/api/v1/decks", {
          method: "POST",
          token: studentToken,
          body: { name: "Evil Deck" },
          headers: { origin: "https://attacker.example" },
        })
      )
      expect(evilOrigin.status).toBe(403)
      expect((await evilOrigin.json()).code).toBe("CROSS_ORIGIN_FORBIDDEN")

      const nullOrigin = await decksPost(
        req("http://localhost:3006/api/v1/decks", {
          method: "POST",
          token: studentToken,
          body: { name: "Null Origin" },
          headers: { origin: "null" },
        })
      )
      expect(nullOrigin.status).toBe(403)

      const crossSiteFetch = await reviewsPatch(
        req("http://localhost:3006/api/v1/reviews", {
          method: "PATCH",
          token: studentToken,
          body: { questionId: "q1", isBookmarked: true },
          headers: { "sec-fetch-site": "cross-site" },
        })
      )
      expect(crossSiteFetch.status).toBe(403)
      expect((await crossSiteFetch.json()).code).toBe("CROSS_ORIGIN_FORBIDDEN")
    })
  })

  describe("2. Anki Decks, Manual Flashcards, Import & Favorites (IDOR, Validation, Anti-Cheat)", () => {
    it("rejects malformed deck & card inputs and duplicate deck names", async () => {
      // Empty name & invalid hex color
      const badDeck = await decksPost(
        req("http://localhost:3006/api/v1/decks", {
          method: "POST",
          token: studentToken,
          body: { name: "   ", accentColor: "red" },
        })
      )
      expect(badDeck.status).toBe(400)

      // Non-existent categoryId
      const badCatDeck = await decksPost(
        req("http://localhost:3006/api/v1/decks", {
          method: "POST",
          token: studentToken,
          body: { name: "Valid Name", categoryId: "cat_does_not_exist" },
        })
      )
      expect(badCatDeck.status).toBe(400)
      expect((await badCatDeck.json()).code).toBe("INVALID_CATEGORY")

      // Create valid deck
      const ok = await decksPost(
        req("http://localhost:3006/api/v1/decks", {
          method: "POST",
          token: studentToken,
          body: { name: "BCS Constitution" },
        })
      )
      expect(ok.status).toBe(201)
      const deckId = (await ok.json()).data.deck.id as string

      // Duplicate deck name -> 409
      const dup = await decksPost(
        req("http://localhost:3006/api/v1/decks", {
          method: "POST",
          token: studentToken,
          body: { name: "BCS Constitution" },
        })
      )
      expect(dup.status).toBe(409)
      expect((await dup.json()).code).toBe("DECK_NAME_EXISTS")

      // Empty manual flashcard back -> 400
      const emptyCard = await deckCardsPost(
        req(`http://localhost:3006/api/v1/decks/${deckId}/cards`, {
          method: "POST",
          token: studentToken,
          body: { mode: "MANUAL", front: "Article 7?", back: "   " },
        }),
        { params: Promise.resolve({ deckId }) }
      )
      expect(emptyCard.status).toBe(400)

      // Non-existent questionId -> 404
      const missingQ = await deckCardsPost(
        req(`http://localhost:3006/api/v1/decks/${deckId}/cards`, {
          method: "POST",
          token: studentToken,
          body: { mode: "QUESTION", questionId: "q_nonexistent_999" },
        }),
        { params: Promise.resolve({ deckId }) }
      )
      expect(missingQ.status).toBe(404)

      // Valid MCQ add, then attempt to edit immutable MCQ text -> 400 IMMUTABLE_MCQ_CARD
      const state = getPlatformState()
      const pubQ = state.questions.find((q) => q.status === "PUBLISHED")!
      const addedMcq = await deckCardsPost(
        req(`http://localhost:3006/api/v1/decks/${deckId}/cards`, {
          method: "POST",
          token: studentToken,
          body: { mode: "QUESTION", questionId: pubQ.id },
        }),
        { params: Promise.resolve({ deckId }) }
      )
      expect(addedMcq.status).toBe(201)
      const mcqCardId = (await addedMcq.json()).data.card.id as string

      const editMcq = await deckCardPatch(
        req(`http://localhost:3006/api/v1/decks/${deckId}/cards/${mcqCardId}`, {
          method: "PATCH",
          token: studentToken,
          body: { front: "Tampered question?" },
        }),
        { params: Promise.resolve({ deckId, cardId: mcqCardId }) }
      )
      expect(editMcq.status).toBe(400)
      expect((await editMcq.json()).code).toBe("IMMUTABLE_MCQ_CARD")

      // Invalid FSRS rating (5) -> 400
      const badRating = await deckCardPatch(
        req(`http://localhost:3006/api/v1/decks/${deckId}/cards/${mcqCardId}`, {
          method: "PATCH",
          token: studentToken,
          body: { rating: 5 },
        }),
        { params: Promise.resolve({ deckId, cardId: mcqCardId }) }
      )
      expect(badRating.status).toBe(400)
    })

    it("prevents cross-user IDOR across all Deck & Card endpoints", async () => {
      const attacker = await registerVerifiedUser(
        "attacker@vittimul.com",
        "Attacker"
      )

      // Victim creates deck + card
      const victimDeckRes = await decksPost(
        req("http://localhost:3006/api/v1/decks", {
          method: "POST",
          token: studentToken,
          body: { name: "Victim Private Deck" },
        })
      )
      const victimDeckId = (await victimDeckRes.json()).data.deck.id as string

      const victimCardRes = await deckCardsPost(
        req(`http://localhost:3006/api/v1/decks/${victimDeckId}/cards`, {
          method: "POST",
          token: studentToken,
          body: { mode: "MANUAL", front: "Secret Front", back: "Secret Back" },
        }),
        { params: Promise.resolve({ deckId: victimDeckId }) }
      )
      const victimCardId = (await victimCardRes.json()).data.card.id as string

      // Attacker creates own deck for move test
      const atkDeckRes = await decksPost(
        req("http://localhost:3006/api/v1/decks", {
          method: "POST",
          token: attacker.token,
          body: { name: "Attacker Deck" },
        })
      )
      const atkDeckId = (await atkDeckRes.json()).data.deck.id as string

      // Attacker tries every IDOR vector -> all 404
      expect(
        (
          await deckDetailGet(
            req(`http://localhost:3006/api/v1/decks/${victimDeckId}`, {
              token: attacker.token,
            }),
            { params: Promise.resolve({ deckId: victimDeckId }) }
          )
        ).status
      ).toBe(404)

      expect(
        (
          await deckDetailPatch(
            req(`http://localhost:3006/api/v1/decks/${victimDeckId}`, {
              method: "PATCH",
              token: attacker.token,
              body: { name: "Hijacked" },
            }),
            { params: Promise.resolve({ deckId: victimDeckId }) }
          )
        ).status
      ).toBe(404)

      expect(
        (
          await deckDetailDelete(
            req(`http://localhost:3006/api/v1/decks/${victimDeckId}`, {
              method: "DELETE",
              token: attacker.token,
            }),
            { params: Promise.resolve({ deckId: victimDeckId }) }
          )
        ).status
      ).toBe(404)

      expect(
        (
          await deckCardsPost(
            req(`http://localhost:3006/api/v1/decks/${victimDeckId}/cards`, {
              method: "POST",
              token: attacker.token,
              body: { mode: "MANUAL", front: "X", back: "Y" },
            }),
            { params: Promise.resolve({ deckId: victimDeckId }) }
          )
        ).status
      ).toBe(404)

      expect(
        (
          await deckCardPatch(
            req(
              `http://localhost:3006/api/v1/decks/${victimDeckId}/cards/${victimCardId}`,
              {
                method: "PATCH",
                token: attacker.token,
                body: { targetDeckId: atkDeckId },
              }
            ),
            { params: Promise.resolve({ deckId: victimDeckId, cardId: victimCardId }) }
          )
        ).status
      ).toBe(404)

      expect(
        (
          await deckCardDelete(
            req(
              `http://localhost:3006/api/v1/decks/${victimDeckId}/cards/${victimCardId}`,
              { method: "DELETE", token: attacker.token }
            ),
            { params: Promise.resolve({ deckId: victimDeckId, cardId: victimCardId }) }
          )
        ).status
      ).toBe(404)

      // Victim also cannot move own card into Attacker's deck
      const crossMove = await deckCardPatch(
        req(
          `http://localhost:3006/api/v1/decks/${victimDeckId}/cards/${victimCardId}`,
          {
            method: "PATCH",
            token: studentToken,
            body: { targetDeckId: atkDeckId },
          }
        ),
        { params: Promise.resolve({ deckId: victimDeckId, cardId: victimCardId }) }
      )
      expect(crossMove.status).toBe(404)
    })

    it("enforces anti-cheat lock on Favorites, Reviews, and MCQ Decks during active Live Exam", async () => {
      const state = getPlatformState()
      const liveExam = state.exams.find((e) => e.type === "LIVE_MODEL_TEST")!
      const pubQ = state.questions.find((q) => q.status === "PUBLISHED")!

      // Add MCQ to a deck + favorite it before starting exam
      const deckRes = await decksPost(
        req("http://localhost:3006/api/v1/decks", {
          method: "POST",
          token: studentToken,
          body: { name: "Pre-Exam Deck" },
        })
      )
      const deckId = (await deckRes.json()).data.deck.id as string
      const cardRes = await deckCardsPost(
        req(`http://localhost:3006/api/v1/decks/${deckId}/cards`, {
          method: "POST",
          token: studentToken,
          body: { mode: "QUESTION", questionId: pubQ.id },
        }),
        { params: Promise.resolve({ deckId }) }
      )
      const cardId = (await cardRes.json()).data.card.id as string

      // Start live exam
      const start = await startAttemptPost(
        req(`http://localhost:3006/api/v1/exams/${liveExam.id}/attempts`, {
          method: "POST",
          token: studentToken,
        }),
        { params: Promise.resolve({ examId: liveExam.id }) }
      )
      expect(start.status).toBe(201)

      // All answer-exposing endpoints must block with 403 LIVE_EXAM_IN_PROGRESS
      const favBlocked = await favoritesGet(
        req("http://localhost:3006/api/v1/favorites", { token: studentToken })
      )
      expect(favBlocked.status).toBe(403)
      expect((await favBlocked.json()).code).toBe("LIVE_EXAM_IN_PROGRESS")

      const revBlocked = await reviewsGet(
        req("http://localhost:3006/api/v1/reviews", { token: studentToken })
      )
      expect(revBlocked.status).toBe(403)
      expect((await revBlocked.json()).code).toBe("LIVE_EXAM_IN_PROGRESS")

      const deckStudyBlocked = await deckDetailGet(
        req(`http://localhost:3006/api/v1/decks/${deckId}?view=study`, {
          token: studentToken,
        }),
        { params: Promise.resolve({ deckId }) }
      )
      expect(deckStudyBlocked.status).toBe(403)
      expect((await deckStudyBlocked.json()).code).toBe("LIVE_EXAM_IN_PROGRESS")

      const rateBlocked = await deckCardPatch(
        req(`http://localhost:3006/api/v1/decks/${deckId}/cards/${cardId}`, {
          method: "PATCH",
          token: studentToken,
          body: { rating: 3 },
        }),
        { params: Promise.resolve({ deckId, cardId }) }
      )
      expect(rateBlocked.status).toBe(403)
      expect((await rateBlocked.json()).code).toBe("LIVE_EXAM_IN_PROGRESS")

      // Bookmarking (no answers returned) IS still allowed mid-exam
      const bookmarkOk = await reviewsPatch(
        req("http://localhost:3006/api/v1/reviews", {
          method: "PATCH",
          token: studentToken,
          body: { questionId: pubQ.id, isBookmarked: true },
        })
      )
      expect(bookmarkOk.status).toBe(200)
    })
  })

  describe("3. RBAC Matrix: Student vs Teacher vs Admin Privilege Boundaries", () => {
    it("blocks STUDENT from all staff/admin endpoints and blocks TEACHER from admin-only endpoints", async () => {
      const teacher = await registerVerifiedUser(
        "teacher@vittimul.com",
        "Demo Teacher"
      )
      // Admin promotes user to TEACHER
      const promote = await adminUsersPatch(
        req("http://localhost:3006/api/v1/admin/users", {
          method: "PATCH",
          token: adminToken,
          body: { id: teacher.userId, role: "TEACHER" },
        })
      )
      expect(promote.status).toBe(200)
      const teacherAuth = await loginAs("teacher@vittimul.com", "Password123!")

      // STUDENT blocked from staff & admin endpoints (403)
      const studentDeniedCalls = [
        () =>
          adminQuestionsGet(
            req("http://localhost:3006/api/v1/admin/questions", {
              token: studentToken,
            })
          ),
        () =>
          adminUsersGet(
            req("http://localhost:3006/api/v1/admin/users", {
              token: studentToken,
            })
          ),
        () =>
          adminPlansGet(
            req("http://localhost:3006/api/v1/admin/plans", {
              token: studentToken,
            })
          ),
        () =>
          adminPaymentsGet(
            req("http://localhost:3006/api/v1/admin/payments", {
              token: studentToken,
            })
          ),
        () =>
          auditLogsGet(
            req("http://localhost:3006/api/v1/audit-logs", {
              token: studentToken,
            })
          ),
        () =>
          resolveReportPatch(
            req("http://localhost:3006/api/v1/reports/rep_1", {
              method: "PATCH",
              token: studentToken,
              body: { status: "RESOLVED", resolutionNote: "Hacked" },
            }),
            { params: Promise.resolve({ id: "rep_1" }) }
          ),
      ]
      for (const call of studentDeniedCalls) {
        expect((await call()).status).toBe(403)
      }

      // TEACHER allowed to read staff questions, but DENIED from admin-only routes (403)
      const teacherQuestions = await adminQuestionsGet(
        req("http://localhost:3006/api/v1/admin/questions", {
          token: teacherAuth.token,
        })
      )
      expect(teacherQuestions.status).toBe(200)

      const teacherDeniedAdminOnly = [
        () =>
          adminUsersGet(
            req("http://localhost:3006/api/v1/admin/users", {
              token: teacherAuth.token,
            })
          ),
        () =>
          adminPlansGet(
            req("http://localhost:3006/api/v1/admin/plans", {
              token: teacherAuth.token,
            })
          ),
        () =>
          adminCouponsPost(
            req("http://localhost:3006/api/v1/admin/coupons", {
              method: "POST",
              token: teacherAuth.token,
              body: {
                code: "HACK99",
                title: "Unauthorized",
                discountType: "PERCENT",
                discountValue: 99,
              },
            })
          ),
        () =>
          adminPaymentsGet(
            req("http://localhost:3006/api/v1/admin/payments", {
              token: teacherAuth.token,
            })
          ),
        () =>
          adminGrantPost(
            req("http://localhost:3006/api/v1/admin/subscriptions/grant", {
              method: "POST",
              token: teacherAuth.token,
              body: {
                userEmail: "teacher@vittimul.com",
                planId: "plan_ultimate",
                billingCycle: "LIFETIME",
              },
            })
          ),
        () =>
          adminCategoriesPost(
            req("http://localhost:3006/api/v1/admin/categories", {
              method: "POST",
              token: teacherAuth.token,
              body: { name: "Illegal Cat", code: "BADCAT" },
            })
          ),
        () =>
          auditLogsGet(
            req("http://localhost:3006/api/v1/audit-logs", {
              token: teacherAuth.token,
            })
          ),
      ]
      for (const call of teacherDeniedAdminOnly) {
        expect((await call()).status).toBe(403)
      }

      // Admin cannot suspend or demote themselves
      const selfSuspend = await adminUsersPatch(
        req("http://localhost:3006/api/v1/admin/users", {
          method: "PATCH",
          token: adminToken,
          body: { id: adminId, isActive: false },
        })
      )
      expect(selfSuspend.status).toBe(400)
      expect((await selfSuspend.json()).code).toBe("SELF_SUSPEND_FORBIDDEN")

      const selfDemote = await adminUsersPatch(
        req("http://localhost:3006/api/v1/admin/users", {
          method: "PATCH",
          token: adminToken,
          body: { id: adminId, role: "STUDENT" },
        })
      )
      expect(selfDemote.status).toBe(400)
      expect((await selfDemote.json()).code).toBe("SELF_DEMOTE_FORBIDDEN")

      // Confirm admin is NOT allowed to assign SUPER_ADMIN via /admin/users
      const escalateSuper = await adminUsersPatch(
        req("http://localhost:3006/api/v1/admin/users", {
          method: "PATCH",
          token: adminToken,
          body: { id: studentId, role: "SUPER_ADMIN" },
        })
      )
      expect(escalateSuper.status).toBe(400)
    })
  })

  describe("4. Domain Validation, Tampering & Cross-User Isolation Across Hub & Billing", () => {
    it("blocks tampered attempt submissions, non-existent targets, and cross-user chat/community spoofing", async () => {
      const state = getPlatformState()
      const practiceExam = state.exams.find((e) => e.type === "PRACTICE")!
      const start = await startAttemptPost(
        req(`http://localhost:3006/api/v1/exams/${practiceExam.id}/attempts`, {
          method: "POST",
          token: studentToken,
        }),
        { params: Promise.resolve({ examId: practiceExam.id }) }
      )
      const attemptId = (await start.json()).data.attempt.id as string

      // Invalid optionKey "Z" -> 400
      const badOption = await submitAttemptPost(
        req(`http://localhost:3006/api/v1/attempts/${attemptId}/submit`, {
          method: "POST",
          token: studentToken,
          body: {
            answers: [
              {
                questionId: "q1",
                selectedOptionKey: "Z",
                firstSelectedOptionKey: "Z",
              },
            ],
          },
        }),
        { params: Promise.resolve({ attemptId }) }
      )
      expect(badOption.status).toBe(400)

      // Starting non-existent exam -> 404
      const missingExam = await startAttemptPost(
        req("http://localhost:3006/api/v1/exams/exam_missing_xyz/attempts", {
          method: "POST",
          token: studentToken,
        }),
        { params: Promise.resolve({ examId: "exam_missing_xyz" }) }
      )
      expect(missingExam.status).toBe(404)

      // Message to non-existent/other user's thread -> 404
      const badThread = await messagesPost(
        req("http://localhost:3006/api/v1/messages", {
          method: "POST",
          token: studentToken,
          body: { threadId: "thr_other_user_999", content: "Hello" },
        })
      )
      expect(badThread.status).toBe(404)

      // Community like on non-existent post -> 404; short post -> 400
      const badPost = await communityPost(
        req("http://localhost:3006/api/v1/community", {
          method: "POST",
          token: studentToken,
          body: { action: "TOGGLE_LIKE", postId: "post_missing_999" },
        })
      )
      expect(badPost.status).toBe(404)

      const shortPost = await communityPost(
        req("http://localhost:3006/api/v1/community", {
          method: "POST",
          token: studentToken,
          body: { action: "CREATE_POST", content: "hi" },
        })
      )
      expect(shortPost.status).toBe(400)

      // Challenge for non-existent exam -> 404
      const badChallenge = await challengesPost(
        req("http://localhost:3006/api/v1/challenges", {
          method: "POST",
          token: studentToken,
          body: { examId: "exam_none_999" },
        })
      )
      expect(badChallenge.status).toBe(404)

      // Battle score > 100 -> 400
      const badBattle = await battlesPost(
        req("http://localhost:3006/api/v1/battles", {
          method: "POST",
          token: studentToken,
          body: {
            action: "COMPLETE",
            opponentName: "Bot",
            opponentHandle: "@bot",
            subjectName: "ICT",
            topicName: "DB",
            questionCount: 5,
            userScore: 999,
            opponentScore: 1,
          },
        })
      )
      expect(badBattle.status).toBe(400)

      // Invalid review rating -> 400
      const badReview = await reviewsPost(
        req("http://localhost:3006/api/v1/reviews", {
          method: "POST",
          token: studentToken,
          body: { questionId: "q1", rating: 9 },
        })
      )
      expect(badReview.status).toBe(400)

      // Invalid admin question (2 correct answers) -> 400
      const twoCorrectQ = await adminQuestionsPost(
        req("http://localhost:3006/api/v1/admin/questions", {
          method: "POST",
          token: adminToken,
          body: {
            topicId: "top_1",
            statement: "Which option is the single correct one?",
            explanation: "Testing validation rule.",
            difficulty: 2,
            options: [
              { optionKey: "A", label: "Opt A", isCorrect: true },
              { optionKey: "B", label: "Opt B", isCorrect: true },
              { optionKey: "C", label: "Opt C", isCorrect: false },
              { optionKey: "D", label: "Opt D", isCorrect: false },
            ],
          },
        })
      )
      expect(twoCorrectQ.status).toBe(400)

      // AI tutor empty message -> 400
      const emptyTutor = await aiTutorPost(
        req("http://localhost:3006/api/v1/ai-tutor", {
          method: "POST",
          token: studentToken,
          body: { action: "SEND_MESSAGE", message: "  " },
        })
      )
      expect(emptyTutor.status).toBe(400)
    })

    it("rejects negative billing inputs, invalid quotes, oversized webhooks, and missing subscriptions", async () => {
      // Non-existent plan quote -> 404
      const missingPlan = await quotePost(
        req("http://localhost:3006/api/v1/plans/quote", {
          method: "POST",
          token: studentToken,
          body: { planId: "plan_fake", billingCycle: "MONTHLY" },
        })
      )
      expect(missingPlan.status).toBe(404)

      // Attempting BKASH checkout without TrxID -> 400
      const missingTrx = await checkoutPost(
        req("http://localhost:3006/api/v1/plans/checkout", {
          method: "POST",
          token: studentToken,
          body: {
            planId: "plan_pro",
            billingCycle: "MONTHLY",
            paymentMethod: "BKASH",
            senderNumber: "01712345678",
          },
        })
      )
      expect(missingTrx.status).toBe(400)

      // Cancelling when user only has FREE tier -> 404 NO_ACTIVE_SUBSCRIPTION
      const cancelFree = await cancelSubPost(
        req("http://localhost:3006/api/v1/plans/subscription/cancel", {
          method: "POST",
          token: studentToken,
          body: { reason: "No paid sub" },
        })
      )
      expect(cancelFree.status).toBe(404)
      expect((await cancelFree.json()).code).toBe("NO_ACTIVE_SUBSCRIPTION")

      // Granting subscription to non-existent user -> 404
      const grantGhost = await adminGrantPost(
        req("http://localhost:3006/api/v1/admin/subscriptions/grant", {
          method: "POST",
          token: adminToken,
          body: {
            userEmail: "ghost@vittimul.com",
            planId: "plan_pro",
            billingCycle: "MONTHLY",
          },
        })
      )
      expect(grantGhost.status).toBe(404)

      // Webhook > 64KB rejected -> 400
      const bigWebhook = await webhookPost(
        req("http://localhost:3006/api/v1/plans/webhook", {
          method: "POST",
          rawBody: "x".repeat(70_000),
          headers: { "Content-Type": "application/json" },
        })
      )
      expect(bigWebhook.status).toBe(400)

      // Webhook fail-closed when secret unconfigured -> 503, and 401 on missing/bad signature when configured
      const prevSecret = process.env.PAYMENT_WEBHOOK_SECRET
      delete process.env.PAYMENT_WEBHOOK_SECRET
      const unconfiguredWebhook = await webhookPost(
        req("http://localhost:3006/api/v1/plans/webhook", {
          method: "POST",
          body: {
            eventId: "evt_no_cfg_1",
            provider: "SSLCOMMERZ",
            eventType: "PAYMENT_SUCCEEDED",
            invoiceNumber: "INV-0001",
            gatewayReference: "REF-1234",
            amountPaisa: 29900,
          },
        })
      )
      expect(unconfiguredWebhook.status).toBe(503)

      try {
        process.env.PAYMENT_WEBHOOK_SECRET = "test_webhook_secret_123456"
        const noSigWebhook = await webhookPost(
          req("http://localhost:3006/api/v1/plans/webhook", {
            method: "POST",
            body: {
              eventId: "evt_no_sig_1",
              provider: "SSLCOMMERZ",
              eventType: "PAYMENT_SUCCEEDED",
              invoiceNumber: "INV-0001",
              gatewayReference: "REF-1234",
              amountPaisa: 29900,
            },
          })
        )
        expect(noSigWebhook.status).toBe(401)
      } finally {
        if (prevSecret === undefined) delete process.env.PAYMENT_WEBHOOK_SECRET
        else process.env.PAYMENT_WEBHOOK_SECRET = prevSecret
      }
    })
  })
})
