import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Vittimul MCQ — Live MCQ & Exam Preparation",
    short_name: "Vittimul MCQ",
    description:
      "Prepare for BCS, Bank, NTRCA, and competitive exams with live model tests, spaced review, and Subject Quest.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#f4f6f8",
    theme_color: "#0284c7",
    icons: [
      {
        src: "/images/vittimul-logo-mark.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  }
}
