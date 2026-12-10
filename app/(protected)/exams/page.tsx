import { auth } from "@/auth"
import { redirect } from "next/navigation"
import Link from "next/link"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { getPlatformState } from "@/lib/server/platform-store"
import { formatCentiMarks } from "@/lib/engine/scoring"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { ArrowRight } from "lucide-react"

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
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Exams
        </h1>
        <p className="text-base text-muted-foreground">
          Choose a model test or practice exam to begin.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {exams.map((exam) => (
          <Card key={exam.id}>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Badge variant="secondary">
                  {exam.type.replaceAll("_", " ")}
                </Badge>
                <Badge variant="outline">{exam.targetTrack}</Badge>
              </div>
              <CardTitle className="pt-2 text-xl">{exam.title}</CardTitle>
              <CardDescription>
                {exam.questionIds.length} Questions · {exam.durationMin} mins ·
                +{formatCentiMarks(exam.marksPerCorrectCenti)} / -
                {formatCentiMarks(exam.negativeMarkCenti)}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href={`/exams/${exam.id}`}>
                <Button size="lg" className="w-full">
                  Start Exam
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
