#!/usr/bin/env node
// Regenerates .claude-plugin/marketplace.json from skills/*/SKILL.md.
// One plugin per skill, so each can be installed on its own.
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const skillsDir = join(root, "skills");
const out = join(root, ".claude-plugin", "marketplace.json");

function frontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return {};
  const data = {};
  let key = null;
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (kv) {
      key = kv[1];
      data[key] = kv[2].replace(/^["']|["']$/g, "").replace(/^[>|]-?$/, "");
    } else if (key && /^\s+\S/.test(line)) {
      data[key] = (data[key] ? data[key] + " " : "") + line.trim();
    }
  }
  return data;
}

const existing = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : {};
const extra = Object.fromEntries((existing.plugins ?? []).map((p) => [p.name, p]));

const plugins = readdirSync(skillsDir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(skillsDir, d.name, "SKILL.md")))
  .map((d) => d.name)
  .sort()
  .map((dir) => {
    const fm = frontmatter(readFileSync(join(skillsDir, dir, "SKILL.md"), "utf8"));
    const prev = extra[dir] ?? {};
    const entry = {
      name: dir,
      description: (fm.description ?? prev.description ?? "").slice(0, 1024),
      source: "./",
      strict: false,
      skills: [`./skills/${dir}`],
    };
    // keep hand-set metadata (author, homepage, category, keywords…)
    for (const k of ["version", "author", "homepage", "repository", "license", "category", "keywords", "tags"]) {
      if (prev[k] !== undefined) entry[k] = prev[k];
    }
    return entry;
  });

// Bundles: folders of skills that reference each other, one plugin each.
const bundlesDir = join(root, "bundles");
const sources = existsSync(join(root, "sources.json")) ? JSON.parse(readFileSync(join(root, "sources.json"), "utf8")).skills : [];
const findSkills = (dir, rel) =>
  existsSync(join(dir, "SKILL.md"))
    ? [rel]
    : readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).flatMap((d) => findSkills(join(dir, d.name), `${rel}/${d.name}`));
if (existsSync(bundlesDir)) {
  for (const d of readdirSync(bundlesDir, { withFileTypes: true }).filter((d) => d.isDirectory())) {
    const src = sources.find((e) => e.name === d.name) ?? {};
    const prev = extra[d.name] ?? {};
    const entry = {
      name: d.name,
      description: src.description || prev.description || `${d.name} skill bundle`,
      source: "./",
      strict: false,
      skills: findSkills(join(bundlesDir, d.name), `./bundles/${d.name}`).sort(),
    };
    for (const k of ["version", "author", "homepage", "repository", "license", "category", "keywords", "tags"]) {
      if (prev[k] !== undefined) entry[k] = prev[k];
    }
    plugins.push(entry);
  }
  plugins.sort((x, y) => x.name.localeCompare(y.name));
}

// External plugins: entry mirrored from the author's own marketplace.
for (const e of sources.filter((e) => e.external && e.entry)) plugins.push(e.entry);
plugins.sort((x, y) => x.name.localeCompare(y.name));

const marketplace = {
  name: existing.name ?? "sebastian-skills",
  owner: existing.owner ?? { name: "sebastianov92" },
  metadata: existing.metadata ?? { description: "Curated collection of Claude Code skills by various authors" },
  plugins,
};
writeFileSync(out, JSON.stringify(marketplace, null, 2) + "\n");
console.log(`marketplace.json: ${plugins.length} plugin(s)`);
