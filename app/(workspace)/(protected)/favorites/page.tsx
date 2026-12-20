import { redirect } from "next/navigation"

export default function FavoritesPage() {
  redirect("/practice?view=saved")
}
