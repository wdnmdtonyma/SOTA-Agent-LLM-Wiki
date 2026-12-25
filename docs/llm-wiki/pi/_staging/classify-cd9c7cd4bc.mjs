#!/usr/bin/env node
// Audit surviving wiki nodes against b9ab918c62..cd9c7cd4bc and flag stale/missing/bad [E:] anchors.
import fs from "node:fs"
import path from "node:path"
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const WIKI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const ROOT = path.resolve(WIKI, "../../..")
const SRC = path.join(ROOT, "pi")
const BASE = "b9ab918c626ad3dd5edb58de037540f9467def88"
const TARGET = "cd9c7cd4bcb93a318d99a7d6e2ccc9cea3aac6c7"
const HEAVY = 2000

function git(args, cwd = SRC) {
  return execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
}

const index = JSON.parse(fs.readFileSync(path.join(WIKI, "index.json"), "utf8"))
const nodes = index.nodes
const targetFiles = new Set(git(["ls-tree", "-r", "--name-only", TARGET]).trim().split("\n").filter(Boolean))
const targetDirs = new Set()
for (const f of targetFiles) {
  let d = path.dirname(f)
  while (d && d !== ".") {
    targetDirs.add(d)
    d = path.dirname(d)
  }
}

const nameStatus = git(["diff", "--name-status", "--find-renames", BASE, TARGET]).trim().split("\n")
const modified = new Set()
const added = []
const deleted = []
const renamed = []
for (const line of nameStatus) {
  if (!line) continue
  const parts = line.split("\t")
  const st = parts[0]
  if (st.startsWith("A")) {
    added.push(parts[1])
    modified.add(parts[1])
  } else if (st.startsWith("D")) {
    deleted.push(parts[1])
  } else if (st.startsWith("R")) {
    renamed.push({ from: parts[1], to: parts[2], score: st })
    modified.add(parts[2])
  } else if (st.startsWith("M") || st.startsWith("C") || st.startsWith("T")) {
    modified.add(parts[1])
  }
}

const numstat = git(["diff", "--numstat", BASE, TARGET]).trim().split("\n")
const churnByPath = new Map()
for (const line of numstat) {
  if (!line) continue
  const [a, d, p] = line.split("\t")
  if (!p) continue
  churnByPath.set(p, (a === "-" ? 0 : Number(a)) + (d === "-" ? 0 : Number(d)))
}

const CITE_RE = /\[E:\s*([^\]\s:]+)(?::(\d+))?\]/g
const fileLinesCache = new Map()
function getLines(p) {
  if (fileLinesCache.has(p)) return fileLinesCache.get(p)
  const full = path.join(SRC, p)
  try {
    if (!fs.statSync(full).isFile()) {
      fileLinesCache.set(p, null)
      return null
    }
    const lines = fs.readFileSync(full, "utf8").split("\n")
    fileLinesCache.set(p, lines)
    return lines
  } catch {
    fileLinesCache.set(p, null)
    return null
  }
}

const grades = { "A-BROKEN": 0, "B-HEAVY": 0, "C-DRIFT": 0, "D-CLEAN": 0 }
const results = []

for (const n of nodes) {
  const mdPath = path.join(WIKI, n.path)
  const md = fs.existsSync(mdPath) ? fs.readFileSync(mdPath, "utf8") : ""
  const baseMd = (() => {
    try {
      return git(["show", `HEAD:docs/llm-wiki/pi/${n.path}`], ROOT)
    } catch {
      return ""
    }
  })()
  const baseCiteSet = new Set([...baseMd.matchAll(CITE_RE)].map((m) => m[0]))

  const sources = Array.isArray(n.source) ? n.source : []
  const missing = []
  const hits = new Set()
  const staleAnchors = []
  const badAnchors = []

  const ePaths = new Set()
  for (const m of md.matchAll(CITE_RE)) {
    const whole = m[0]
    const p = m[1].replace(/#.*$/, "")
    const ln = m[2] ? Number(m[2]) : undefined
    ePaths.add(p)
    if (!targetFiles.has(p) && !targetDirs.has(p.replace(/\/$/, ""))) {
      badAnchors.push({ cite: whole, reason: "missing_path" })
      continue
    }
    if (ln !== undefined) {
      const lines = getLines(p)
      if (lines) {
        if (ln > lines.length) {
          badAnchors.push({ cite: whole, reason: `oob(${lines.length})` })
        } else {
          const code = (lines[ln - 1] || "").trim()
          if (code === "" || /^(\/\/|\/\*|\*)/.test(code)) {
            badAnchors.push({ cite: whole, reason: `empty_or_comment:${code.slice(0, 60)}` })
          } else if (/^[}\])({,;]+$/.test(code)) {
            badAnchors.push({ cite: whole, reason: `bracket:${code}` })
          }
        }
      }
    }
    if (modified.has(p) && baseCiteSet.has(whole)) {
      staleAnchors.push(whole)
    }
  }

  for (const r of new Set([...sources, ...ePaths])) {
    if (!r) continue
    const clean = r.replace(/\/$/, "")
    if (!targetFiles.has(clean) && !targetDirs.has(clean)) {
      missing.push(r)
      continue
    }
    if (modified.has(clean)) hits.add(clean)
    else if (targetDirs.has(clean)) {
      for (const h of modified) if (h.startsWith(clean + "/")) hits.add(h)
    }
  }

  let churn = 0
  for (const h of hits) churn += churnByPath.get(h) || 0

  let grade
  if (missing.length) grade = "A-BROKEN"
  else if (churn >= HEAVY) grade = "B-HEAVY"
  else if (hits.size) grade = "C-DRIFT"
  else grade = "D-CLEAN"
  grades[grade]++

  results.push({
    id: n.id,
    path: n.path,
    pkg: n.pkg,
    tier: n.tier,
    grade,
    churn,
    missing,
    hit_files: [...hits].sort(),
    bad_anchors: badAnchors,
    unchanged_cites_in_modified_files: [...new Set(staleAnchors)],
  })
}

const out = {
  base: BASE,
  target: TARGET,
  target_short: "cd9c7cd4bc",
  grades,
  added_count: added.length,
  deleted_count: deleted.length,
  renamed_count: renamed.length,
  nodes: results,
}

fs.writeFileSync(path.join(WIKI, "_staging/impact-cd9c7cd4bc.json"), JSON.stringify(out, null, 2))
console.log(JSON.stringify(grades, null, 2))
console.log("Total bad_anchors:", results.reduce((s, r) => s + r.bad_anchors.length, 0))
console.log("Total unchanged_cites_in_modified_files:", results.reduce((s, r) => s + r.unchanged_cites_in_modified_files.length, 0))
console.log("A-BROKEN:", results.filter((r) => r.grade === "A-BROKEN").map((r) => `${r.id}: ${r.missing.join(",")}`))
