import { spawnSync } from "node:child_process"
import { resolve } from "node:path"
import { initializeDevEnvironment } from "./dev-config.mjs"

function run(command, args) {
  const result = spawnSync(command, args, {
    stdio: "inherit",
    env: process.env,
  })
  if (result.error)
    throw new Error(
      `Could not run ${command}. Ensure Docker and project dependencies are installed.`
    )
  if (result.status !== 0)
    throw new Error(`${command} failed (exit ${result.status ?? "unknown"}).`)
}

try {
  if (process.env.NODE_ENV === "production") {
    throw new Error("This setup is for local development only.")
  }
  // Inherited URLs would take precedence over .env.local for Prisma and Next.js.
  if (process.env.DATABASE_URL || process.env.SHADOW_DATABASE_URL) {
    throw new Error(
      "Unset shell DATABASE_URL and SHADOW_DATABASE_URL before running the isolated local setup."
    )
  }
  const action = process.argv[2] ?? "setup"
  if (!["setup", "init", "up", "down", "status"].includes(action)) {
    throw new Error("Expected setup, init, up, down or status.")
  }
  const compose = ["compose", "--file", "compose.dev.yaml"]
  if (action === "down" || action === "status") {
    run("docker", [...compose, action === "down" ? "stop" : "ps"])
  } else {
    initializeDevEnvironment(process.cwd())
    console.log(
      "Local environment ready (.env.local; database 127.0.0.1:3307)."
    )
    if (action !== "init") {
      run("docker", [
        ...compose,
        "up",
        "--detach",
        "--wait",
        "--wait-timeout",
        "180",
        "db",
      ])
      if (action === "setup") {
        const prisma = resolve("node_modules/prisma/build/index.js")
        run(process.execPath, [prisma, "generate"])
        run(process.execPath, [
          "--import",
          "tsx",
          "scripts/db-migrate-deploy.ts",
        ])
        run(process.execPath, [
          "--conditions=react-server",
          "--import",
          "tsx",
          "prisma/seed.ts",
        ])
        run(process.execPath, ["scripts/db-check.mjs"])
        console.log(
          "Development setup complete. Start with: corepack pnpm run dev"
        )
        console.log("URL: http://localhost:3006")
        console.log("Demo admin: admin@vittimul.com / Admin123!")
        console.log("Demo student: student@vittimul.com / Student123!")
      }
    }
  }
} catch (error) {
  console.error(`Local setup failed: ${error.message}`)
  process.exitCode = 1
}
