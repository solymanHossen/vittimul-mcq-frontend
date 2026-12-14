import { ExamRoomClient } from "@/components/platform/exam-room-client"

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

  return <ExamRoomClient examId={examId} challengeId={challengeId} />
}
