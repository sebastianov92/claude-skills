#!/usr/bin/env node
// Keeps skills/ in sync with their original repos, as listed in sources.json.
//
//   node scripts/sync-skills.mjs add <github-url> [--name <skill-name>] [--bundle "<description>"]
//     --bundle copies a whole folder of skills that link to each other into
//     bundles/<name>/, published as ONE plugin holding all of them.
//   node scripts/sync-skills.mjs add <github-repo-url> --external [<plugin-name>]
//     for a full plugin (MCP server, engines...) that its repo already publishes
//     in its own .claude-plugin/marketplace.json: nothing is copied, our
//     marketplace points to the author's plugin and sync follows its version.
//   node scripts/sync-skills.mjs remove <skill-name>
//   node scripts/sync-skills.mjs sync            (re-download every skill)
//
// <github-url> is a folder URL like
//   https://github.com/owner/repo/tree/main/skills/some-skill
// or a repo URL (https://github.com/owner/repo) whose root is the skill.
// No code from the skills is ever run: files are only copied.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sourcesFile = join(root, "sources.json");
const skillsDir = join(root, "skills");
const bundlesDir = join(root, "bundles");

function hasSkill(dir) {
  if (!existsSync(dir)) return false;
  if (existsSync(join(dir, "SKILL.md"))) return true;
  return readdirSync(dir, { withFileTypes: true }).some((d) => d.isDirectory() && d.name !== ".git" && hasSkill(join(dir, d.name)));
}

const load = () => (existsSync(sourcesFile) ? JSON.parse(readFileSync(sourcesFile, "utf8")) : { skills: [] });
const save = (s) => {
  s.skills.sort((a, b) => a.name.localeCompare(b.name));
  writeFileSync(sourcesFile, JSON.stringify(s, null, 2) + "\n");
};
const git = (args, cwd) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

function parseUrl(url) {
  const m = url.replace(/\/+$/, "").match(/^https:\/\/github\.com\/([^/]+)\/([^/]+?)(?:\.git)?(?:\/(?:tree|blob)\/([^/]+)(?:\/(.*))?)?$/);
  if (!m) throw new Error(`Not a GitHub repo/folder URL: ${url}`);
  let path = m[4] ?? "";
  if (path.endsWith("SKILL.md")) path = dirname(path) === "." ? "" : dirname(path);
  return { repo: `${m[1]}/${m[2]}`, ref: m[3] ?? null, path };
}

function guessLicense(text) {
  const t = text.slice(0, 3000);
  if (/MIT License|Permission is hereby granted, free of charge/i.test(t)) return "MIT";
  if (/Apache License[\s\S]*Version 2\.0/i.test(t)) return "Apache-2.0";
  if (/Mozilla Public License/i.test(t)) return "MPL-2.0";
  if (/GNU AFFERO GENERAL PUBLIC LICENSE/i.test(t)) return "AGPL-3.0";
  if (/GNU LESSER GENERAL PUBLIC LICENSE/i.test(t)) return "LGPL";
  if (/GNU GENERAL PUBLIC LICENSE/i.test(t)) return "GPL";
  if (/BSD/i.test(t) && /Redistribution and use/i.test(t)) return "BSD";
  const cc = t.match(/Attribution(-NonCommercial)?(-ShareAlike)?(-NoDerivatives)? (\d\.\d) International/i);
  if (cc) return `CC-BY${cc[1] ? "-NC" : ""}${cc[2] ? "-SA" : ""}${cc[3] ? "-ND" : ""}-${cc[4]}`;
  if (/Creative Commons/i.test(t)) return "CC";
  if (/This is free and unencumbered software/i.test(t)) return "Unlicense";
  return "see LICENSE";
}

const findLicense = (dir) =>
  existsSync(dir) ? readdirSync(dir).find((f) => /^(LICEN[CS]E|COPYING)(\.(md|txt))?$/i.test(f) && statSync(join(dir, f)).isFile()) : undefined;

// External plugins: read the author's marketplace.json and mirror their entry.
async function syncExternal(e) {
  const ref = e.ref ?? "HEAD";
  const sha = git(["ls-remote", `https://github.com/${e.repo}.git`, ref]).split(/\s/)[0];
  const res = await fetch(`https://raw.githubusercontent.com/${e.repo}/${sha}/.claude-plugin/marketplace.json`);
  if (!res.ok) throw new Error(`${e.repo}: no .claude-plugin/marketplace.json (${res.status})`);
  const theirs = JSON.parse(await res.text());
  const p = (theirs.plugins ?? []).find((x) => x.name === (e.plugin ?? e.name));
  if (!p) throw new Error(`${e.repo}: no plugin named ${e.plugin ?? e.name}`);
  let source = p.source;
  if (typeof source === "string") {
    // relative path inside their repo
    const sub = source.replace(/^\.\/?/, "");
    source = sub ? { source: "git-subdir", url: `https://github.com/${e.repo}.git`, path: sub } : { source: "github", repo: e.repo };
  }
  const entry = { ...p, name: e.name, source };
  const changed = JSON.stringify(entry) !== JSON.stringify(e.entry);
  e.entry = entry;
  e.commit = sha;
  let lic = p.license;
  if (!lic) {
    const pj = await fetch(`https://raw.githubusercontent.com/${e.repo}/${sha}/.claude-plugin/plugin.json`).catch(() => null);
    if (pj?.ok) lic = JSON.parse(await pj.text()).license;
  }
  e.license = lic ?? e.license ?? "see repo";
  const v = typeof source === "object" ? source.version ?? source.ref ?? "" : "";
  console.log(`✓ ${e.name} → ${e.repo} plugin ${p.name}${v ? ` @ ${v}` : ""} (external)`);
  return changed ? 1 : 0;
}

// Clone each repo once (shallow, sparse) and copy the skill folders out.
function fetchAll(entries) {
  const byRepo = new Map();
  for (const e of entries) byRepo.set(`${e.repo}@${e.ref ?? ""}`, [...(byRepo.get(`${e.repo}@${e.ref ?? ""}`) ?? []), e]);
  let changed = 0;
  for (const [, group] of byRepo) {
    const { repo, ref } = group[0];
    const tmp = mkdtempSync(join(tmpdir(), "skill-sync-"));
    try {
      const args = ["clone", "--quiet", "--depth", "1", "--filter=blob:none", "--sparse"];
      if (ref) args.push("--branch", ref);
      git([...args, `https://github.com/${repo}.git`, tmp]);
      const paths = group.map((e) => e.path).filter(Boolean);
      if (paths.length && group.every((e) => e.path)) git(["sparse-checkout", "set", "--no-cone", ...paths.map((p) => `/${p}/`), "/LICENSE*", "/LICENCE*", "/COPYING*"], tmp);
      else git(["sparse-checkout", "disable"], tmp);
      const sha = git(["rev-parse", "HEAD"], tmp);
      for (const e of group) {
        const src = join(tmp, e.path);
        if (e.bundle ? !hasSkill(src) : !existsSync(join(src, "SKILL.md"))) {
          console.error(`! ${e.name}: no SKILL.md at ${repo}/${e.path || "(root)"}, kept old copy`);
          e.status = "missing upstream";
          continue;
        }
        const dest = join(e.bundle ? bundlesDir : skillsDir, e.name);
        rmSync(dest, { recursive: true, force: true });
        cpSync(src, dest, { recursive: true, filter: (p) => !/(^|\/)\.git(\/|$)/.test(p.slice(tmp.length)) });
        let lic = findLicense(dest);
        if (!lic) {
          const rootLic = findLicense(tmp);
          if (rootLic) {
            cpSync(join(tmp, rootLic), join(dest, rootLic));
            lic = rootLic;
          }
        }
        e.license = lic ? guessLicense(readFileSync(join(dest, lic), "utf8")) : "none found";
        if (e.commit !== sha) changed++;
        e.commit = sha;
        e.ref = e.ref ?? git(["rev-parse", "--abbrev-ref", "HEAD"], tmp);
        delete e.status;
        console.log(`✓ ${e.name} ← ${repo}/${e.path || ""} @ ${sha.slice(0, 7)} (${e.license})`);
      }
    } catch (err) {
      console.error(`! ${repo}: ${String(err.stderr || err.message).trim()}, kept old copies`);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }
  return changed;
}

function writeSourcesMd(s) {
  const rows = s.skills.map((e) => {
    const url = `https://github.com/${e.repo}${e.path ? `/tree/${e.ref}/${e.path}` : ""}`;
    return `| \`${e.name}\` | [${e.repo.split("/")[0]}](https://github.com/${e.repo.split("/")[0]}) | [${e.repo}${e.path ? `/${e.path}` : ""}](${url}) | ${e.license ?? "?"}${e.external ? " (external plugin)" : ""} |`;
  });
  writeFileSync(
    join(root, "SOURCES.md"),
    `# Sources and credits

None of these skills were written by the owner of this repo. Each belongs to its original author, under its original license (kept in the skill's folder). They are re-synced from the original repos every week.

| Skill | Author | Original | License |
|-------|--------|----------|---------|
${rows.join("\n")}
`
  );
}

function writeReadmeList(s) {
  const p = join(root, "README.md");
  const lines = s.skills.map((e) => `- **${e.name}** by [${e.repo.split("/")[0]}](https://github.com/${e.repo}): \`/plugin install ${e.name} --marketplace sebastianov92/claude-skills\``);
  const text = readFileSync(p, "utf8").replace(/<!-- skills:start -->[\s\S]*<!-- skills:end -->/, `<!-- skills:start -->\n${lines.join("\n")}\n<!-- skills:end -->`);
  writeFileSync(p, text);
}

function finish(s) {
  save(s);
  writeSourcesMd(s);
  writeReadmeList(s);
  execFileSync(process.execPath, [join(root, "scripts", "build-marketplace.mjs")], { stdio: "inherit" });
}

async function syncAll(entries) {
  let n = fetchAll(entries.filter((e) => !e.external));
  for (const e of entries.filter((e) => e.external)) {
    try { n += await syncExternal(e); } catch (err) { console.error(`! ${e.name}: ${err.message}, kept old entry`); }
  }
  return n;
}

const [cmd, ...rest] = process.argv.slice(2);
const s = load();
if (cmd === "add") {
  const url = rest.find((a) => !a.startsWith("--"));
  const ni = rest.indexOf("--name");
  const { repo, ref, path } = parseUrl(url);
  const name = (ni >= 0 ? rest[ni + 1] : basename(path || repo.split("/")[1])).toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  if (s.skills.some((e) => e.name === name)) throw new Error(`Skill "${name}" already exists; use --name`);
  const xi = rest.indexOf("--external");
  if (xi >= 0) {
    const pluginName = rest[xi + 1] && !rest[xi + 1].startsWith("--") ? rest[xi + 1] : null;
    const extName = ni >= 0 ? rest[ni + 1] : pluginName ?? repo.split("/")[1].toLowerCase();
    if (s.skills.some((e) => e.name === extName)) throw new Error(`"${extName}" already exists`);
    const entry = { name: extName, repo, ref, external: true, plugin: pluginName ?? extName };
    await syncExternal(entry);
    s.skills.push(entry);
    finish(s);
    process.exit(0);
  }
  const bi = rest.indexOf("--bundle");
  const entry = { name, repo, ref, path };
  if (bi >= 0) Object.assign(entry, { bundle: true, description: rest[bi + 1] ?? "" });
  if (!fetchAll([entry]) && !existsSync(join(entry.bundle ? bundlesDir : skillsDir, name))) process.exit(1);
  s.skills.push(entry);
  finish(s);
} else if (cmd === "remove") {
  s.skills = s.skills.filter((e) => e.name !== rest[0]);
  rmSync(join(skillsDir, rest[0]), { recursive: true, force: true });
  rmSync(join(bundlesDir, rest[0]), { recursive: true, force: true });
  finish(s);
} else if (cmd === "sync") {
  const n = await syncAll(s.skills);
  finish(s);
  console.log(`${n} skill(s) changed upstream`);
} else {
  console.log("usage: sync-skills.mjs add <github-url> [--name x] | remove <name> | sync");
  process.exit(cmd ? 1 : 0);
}
