import { auth } from "@/auth"
import { redirect } from "next/navigation"
import Link from "next/link"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { getPlatformState } from "@/lib/server/platform-store"
import { formatCentiMarks } from "@/lib/engine/scoring"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Timer, ArrowRight } from "lucide-react"

export default async function ExamsPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  const state = getPlatformState()
  const exams = state.exams.filter(
    (e) =>
      e.status === "PUBLISHED" &&
      (e.visibility === "PUBLIC" || e.ownerId === session.user.id)
  )

  return (
    <WorkspaceShell user={session.user}>
      <div className="space-y-1">
        <h1 className="text-2xl font-black tracking-tight">
          Live & Practice Exam Catalog
        </h1>
        <p className="text-xs text-muted-foreground">
          Every attempt strips answer keys server-side and grades with exact
          integer centi-marks.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {exams.map((exam) => (
          <Card key={exam.id} className="border-border/60">
            <CardHeader>
              <span className="w-fit rounded-full bg-primary/10 px-2.5 py-0.5 text-[10px] font-bold text-primary">
                {exam.targetTrack} · {exam.type}
              </span>
              <CardTitle className="pt-2 text-lg font-bold">
                {exam.title}
              </CardTitle>
              <CardDescription className="text-xs">
                {exam.questionIds.length} Questions · {exam.durationMin} mins ·
                +{formatCentiMarks(exam.marksPerCorrectCenti)} / -
                {formatCentiMarks(exam.negativeMarkCenti)}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href={`/exams/${exam.id}`}>
                <Button className="w-full gap-2 font-bold">
                  <Timer className="h-4 w-4" /> Start Anti-Cheat Exam
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </CardContent>
          </Card>
        ))}
      </div>
    </WorkspaceShell>
  )
}
