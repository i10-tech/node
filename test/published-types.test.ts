import { execFileSync } from "node:child_process"
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

const root = join(import.meta.dirname, "..")
const tsc = join(root, "node_modules/.bin/tsc")
let app: string

function run(args: string[], cwd: string): string {
  try {
    execFileSync(tsc, args, { cwd, encoding: "utf8", stdio: "pipe" })
    return ""
  } catch (error) {
    return (error as { stdout: string }).stdout
  }
}

/** A customer's project with the package as npm would install it. */
beforeAll(() => {
  app = mkdtempSync(join(tmpdir(), "i10-types-"))
  const installed = join(app, "node_modules/@i10/node")
  const dist = join(installed, "dist")
  mkdirSync(installed, { recursive: true })
  cpSync(join(root, "package.json"), join(installed, "package.json"))
  expect(run(["--emitDeclarationOnly", "--outDir", dist], root)).toBe("")
  execFileSync("bun", ["scripts/declarations.mjs", dist], { cwd: root })
})
afterAll(() => rmSync(app, { recursive: true, force: true }))

describe("the published types", () => {
  it.each([
    ["mts", "nodenext", "nodenext"],
    ["cts", "nodenext", "nodenext"],
    ["cts", "node16", "node16"],
    ["ts", "esnext", "bundler"],
  ])("load in a .%s file with module %s", (extension, module, resolution) => {
    const file = `app.${extension}`
    writeFileSync(
      join(app, file),
      `import { I10, type CreateEmailOptions, type WebhookEventPayload } from "@i10/node"
export const email: CreateEmailOptions = { from: "a@b.co", to: "c@d.co", subject: "x", text: "x" }
export const type = (event: WebhookEventPayload) => event.type
export const sent = new I10("key").emails.send(email)
// @ts-expect-error the types are real, not any
new I10("key").emails.sned(email)
`,
    )
    const errors = run(
      [
        file,
        ...["--noEmit", "--strict", "--skipLibCheck", "--target", "es2022"],
        ...["--module", module, "--moduleResolution", resolution],
      ],
      app,
    )
    expect(errors).toBe("")
  })
})
