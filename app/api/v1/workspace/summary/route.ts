import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { getPlatformState } from "@/lib/server/platform-store"
import {
  buildDailyOutput,
  buildLeaderboard,
  getHubState,
  getUserNotifications,
} from "@/lib/server/hub-store"
import { apiError, apiSuccess } from "@/lib/server/response"

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const platform = getPlatformState()
  const hub = getHubState()
  const track = request.nextUrl.searchParams.get("track") ?? undefined

  const dailyOutput = buildDailyOutput(auth.user.id)
  const leaderboard = buildLeaderboard(auth.user, track)
  const notifications = getUserNotifications(auth.user.id)

  const liveExamCount = platform.exams.filter(
    (e) => e.status === "PUBLISHED" && e.type === "LIVE_MODEL_TEST"
  ).length
  const totalQuestions =
    platform.questions.filter((q) => q.status === "PUBLISHED").length +
    hub.questionBankFolders.reduce((sum, f) => sum + f.totalQuestions, 0)

  const userAttempts = platform.attempts
    .filter((a) => a.userId === auth.user.id && a.submittedAtMs)
    .slice(0, 5)
    .map((a) => ({
      id: a.id,
      type: "EXAM" as const,
      title: a.examTitle,
      detail: `${a.totalCorrect}/${a.totalCorrect + a.totalWrong + a.totalSkipped} correct`,
      timestampMs: a.submittedAtMs ?? a.startedAtMs,
      href: `/exams/${a.examId}`,
    }))

  const userBattles = hub.battleMatches
    .filter((b) => b.userId === auth.user.id)
    .slice(0, 5)
    .map((b) => ({
      id: b.id,
      type: "BATTLE" as const,
      title: `1v1 vs ${b.opponentName} (${b.subjectName})`,
      detail: `${b.outcome} • ${b.userScore}-${b.opponentScore} (+${b.xpEarned} XP)`,
      timestampMs: b.playedAtMs,
      href: "/challenges",
    }))

  const recentActivities = [...userAttempts, ...userBattles]
    .sort((a, b) => b.timestampMs - a.timestampMs)
    .slice(0, 6)

  return apiSuccess(
    {
      xp: leaderboard.currentUserEntry.points,
      streakDays: leaderboard.currentUserEntry.streakDays,
      accuracy: leaderboard.currentUserEntry.accuracy,
      rank: leaderboard.currentUserRank,
      liveExamCount,
      totalQuestions,
      dailyOutput,
      topLeaderboard: leaderboard.entries.slice(0, 3),
      currentUserEntry: leaderboard.currentUserEntry,
      notifications,
      unreadNotificationCount: notifications.filter((n) => !n.read).length,
      recentActivities,
    },
    "Workspace summary retrieved."
  )
}
