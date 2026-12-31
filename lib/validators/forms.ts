import { z } from "zod"
import { passwordPolicySchema } from "@/lib/validators"
import { isValidE164Phone, normalizePhoneNumber } from "@/lib/phone"
import { extractYouTubeVideoId } from "@/lib/youtube"

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function isOptionalNonNegativeNumber(raw: string): boolean {
  const t = raw.trim()
  if (t === "") return true
  const n = Number(t)
  return Number.isFinite(n) && n >= 0
}

function isRequiredPositiveInt(raw: string, min = 1, max = 100_000): boolean {
  const t = raw.trim()
  if (t === "") return false
  const n = Number(t)
  return Number.isInteger(n) && n >= min && n <= max
}

function isOptionalYouTubeUrl(raw: string): boolean {
  const t = raw.trim()
  if (!t) return true
  return Boolean(extractYouTubeVideoId(t))
}

/* -------------------------------------------------------------------------- */
/* 1. Question Tools, Decks, Goals, Chat & AI Tutor                           */
/* -------------------------------------------------------------------------- */

export const reportQuestionFormSchema = z.object({
  reason: z.enum([
    "WRONG_ANSWER",
    "TYPO",
    "OUTDATED_INFO",
    "POOR_EXPLANATION",
    "DUPLICATE",
  ]),
  details: z
    .string()
    .refine(
      (v) => v.trim().length >= 5,
      "অনুগ্রহ করে অন্তত ৫ অক্ষরের সংক্ষিপ্ত বিবরণ লিখুন।"
    )
    .refine(
      (v) => v.trim().length <= 1000,
      "বিবরণ সর্বোচ্চ ১০০০ অক্ষরের মধ্যে হতে হবে।"
    ),
})
export type ReportQuestionFormValues = z.infer<typeof reportQuestionFormSchema>

export const quickCreateDeckFormSchema = z.object({
  name: z
    .string()
    .refine((v) => v.trim().length >= 1, "Deck name is required.")
    .refine((v) => v.trim().length <= 120, "Deck name is too long."),
})
export type QuickCreateDeckFormValues = z.infer<
  typeof quickCreateDeckFormSchema
>

export const deckFormSchema = z.object({
  name: z
    .string()
    .refine((v) => v.trim().length >= 1, "Please enter a deck name.")
    .refine(
      (v) => v.trim().length <= 120,
      "Deck name must be 120 characters or fewer."
    ),
  description: z
    .string()
    .refine(
      (v) => v.trim().length <= 300,
      "Short note must be 300 characters or fewer."
    ),
  categoryId: z.string(),
  accentColor: z.string(),
  iconKey: z.string(),
})
export type DeckFormValues = z.infer<typeof deckFormSchema>

export const manualCardFormSchema = z
  .object({
    front: z.string().max(2000, "Front text is too long."),
    back: z.string().max(2000, "Back text is too long."),
    note: z.string().max(2000, "Note is too long."),
  })
  .superRefine((data, ctx) => {
    const frontEmpty = data.front.trim().length === 0
    const backEmpty = data.back.trim().length === 0
    if (frontEmpty) {
      ctx.addIssue({
        code: "custom",
        path: ["front"],
        message: "Both Front and Back are required.",
      })
    }
    if (backEmpty) {
      ctx.addIssue({
        code: "custom",
        path: ["back"],
        message: "Both Front and Back are required.",
      })
    }
  })
export type ManualCardFormValues = z.infer<typeof manualCardFormSchema>

export const importDeckQuestionsFormSchema = z.object({
  categoryId: z.string(),
  subjectId: z.string(),
  topicId: z.string(),
  sourceFilter: z.enum(["ALL", "MISTAKES", "FAVORITES"]),
  limit: z.number().int().min(1).max(100),
})
export type ImportDeckQuestionsFormValues = z.infer<
  typeof importDeckQuestionsFormSchema
>

export const dailyGoalFormSchema = z.object({
  goal: z.string().refine((raw) => {
    const parsed = Number(raw)
    return Number.isInteger(parsed) && parsed >= 5 && parsed <= 300
  }, "Enter a whole number between 5 and 300."),
})
export type DailyGoalFormValues = z.infer<typeof dailyGoalFormSchema>

export const chatMessageFormSchema = z.object({
  content: z
    .string()
    .refine((v) => v.trim().length >= 1, "Message cannot be empty.")
    .refine((v) => v.trim().length <= 1500, "Message is too long."),
})
export type ChatMessageFormValues = z.infer<typeof chatMessageFormSchema>

export const aiTutorPromptFormSchema = z.object({
  prompt: z
    .string()
    .refine((v) => v.trim().length >= 1, "Please enter a question.")
    .refine((v) => v.trim().length <= 2000, "Prompt is too long."),
})
export type AiTutorPromptFormValues = z.infer<typeof aiTutorPromptFormSchema>

/* -------------------------------------------------------------------------- */
/* 2. Account Profile, Mobile Verification & Password                         */
/* -------------------------------------------------------------------------- */

export const profileUpdateFormSchema = z.object({
  name: z
    .string()
    .refine(
      (v) => v.trim().length >= 2,
      "Name must be at least 2 characters."
    )
    .refine((v) => v.trim().length <= 80, "Name cannot exceed 80 characters."),
  email: z.string().refine((v) => {
    const t = v.trim()
    if (!t) return true
    return z.string().email().safeParse(t).success
  }, "Please enter a valid email address."),
})
export type ProfileUpdateFormValues = z.infer<typeof profileUpdateFormSchema>

export const phoneRequestFormSchema = z
  .object({
    dialCode: z.string().min(1),
    rawPhone: z.string(),
  })
  .refine(
    (d) => isValidE164Phone(normalizePhoneNumber(d.rawPhone, d.dialCode)),
    {
      path: ["rawPhone"],
      message: "Please enter a valid mobile number.",
    }
  )
export type PhoneRequestFormValues = z.infer<typeof phoneRequestFormSchema>

export const phoneVerifyFormSchema = z.object({
  otp: z
    .string()
    .regex(/^\d{6}$/, "Enter the 6-digit verification code."),
})
export type PhoneVerifyFormValues = z.infer<typeof phoneVerifyFormSchema>

export function buildChangePasswordFormSchema(hasPassword: boolean) {
  return z
    .object({
      currentPassword: z.string(),
      newPassword: passwordPolicySchema,
      confirmPassword: z.string(),
    })
    .superRefine((data, ctx) => {
      if (hasPassword && data.currentPassword.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["currentPassword"],
          message: "Current password is required.",
        })
      }
      if (data.newPassword !== data.confirmPassword) {
        ctx.addIssue({
          code: "custom",
          path: ["confirmPassword"],
          message: "New password and confirmation do not match.",
        })
      }
    })
}
export interface ChangePasswordFormValues {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}

/* -------------------------------------------------------------------------- */
/* 3. Student Plans & Checkout                                                */
/* -------------------------------------------------------------------------- */

export function buildCheckoutPaymentFormSchema(isInstantActivation: boolean) {
  return z
    .object({
      mfsMethod: z.enum(["BKASH", "NAGAD", "ROCKET"]),
      couponInput: z.string().max(40),
      senderNumber: z.string().max(32),
      transactionId: z.string().max(64),
      paymentNote: z.string().max(400),
    })
    .superRefine((data, ctx) => {
      if (isInstantActivation) return
      if (data.senderNumber.trim().length < 6) {
        ctx.addIssue({
          code: "custom",
          path: ["senderNumber"],
          message: "Please enter the sender mobile number (e.g. 017XXXXXXXX).",
        })
      }
      if (data.transactionId.trim().length < 4) {
        ctx.addIssue({
          code: "custom",
          path: ["transactionId"],
          message: "Please enter a valid Transaction ID (TrxID).",
        })
      }
    })
}
export interface CheckoutPaymentFormValues {
  mfsMethod: "BKASH" | "NAGAD" | "ROCKET"
  couponInput: string
  senderNumber: string
  transactionId: string
  paymentNote: string
}

/* -------------------------------------------------------------------------- */
/* 4. Challenges, Battle Arena & Community                                    */
/* -------------------------------------------------------------------------- */

export const joinChallengeFormSchema = z.object({
  inviteCode: z
    .string()
    .refine(
      (v) => v.trim().length >= 3,
      "Please enter a valid challenge invite code."
    )
    .refine((v) => v.trim().length <= 32, "Invite code is too long."),
})
export type JoinChallengeFormValues = z.infer<typeof joinChallengeFormSchema>

export const createChallengeFormSchema = z.object({
  examId: z.string().min(1, "Please select an exam."),
})
export type CreateChallengeFormValues = z.infer<
  typeof createChallengeFormSchema
>

export const quickBattleSetupFormSchema = z.object({
  subjectId: z.string(),
  topicId: z.string(),
  questionCount: z.number().int().min(5).max(50),
})
export type QuickBattleSetupFormValues = z.infer<
  typeof quickBattleSetupFormSchema
>

export const communityPostFormSchema = z.object({
  content: z
    .string()
    .refine((v) => v.trim().length >= 3, "Write at least 3 characters.")
    .refine(
      (v) => v.trim().length <= 1500,
      "Post cannot exceed 1500 characters."
    ),
})
export type CommunityPostFormValues = z.infer<typeof communityPostFormSchema>

export const communityReelFormSchema = z.object({
  subject: z
    .string()
    .refine((v) => v.trim().length >= 2, "Subject is required.")
    .refine((v) => v.trim().length <= 40, "Subject max 40 characters."),
  title: z
    .string()
    .refine((v) => v.trim().length >= 3, "Title must be at least 3 characters.")
    .refine((v) => v.trim().length <= 80, "Title max 80 characters."),
  tip: z
    .string()
    .refine(
      (v) => v.trim().length >= 5,
      "Study tip must be at least 5 characters."
    )
    .refine((v) => v.trim().length <= 400, "Study tip max 400 characters."),
})
export type CommunityReelFormValues = z.infer<typeof communityReelFormSchema>

export const communityCommentFormSchema = z.object({
  content: z
    .string()
    .refine((v) => v.trim().length >= 2, "Comment must be at least 2 chars.")
    .refine((v) => v.trim().length <= 500, "Comment max 500 characters."),
})
export type CommunityCommentFormValues = z.infer<
  typeof communityCommentFormSchema
>

/* -------------------------------------------------------------------------- */
/* 5. Admin Archive Lifecycle                                                 */
/* -------------------------------------------------------------------------- */

export const adminArchiveExamFormSchema = z.object({
  reason: z.string().max(500, "Reason max 500 characters."),
  archiveYear: z.string().refine((v) => {
    const t = v.trim()
    if (!t) return true
    const n = Number(t)
    return Number.isInteger(n) && n >= 2000 && n <= 2100
  }, "Enter a valid year (2000–2100)."),
  archiveSession: z.string().max(120, "Session max 120 characters."),
})
export type AdminArchiveExamFormValues = z.infer<
  typeof adminArchiveExamFormSchema
>

export const adminRestoreExamFormSchema = z.object({
  targetStatus: z.enum(["PUBLISHED", "DRAFT"]),
  reason: z.string().max(500, "Reason max 500 characters."),
})
export type AdminRestoreExamFormValues = z.infer<
  typeof adminRestoreExamFormSchema
>

export const adminBulkArchiveFormSchema = z.object({
  reason: z.string().max(500, "Reason max 500 characters."),
})
export type AdminBulkArchiveFormValues = z.infer<
  typeof adminBulkArchiveFormSchema
>

/* -------------------------------------------------------------------------- */
/* 6. Admin Billing Panel                                                     */
/* -------------------------------------------------------------------------- */

export function buildAdminPlanFormSchema(isEditing: boolean) {
  return z
    .object({
      code: z.string().max(32),
      slug: z.string().max(64),
      name: z
        .string()
        .refine((v) => v.trim().length >= 2, "Plan name is required."),
      tagline: z
        .string()
        .refine((v) => v.trim().length >= 2, "Tagline is required."),
      tier: z.enum(["FREE", "PRO", "ULTIMATE"]),
      badgeText: z.string().max(40),
      monthlyTaka: z
        .string()
        .refine(isOptionalNonNegativeNumber, "Enter a valid non-negative price."),
      quarterlyTaka: z
        .string()
        .refine(isOptionalNonNegativeNumber, "Enter a valid non-negative price."),
      semiAnnualTaka: z
        .string()
        .refine(isOptionalNonNegativeNumber, "Enter a valid non-negative price."),
      yearlyTaka: z
        .string()
        .refine(isOptionalNonNegativeNumber, "Enter a valid non-negative price."),
      lifetimeTaka: z
        .string()
        .refine(isOptionalNonNegativeNumber, "Enter a valid non-negative price."),
      dailyExamLimit: z
        .string()
        .refine(isOptionalNonNegativeNumber, "Enter a valid integer or leave blank."),
      dailyAiTutorLimit: z
        .string()
        .refine(isOptionalNonNegativeNumber, "Enter a valid integer or leave blank."),
      maxFriendChallengesPerDay: z
        .string()
        .refine(isOptionalNonNegativeNumber, "Enter a valid integer or leave blank."),
      canAccessPremiumQuestionBank: z.boolean(),
      canAccessLiveModelTests: z.boolean(),
      canAccessDetailedAnalytics: z.boolean(),
      canAccessCustomDrills: z.boolean(),
      canAccessPrioritySupport: z.boolean(),
      adFree: z.boolean(),
      isPopular: z.boolean(),
      isActive: z.boolean(),
      featuresText: z.string(),
    })
    .superRefine((data, ctx) => {
      if (!isEditing) {
        if (data.code.trim().length < 2) {
          ctx.addIssue({
            code: "custom",
            path: ["code"],
            message: "Plan code is required (e.g. PRO_PLUS).",
          })
        }
        if (data.slug.trim().length < 2) {
          ctx.addIssue({
            code: "custom",
            path: ["slug"],
            message: "URL slug is required (e.g. pro-plus).",
          })
        }
      }
    })
}
export interface AdminPlanFormValues {
  code: string
  slug: string
  name: string
  tagline: string
  tier: "FREE" | "PRO" | "ULTIMATE"
  badgeText: string
  monthlyTaka: string
  quarterlyTaka: string
  semiAnnualTaka: string
  yearlyTaka: string
  lifetimeTaka: string
  dailyExamLimit: string
  dailyAiTutorLimit: string
  maxFriendChallengesPerDay: string
  canAccessPremiumQuestionBank: boolean
  canAccessLiveModelTests: boolean
  canAccessDetailedAnalytics: boolean
  canAccessCustomDrills: boolean
  canAccessPrioritySupport: boolean
  adFree: boolean
  isPopular: boolean
  isActive: boolean
  featuresText: string
}

export const adminCouponFormSchema = z
  .object({
    code: z
      .string()
      .refine((v) => v.trim().length >= 3, "Coupon code must be 3+ chars.")
      .refine((v) => v.trim().length <= 32, "Max 32 characters."),
    title: z
      .string()
      .refine((v) => v.trim().length >= 2, "Coupon title is required."),
    discountType: z.enum(["PERCENT", "FIXED_PAISA"]),
    discountValue: z
      .string()
      .refine(
        (v) => Number.isFinite(Number(v)) && Number(v) > 0,
        "Discount value must be greater than 0."
      ),
    minOrderTaka: z
      .string()
      .refine(isOptionalNonNegativeNumber, "Must be 0 or higher."),
    maxDiscountTaka: z
      .string()
      .refine(isOptionalNonNegativeNumber, "Must be 0 or higher."),
    maxRedemptions: z
      .string()
      .refine(isOptionalNonNegativeNumber, "Must be a valid integer."),
    maxPerUser: z
      .string()
      .refine(
        (v) => isRequiredPositiveInt(v, 1, 100),
        "Must be an integer between 1 and 100."
      ),
    expiresAt: z.string(),
  })
  .superRefine((data, ctx) => {
    if (data.discountType === "PERCENT" && Number(data.discountValue) > 100) {
      ctx.addIssue({
        code: "custom",
        path: ["discountValue"],
        message: "Percentage discount cannot exceed 100%.",
      })
    }
  })
export type AdminCouponFormValues = z.infer<typeof adminCouponFormSchema>

export const adminDirectGrantFormSchema = z.object({
  userEmail: z
    .string()
    .refine(
      (v) => z.string().email().safeParse(v.trim()).success,
      "Enter a valid student email address."
    ),
  planId: z.string().min(1, "Select a subscription plan."),
  billingCycle: z.enum([
    "MONTHLY",
    "QUARTERLY",
    "SEMI_ANNUAL",
    "YEARLY",
    "LIFETIME",
  ]),
  notes: z.string().max(400, "Note max 400 characters."),
})
export type AdminDirectGrantFormValues = z.infer<
  typeof adminDirectGrantFormSchema
>

export const adminOrderDecisionFormSchema = z.object({
  rejectionReason: z
    .string()
    .refine(
      (v) => v.trim().length >= 3,
      "Please enter a brief reason (at least 3 characters)."
    )
    .refine((v) => v.trim().length <= 400, "Reason max 400 characters."),
})
export type AdminOrderDecisionFormValues = z.infer<
  typeof adminOrderDecisionFormSchema
>

/* -------------------------------------------------------------------------- */
/* 7. Admin Studio (Categories, Curriculum, Questions, Bank, Exams, Videos)   */
/* -------------------------------------------------------------------------- */

export const adminCategoryFormSchema = z.object({
  name: z
    .string()
    .refine((v) => v.trim().length >= 2, "Category name is required."),
  code: z.string().max(24),
  brandColor: z.string().min(4),
  brandIcon: z.string().min(1),
  description: z.string().max(400),
  order: z
    .string()
    .refine(isOptionalNonNegativeNumber, "Order must be 0 or higher."),
})
export type AdminCategoryFormValues = z.infer<typeof adminCategoryFormSchema>

export const adminSubjectFormSchema = z.object({
  name: z
    .string()
    .refine((v) => v.trim().length >= 2, "Subject name is required."),
})
export type AdminSubjectFormValues = z.infer<typeof adminSubjectFormSchema>

export const adminTopicFormSchema = z.object({
  subjectId: z.string().min(1, "Select a parent subject."),
  name: z
    .string()
    .refine((v) => v.trim().length >= 2, "Topic name is required."),
  description: z.string().max(500),
})
export type AdminTopicFormValues = z.infer<typeof adminTopicFormSchema>

export const adminQuestionFormSchema = z.object({
  topicId: z.string().min(1, "Select a chapter/topic."),
  statement: z
    .string()
    .refine(
      (v) => v.trim().length >= 5,
      "Question statement must be at least 5 characters."
    ),
  explanation: z.string(),
  difficulty: z.enum(["1", "2", "3", "4", "5"]),
  sources: z.string(),
  optA: z.string().refine((v) => v.trim().length >= 1, "Option A is required."),
  optB: z.string().refine((v) => v.trim().length >= 1, "Option B is required."),
  optC: z.string().refine((v) => v.trim().length >= 1, "Option C is required."),
  optD: z.string().refine((v) => v.trim().length >= 1, "Option D is required."),
  correctOption: z.enum(["A", "B", "C", "D"]),
  publishImmediately: z.boolean(),
})
export type AdminQuestionFormValues = z.infer<typeof adminQuestionFormSchema>

export const adminFolderFormSchema = z.object({
  categoryId: z.string().min(1, "Select a category."),
  parentId: z.string(),
  name: z
    .string()
    .refine((v) => v.trim().length >= 2, "Folder name is required."),
  shortCode: z
    .string()
    .refine((v) => v.trim().length >= 2, "Short code is required."),
  subtitle: z.string().max(240),
})
export type AdminFolderFormValues = z.infer<typeof adminFolderFormSchema>

export const adminPaperFormSchema = z.object({
  folderId: z.string().min(1, "Select a folder."),
  title: z
    .string()
    .refine((v) => v.trim().length >= 2, "Paper title is required."),
  subtitle: z.string().max(240),
  unitCode: z.string().max(40),
  year: z.string().max(20),
  durationMin: z
    .string()
    .refine(
      (v) => isRequiredPositiveInt(v, 1, 600),
      "Duration must be between 1 and 600 minutes."
    ),
  negativeMarkCenti: z
    .string()
    .refine(isOptionalNonNegativeNumber, "Negative mark must be 0 or higher."),
  questionIds: z.array(z.string()),
})
export type AdminPaperFormValues = z.infer<typeof adminPaperFormSchema>

export const adminExamFormSchema = z.object({
  title: z
    .string()
    .refine((v) => v.trim().length >= 2, "Exam title is required.")
    .refine((v) => v.trim().length <= 160, "Title max 160 characters."),
  type: z.enum(["LIVE_MODEL_TEST", "PRACTICE"]),
  categoryId: z.string().min(1, "Select an exam category."),
  subjectId: z.string(),
  durationMin: z
    .string()
    .refine(
      (v) => isRequiredPositiveInt(v, 1, 600),
      "Duration must be between 1 and 600 minutes."
    ),
  negativeMarkCenti: z
    .string()
    .refine(isOptionalNonNegativeNumber, "Negative mark must be 0 or higher."),
  startsAt: z.string(),
  endsAt: z.string(),
  questionIds: z.array(z.string()),
  youtubeUrl: z
    .string()
    .refine(
      isOptionalYouTubeUrl,
      "Please enter a valid YouTube video URL or 11-character video ID."
    ),
  videoLessonId: z.string(),
  videoTitle: z.string().max(200),
  requireVideoBeforeExam: z.boolean(),
  minVideoWatchPercent: z
    .string()
    .refine((v) => {
      const t = v.trim()
      if (t === "") return true
      const n = Number(t)
      return Number.isFinite(n) && n >= 0 && n <= 100
    }, "Watch percentage must be between 0 and 100."),
})
export type AdminExamFormValues = z.infer<typeof adminExamFormSchema>

export const adminVideoGateFormSchema = z.object({
  subjectId: z.string(),
  youtubeUrl: z
    .string()
    .refine(
      isOptionalYouTubeUrl,
      "Please enter a valid YouTube video URL or 11-character video ID."
    ),
  videoLessonId: z.string(),
  videoTitle: z.string().max(200),
  requireVideoBeforeExam: z.boolean(),
  minVideoWatchPercent: z
    .string()
    .refine((v) => {
      const t = v.trim()
      if (t === "") return true
      const n = Number(t)
      return Number.isFinite(n) && n >= 0 && n <= 100
    }, "Watch percentage must be between 0 and 100."),
})
export type AdminVideoGateFormValues = z.infer<typeof adminVideoGateFormSchema>

export const adminCurriculumVideoFormSchema = z.object({
  youtubeUrl: z
    .string()
    .refine(
      (v) => Boolean(extractYouTubeVideoId(v.trim())),
      "Please enter a valid YouTube video URL or 11-character video ID."
    ),
  title: z
    .string()
    .refine((v) => v.trim().length >= 2, "Video lesson title is required."),
  topicId: z.string(),
  durationMin: z
    .string()
    .refine(isOptionalNonNegativeNumber, "Duration must be 0 or higher."),
})
export type AdminCurriculumVideoFormValues = z.infer<
  typeof adminCurriculumVideoFormSchema
>

/* -------------------------------------------------------------------------- */
/* 8. Quick Practice Builder, Dashboard Custom Practice & Mobile Registration */
/* -------------------------------------------------------------------------- */

export const quickPracticeSessionFormSchema = z.object({
  subjectId: z.string(),
  topicId: z.string(),
  difficulty: z.enum(["ALL", "1", "2", "3", "4"]),
  questionCount: z
    .string()
    .refine(
      (v) => isRequiredPositiveInt(v, 1, 100),
      "Enter a whole number between 1 and 100."
    ),
})
export type QuickPracticeSessionFormValues = z.infer<
  typeof quickPracticeSessionFormSchema
>

export const dashboardCustomizePracticeFormSchema = z.object({
  mode: z.enum(["MIXED", "WEAKEST", "TOPIC"]),
  topicId: z.string(),
  questionCount: z.number().int().min(5).max(50),
})
export type DashboardCustomizePracticeFormValues = z.infer<
  typeof dashboardCustomizePracticeFormSchema
>

export const registerMobileRequestFormSchema = z
  .object({
    name: z
      .string()
      .refine(
        (v) => v.trim().length >= 2,
        "Please enter your full name (at least 2 characters)."
      )
      .refine((v) => v.trim().length <= 80, "Name cannot exceed 80 characters."),
    dialCode: z.string().min(1),
    rawPhone: z.string(),
  })
  .refine(
    (d) => isValidE164Phone(normalizePhoneNumber(d.rawPhone, d.dialCode)),
    {
      path: ["rawPhone"],
      message: "Please enter a valid mobile number.",
    }
  )
export type RegisterMobileRequestFormValues = z.infer<
  typeof registerMobileRequestFormSchema
>
