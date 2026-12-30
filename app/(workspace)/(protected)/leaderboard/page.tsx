import type { Metadata } from "next"
import { LeaderboardClient } from "@/components/platform/leaderboard-client"

export const metadata: Metadata = { title: "Leaderboard" }

export default function LeaderboardPage() {
  return <LeaderboardClient />
}
