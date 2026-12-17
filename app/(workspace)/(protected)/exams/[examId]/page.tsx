import { ExamRoomClient } from "@/components/platform/exam-room-client"
import { prisma } from "@/lib/server/prisma"
import { DEFAULT_BRAND_COLOR, normalizeHexColor } from "@/lib/brand-colors"
import { normalizeBrandIcon } from "@/lib/category-icons"

interface ExamRoomPageProps {
  params: Promise<{ examId: string }>
  searchParams: Promise<{ challengeId?: string }>
}

export default async function ExamRoomPage({
  params,
  searchParams,
}: ExamRoomPageProps) {
  const { examId } = await params
  const { challengeId } = await searchParams

  let examCategory:
    | { name: string; code: string; brandColor: string; brandIcon: string }
    | undefined

  try {
    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      select: {
        targetTrack: true,
        categoryRef: {
          select: {
            name: true,
            code: true,
            brandColor: true,
            brandIcon: true,
          },
        },
      },
    })

    if (exam?.categoryRef) {
      examCategory = {
        name: exam.categoryRef.name,
        code: exam.categoryRef.code,
        brandColor: normalizeHexColor(
          exam.categoryRef.brandColor,
          DEFAULT_BRAND_COLOR
        ),
        brandIcon: normalizeBrandIcon(exam.categoryRef.brandIcon),
      }
    } else if (exam?.targetTrack) {
      const byTrack = await prisma.examCategory.findUnique({
        where: { code: exam.targetTrack },
        select: {
          name: true,
          code: true,
          brandColor: true,
          brandIcon: true,
        },
      })
      if (byTrack) {
        examCategory = {
          name: byTrack.name,
          code: byTrack.code,
          brandColor: normalizeHexColor(
            byTrack.brandColor,
            DEFAULT_BRAND_COLOR
          ),
          brandIcon: normalizeBrandIcon(byTrack.brandIcon),
        }
      }
    }
  } catch {
    // non-blocking fallback if DB unavailable
  }

  return (
    <ExamRoomClient
      examId={examId}
      challengeId={challengeId}
      examCategory={examCategory}
    />
  )
}
