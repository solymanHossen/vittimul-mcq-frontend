import { describe, expect, it } from "vitest"
import {
  adminArchiveExamFormSchema,
  adminCategoryFormSchema,
  adminCouponFormSchema,
  adminCurriculumVideoFormSchema,
  adminDirectGrantFormSchema,
  adminExamFormSchema,
  adminOrderDecisionFormSchema,
  adminPaperFormSchema,
  adminQuestionFormSchema,
  adminVideoGateFormSchema,
  buildAdminPlanFormSchema,
  buildChangePasswordFormSchema,
  buildCheckoutPaymentFormSchema,
  communityCommentFormSchema,
  communityPostFormSchema,
  communityReelFormSchema,
  dailyGoalFormSchema,
  dashboardCustomizePracticeFormSchema,
  deckFormSchema,
  joinChallengeFormSchema,
  manualCardFormSchema,
  phoneRequestFormSchema,
  phoneVerifyFormSchema,
  profileUpdateFormSchema,
  quickCreateDeckFormSchema,
  quickPracticeSessionFormSchema,
  registerMobileRequestFormSchema,
  reportQuestionFormSchema,
} from "@/lib/validators/forms"

describe("Centralized React Hook Form Zod schemas", () => {
  describe("Student workspace & study tools", () => {
    it("validates Bangla report details length", () => {
      const short = reportQuestionFormSchema.safeParse({
        reason: "WRONG_ANSWER",
        details: "ভুল",
      })
      expect(short.success).toBe(false)

      const valid = reportQuestionFormSchema.safeParse({
        reason: "TYPO",
        details: "অপশন খ তে বানান ভুল আছে।",
      })
      expect(valid.success).toBe(true)
    })

    it("preserves exact required error messages for deck and card dialogs", () => {
      const deckRes = deckFormSchema.safeParse({
        name: "   ",
        description: "",
        categoryId: "",
        accentColor: "#0074F8",
        iconKey: "layers",
      })
      expect(deckRes.success).toBe(false)
      if (!deckRes.success) {
        expect(deckRes.error.issues[0]?.message).toBe(
          "Please enter a deck name."
        )
      }

      expect(quickCreateDeckFormSchema.safeParse({ name: "" }).success).toBe(
        false
      )

      const cardRes = manualCardFormSchema.safeParse({
        front: "Question",
        back: "   ",
        note: "",
      })
      expect(cardRes.success).toBe(false)
      if (!cardRes.success) {
        expect(cardRes.error.issues[0]?.message).toBe(
          "Both Front and Back are required."
        )
      }
    })

    it("validates daily goal whole number bounds (5–300)", () => {
      expect(dailyGoalFormSchema.safeParse({ goal: "4" }).success).toBe(false)
      expect(dailyGoalFormSchema.safeParse({ goal: "301" }).success).toBe(false)
      expect(dailyGoalFormSchema.safeParse({ goal: "25.5" }).success).toBe(
        false
      )
      expect(dailyGoalFormSchema.safeParse({ goal: "25" }).success).toBe(true)
    })

    it("validates quick practice, dashboard customize, challenges, and community forms", () => {
      expect(
        quickPracticeSessionFormSchema.safeParse({
          subjectId: "ALL",
          topicId: "ALL",
          difficulty: "4",
          questionCount: "100",
        }).success
      ).toBe(true)
      expect(
        quickPracticeSessionFormSchema.safeParse({
          subjectId: "ALL",
          topicId: "ALL",
          difficulty: "2",
          questionCount: "0",
        }).success
      ).toBe(false)

      expect(
        dashboardCustomizePracticeFormSchema.safeParse({
          mode: "WEAKEST",
          topicId: "t1",
          questionCount: 15,
        }).success
      ).toBe(true)
      expect(
        dashboardCustomizePracticeFormSchema.safeParse({
          mode: "MIXED",
          topicId: "",
          questionCount: 3,
        }).success
      ).toBe(false)

      expect(
        joinChallengeFormSchema.safeParse({ inviteCode: "AB" }).success
      ).toBe(false)
      expect(
        joinChallengeFormSchema.safeParse({ inviteCode: "BCS48" }).success
      ).toBe(true)

      expect(communityPostFormSchema.safeParse({ content: "hi" }).success).toBe(
        false
      )
      expect(
        communityReelFormSchema.safeParse({
          subject: "GK",
          title: "1971 Tip",
          tip: "Remember the 11 sectors carefully.",
        }).success
      ).toBe(true)
      expect(
        communityCommentFormSchema.safeParse({ content: "a" }).success
      ).toBe(false)
    })
  })

  describe("Account, phone OTP, password, and checkout", () => {
    it("allows blank optional email on profile update and rejects malformed email", () => {
      expect(
        profileUpdateFormSchema.safeParse({ name: "Solyman", email: "" })
          .success
      ).toBe(true)
      expect(
        profileUpdateFormSchema.safeParse({
          name: "Solyman",
          email: "not-an-email",
        }).success
      ).toBe(false)
    })

    it("normalizes Bangladesh phone numbers and checks 6-digit OTP", () => {
      expect(
        phoneRequestFormSchema.safeParse({
          dialCode: "+880",
          rawPhone: "01712345678",
        }).success
      ).toBe(true)
      expect(
        phoneRequestFormSchema.safeParse({
          dialCode: "+880",
          rawPhone: "123",
        }).success
      ).toBe(false)
      expect(
        registerMobileRequestFormSchema.safeParse({
          name: "A",
          dialCode: "+880",
          rawPhone: "01712345678",
        }).success
      ).toBe(false)
      expect(
        registerMobileRequestFormSchema.safeParse({
          name: "Solyman",
          dialCode: "+880",
          rawPhone: "01712345678",
        }).success
      ).toBe(true)

      expect(phoneVerifyFormSchema.safeParse({ otp: "12345" }).success).toBe(
        false
      )
      expect(phoneVerifyFormSchema.safeParse({ otp: "123456" }).success).toBe(
        true
      )
    })

    it("enforces currentPassword when hasPassword=true and confirmation match", () => {
      const schemaWithPassword = buildChangePasswordFormSchema(true)
      expect(
        schemaWithPassword.safeParse({
          currentPassword: "",
          newPassword: "NewPassword1",
          confirmPassword: "NewPassword1",
        }).success
      ).toBe(false)
      expect(
        schemaWithPassword.safeParse({
          currentPassword: "OldPassword1",
          newPassword: "NewPassword1",
          confirmPassword: "MismatchPassword1",
        }).success
      ).toBe(false)

      const schemaWithoutPassword = buildChangePasswordFormSchema(false)
      expect(
        schemaWithoutPassword.safeParse({
          currentPassword: "",
          newPassword: "NewPassword1",
          confirmPassword: "NewPassword1",
        }).success
      ).toBe(true)
    })

    it("requires MFS sender and TrxID unless checkout is instant activation", () => {
      const paidSchema = buildCheckoutPaymentFormSchema(false)
      expect(
        paidSchema.safeParse({
          mfsMethod: "BKASH",
          couponInput: "",
          senderNumber: "",
          transactionId: "",
          paymentNote: "",
        }).success
      ).toBe(false)
      expect(
        paidSchema.safeParse({
          mfsMethod: "NAGAD",
          couponInput: "EID50",
          senderNumber: "01712345678",
          transactionId: "TRX998877",
          paymentNote: "",
        }).success
      ).toBe(true)

      const instantSchema = buildCheckoutPaymentFormSchema(true)
      expect(
        instantSchema.safeParse({
          mfsMethod: "BKASH",
          couponInput: "FREE100",
          senderNumber: "",
          transactionId: "",
          paymentNote: "",
        }).success
      ).toBe(true)
    })
  })

  describe("Admin archive, billing, and studio forms", () => {
    it("validates archive year bounds and order rejection reasons", () => {
      expect(
        adminArchiveExamFormSchema.safeParse({
          reason: "",
          archiveYear: "1999",
          archiveSession: "",
        }).success
      ).toBe(false)
      expect(
        adminArchiveExamFormSchema.safeParse({
          reason: "Moved to archive",
          archiveYear: "2026",
          archiveSession: "Spring",
        }).success
      ).toBe(true)
      expect(
        adminOrderDecisionFormSchema.safeParse({ rejectionReason: "no" })
          .success
      ).toBe(false)
      expect(
        adminDirectGrantFormSchema.safeParse({
          userEmail: "student@vittimul.com",
          planId: "plan_pro",
          billingCycle: "SEMI_ANNUAL",
          notes: "",
        }).success
      ).toBe(true)
    })

    it("enforces coupon PERCENT <= 100 and plan code/slug only when creating", () => {
      expect(
        adminCouponFormSchema.safeParse({
          code: "BIG120",
          title: "Invalid coupon",
          discountType: "PERCENT",
          discountValue: "120",
          minOrderTaka: "0",
          maxDiscountTaka: "",
          maxRedemptions: "10",
          maxPerUser: "1",
          expiresAt: "",
        }).success
      ).toBe(false)

      expect(
        adminCouponFormSchema.safeParse({
          code: "FLAT50",
          title: "Flat 50 Taka off",
          discountType: "FIXED_PAISA",
          discountValue: "50",
          minOrderTaka: "100",
          maxDiscountTaka: "",
          maxRedemptions: "",
          maxPerUser: "2",
          expiresAt: "",
        }).success
      ).toBe(true)

      const basePlan = {
        code: "",
        slug: "",
        name: "Pro Plan",
        tagline: "All access",
        tier: "PRO" as const,
        badgeText: "Popular",
        monthlyTaka: "199",
        quarterlyTaka: "499",
        semiAnnualTaka: "899",
        yearlyTaka: "1499",
        lifetimeTaka: "",
        dailyExamLimit: "",
        dailyAiTutorLimit: "20",
        maxFriendChallengesPerDay: "10",
        canAccessPremiumQuestionBank: true,
        canAccessLiveModelTests: true,
        canAccessDetailedAnalytics: true,
        canAccessCustomDrills: true,
        canAccessPrioritySupport: false,
        adFree: true,
        isPopular: true,
        isActive: true,
        featuresText: "Live exams\nPDF sheets",
      }
      expect(buildAdminPlanFormSchema(false).safeParse(basePlan).success).toBe(
        false
      )
      expect(buildAdminPlanFormSchema(true).safeParse(basePlan).success).toBe(
        true
      )
    })

    it("supports difficulty 1–5, all 4 required MCQ options, zero negative marks, and YouTube validation", () => {
      expect(
        adminCategoryFormSchema.safeParse({
          name: "BCS",
          code: "BCS",
          brandColor: "#0074F8",
          brandIcon: "award",
          description: "",
          order: "0",
        }).success
      ).toBe(true)

      const validQuestion = {
        topicId: "top_1",
        statement: "বাংলাদেশের সংবিধান কবে কার্যকর হয়?",
        explanation: "",
        difficulty: "5" as const,
        sources: "46th BCS",
        optA: "১৬ ডিসেম্বর ১৯৭২",
        optB: "২৬ মার্চ ১৯৭১",
        optC: "৪ নভেম্বর ১৯৭২",
        optD: "১০ এপ্রিল ১৯৭১",
        correctOption: "A" as const,
        publishImmediately: true,
      }
      expect(adminQuestionFormSchema.safeParse(validQuestion).success).toBe(
        true
      )
      expect(
        adminQuestionFormSchema.safeParse({ ...validQuestion, optD: "   " })
          .success
      ).toBe(false)

      expect(
        adminPaperFormSchema.safeParse({
          folderId: "fol_1",
          title: "Model Set 1",
          subtitle: "",
          unitCode: "Set 1",
          year: "2026",
          durationMin: "60",
          negativeMarkCenti: "0",
          questionIds: [],
        }).success
      ).toBe(true)

      expect(
        adminExamFormSchema.safeParse({
          title: "Grand Live Test",
          type: "LIVE_MODEL_TEST",
          categoryId: "cat_1",
          subjectId: "NONE",
          durationMin: "30",
          negativeMarkCenti: "0",
          startsAt: "",
          endsAt: "",
          questionIds: [],
          youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
          videoLessonId: "NONE",
          videoTitle: "",
          requireVideoBeforeExam: true,
          minVideoWatchPercent: "0",
        }).success
      ).toBe(true)

      expect(
        adminExamFormSchema.safeParse({
          title: "Grand Live Test",
          type: "LIVE_MODEL_TEST",
          categoryId: "cat_1",
          subjectId: "NONE",
          durationMin: "30",
          negativeMarkCenti: "25",
          startsAt: "",
          endsAt: "",
          questionIds: [],
          youtubeUrl: "https://evil.example/not-youtube",
          videoLessonId: "NONE",
          videoTitle: "",
          requireVideoBeforeExam: true,
          minVideoWatchPercent: "80",
        }).success
      ).toBe(false)

      expect(
        adminVideoGateFormSchema.safeParse({
          subjectId: "NONE",
          youtubeUrl: "dQw4w9WgXcQ",
          videoLessonId: "NONE",
          videoTitle: "",
          requireVideoBeforeExam: true,
          minVideoWatchPercent: "101",
        }).success
      ).toBe(false)

      expect(
        adminCurriculumVideoFormSchema.safeParse({
          youtubeUrl: "dQw4w9WgXcQ",
          title: "Constitution Class",
          topicId: "NONE",
          durationMin: "15",
        }).success
      ).toBe(true)
      expect(
        adminCurriculumVideoFormSchema.safeParse({
          youtubeUrl: "",
          title: "Missing Video",
          topicId: "NONE",
          durationMin: "-5",
        }).success
      ).toBe(false)
    })
  })
})
