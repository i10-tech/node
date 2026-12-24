import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

/**
 * `tsc` keeps our extensionless imports in the declarations, which Node's module
 * resolution cannot follow. Spells them out, and writes a `.d.cts` beside every
 * `.d.ts` for `require`.
 */
const dist = process.argv[2] ?? "dist"

for (const file of readdirSync(dist, { recursive: true, encoding: "utf8" })) {
  if (!file.endsWith(".d.ts")) continue
  const path = join(dist, file)
  const source = readFileSync(path, "utf8")
  const withExtension = (extension) =>
    source.replace(
      /((?:from |import\(|import )["'])(\.{1,2}(?:\/[^"']*)?)(["'])/g,
      (_, before, target, after) => {
        const bare = target.replace(/\.js$/, "")
        const isFile = existsSync(join(dirname(path), `${bare}.d.ts`))
        return `${before}${bare}${isFile ? "" : "/index"}${extension}${after}`
      },
    )
  writeFileSync(path, withExtension(".js"))
  writeFileSync(path.replace(/\.d\.ts$/, ".d.cts"), withExtension(".cjs"))
}
