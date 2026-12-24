import { readdirSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { type ErrorResponse as UpstreamErrorResponse, Resend } from "resend"
import { describe, expect, it } from "vitest"
import * as sdk from "../src/index"
import { I10 } from "../src/index"
import type {
  CreateWebhookResponseSuccess,
  DomainRegion,
  ErrorResponse,
  GetWebhookResponseSuccess,
  RotateWebhookSigningSecretResponseSuccess,
} from "../src/index"
import { version as runtimeVersion } from "../src/version"
import { captureSurface } from "./parity-probes"

type AssertAssignable<From, To> = [From] extends [To] ? true : never

// Compile-time guard: every error name in Resend's SDK is in ours.
const _upstreamErrorNamesCovered: AssertAssignable<
  UpstreamErrorResponse["name"],
  ErrorResponse["name"]
> = true
void _upstreamErrorNamesCovered

// Compile-time guard: `eu-central-1` is part of `DomainRegion`.
const _euCentral: DomainRegion = "eu-central-1"
void _euCentral

// Compile-time guard: `signing_secret` is absent on webhook reads, present on create/rotate.
type HasSigningSecret<T> = "signing_secret" extends keyof T ? true : false
const _webhookSecrets: [
  HasSigningSecret<GetWebhookResponseSuccess>,
  HasSigningSecret<CreateWebhookResponseSuccess>,
  HasSigningSecret<RotateWebhookSigningSecretResponseSuccess>,
] = [false, true, true]
void _webhookSecrets

const pkgRoot = join(dirname(fileURLToPath(import.meta.url)), "..")

function listRuntimeTsFiles(dir: string): string[] {
  const results: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === "test-utils") continue
      results.push(...listRuntimeTsFiles(full))
    } else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".spec.ts")) {
      results.push(full)
    }
  }
  return results
}

describe("upstream parity", () => {
  // A failure after a `resend` update means upstream changed: port it to `src/`.
  it("matches every upstream resource, method, HTTP verb, and path", async () => {
    expect(await captureSurface(I10)).toEqual(await captureSurface(Resend))
  })

  it("exports I10 and does not export Resend", () => {
    expect(sdk.I10).toBe(I10)
    expect("Resend" in sdk).toBe(false)
  })

  it("keeps runtime version in sync with package.json", () => {
    const pkg = JSON.parse(readFileSync(join(pkgRoot, "package.json"), "utf8")) as {
      version: string
    }
    expect(runtimeVersion).toBe(pkg.version)
  })

  it("keeps runtime src/ free of resend imports", () => {
    const upstreamImport = /\bfrom\s+["']resend(?:\/[^"']*)?["']/
    const files = listRuntimeTsFiles(join(pkgRoot, "src"))
    expect(files.length).toBeGreaterThan(200)
    for (const file of files) {
      expect(readFileSync(file, "utf8")).not.toMatch(upstreamImport)
    }
  })
})
