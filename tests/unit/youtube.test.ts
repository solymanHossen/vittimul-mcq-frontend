import { describe, it, expect } from "vitest"
import {
  extractYouTubeVideoId,
  formatVideoDuration,
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
  getYouTubeWatchUrl,
} from "@/lib/youtube"

describe("YouTube URL & metadata utilities", () => {
  it("extracts canonical 11-char IDs from all standard YouTube URL formats", () => {
    expect(
      extractYouTubeVideoId("https://www.youtube.com/watch?v=M7lc1UVf-VE")
    ).toBe("M7lc1UVf-VE")
    expect(
      extractYouTubeVideoId(
        "https://www.youtube.com/watch?v=M7lc1UVf-VE&t=42s&list=PL123"
      )
    ).toBe("M7lc1UVf-VE")
    expect(
      extractYouTubeVideoId("https://youtu.be/aqz-KE-bpKQ?si=abc123")
    ).toBe("aqz-KE-bpKQ")
    expect(
      extractYouTubeVideoId("https://www.youtube.com/shorts/ScMzIvxBSi4")
    ).toBe("ScMzIvxBSi4")
    expect(
      extractYouTubeVideoId("https://www.youtube.com/live/dQw4w9WgXcQ")
    ).toBe("dQw4w9WgXcQ")
    expect(
      extractYouTubeVideoId("https://www.youtube-nocookie.com/embed/M7lc1UVf-VE")
    ).toBe("M7lc1UVf-VE")
    expect(
      extractYouTubeVideoId("https://m.youtube.com/watch?v=M7lc1UVf-VE")
    ).toBe("M7lc1UVf-VE")
    expect(extractYouTubeVideoId("M7lc1UVf-VE")).toBe("M7lc1UVf-VE")
  })

  it("rejects invalid or non-YouTube URLs safely", () => {
    expect(extractYouTubeVideoId("")).toBeNull()
    expect(extractYouTubeVideoId("https://vimeo.com/123456789")).toBeNull()
    expect(extractYouTubeVideoId("https://youtube.com/watch?v=short")).toBeNull()
    expect(extractYouTubeVideoId("not-a-valid-video-id-12345")).toBeNull()
  })

  it("builds privacy-enhanced embed, watch, thumbnail URLs and formatted durations", () => {
    const embed = getYouTubeEmbedUrl("M7lc1UVf-VE", {
      startSec: 95,
      enableJsApi: true,
    })
    expect(embed).toContain("https://www.youtube-nocookie.com/embed/M7lc1UVf-VE")
    expect(embed).toContain("start=95")
    expect(embed).toContain("enablejsapi=1")

    expect(getYouTubeWatchUrl("M7lc1UVf-VE", 30)).toBe(
      "https://www.youtube.com/watch?v=M7lc1UVf-VE&t=30s"
    )
    expect(getYouTubeThumbnailUrl("M7lc1UVf-VE")).toBe(
      "https://i.ytimg.com/vi/M7lc1UVf-VE/hqdefault.jpg"
    )
    expect(formatVideoDuration(65)).toBe("01:05")
    expect(formatVideoDuration(3665)).toBe("1:01:05")
  })
})
