import { describe, it, expect } from "vitest"
import { NextRequest } from "next/server"
import { GET } from "@/app/api/v1/health/route"

describe("GET /api/v1/health", () => {
  it("returns 200 with healthy service status", async () => {
    const response = await GET(new NextRequest("http://localhost:3006/api/v1/health"))
    expect(response.status).toBe(200)

    const body = await response.json()
    expect(body.success).toBe(true)
    expect(body.data.status).toBe("ok")
    expect(body.data.service).toBe("vittimul-mcq-api")
  })
})
