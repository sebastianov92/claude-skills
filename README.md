# claude-skills

A curated collection of Claude Code skills from various authors, gathered in one marketplace for easy install.

**These skills are not mine.** Each one belongs to its original author and keeps its original license. See [SOURCES.md](SOURCES.md) for where every skill comes from. If you are an author and want a skill removed or credited differently, open an issue.

Every folder in `skills/` is one skill (`SKILL.md` + its files) and is published as its own plugin, so you can install them one by one.

## Install

In Claude Code:

```
/plugin install <skill-name> --marketplace sebastianov92/claude-skills
```

Or add the whole marketplace first:

```
/plugin marketplace add sebastianov92/claude-skills
/plugin install <skill-name>@sebastian-skills
```


It also works with the [skills CLI](https://github.com/vercel-labs/skills):

```
npx skills add sebastianov92/claude-skills
```

## Add a skill

```
node scripts/sync-skills.mjs add https://github.com/<owner>/<repo>/tree/main/<path-to-skill>
```

This copies the skill folder (and the author's LICENSE), records its origin in `sources.json`, and regenerates `SOURCES.md` and `.claude-plugin/marketplace.json`. Commit and push.

For a repo whose skills link to each other (a suite), copy the whole folder as one plugin:

```
node scripts/sync-skills.mjs add https://github.com/<owner>/<repo>/tree/main/skills --name <bundle> --bundle "<description>"
```

It lands in `bundles/<bundle>/` and installs with `/plugin install <bundle>@sebastian-skills`.

Remove one with `node scripts/sync-skills.mjs remove <name>`.

## Updates

A GitHub Action (`.github/workflows/sync-skills.yml`) runs every Monday, re-downloads every skill from its original repo, and commits any changes. Run it by hand from the Actions tab, or locally with `node scripts/sync-skills.mjs sync`. To get the new versions in Claude Code: `/plugin marketplace update sebastian-skills`.

## Skills and credits

See [SOURCES.md](SOURCES.md): skill, original repo, author and license.

<!-- skills:start -->
- **antialgorithm** by [mankidev](https://github.com/mankidev/antialgorithm): `/plugin install antialgorithm --marketplace sebastianov92/claude-skills`
- **astryx** by [meta](https://github.com/meta/astryx): `/plugin install astryx --marketplace sebastianov92/claude-skills`
- **bama** by [daveebbelaar](https://github.com/daveebbelaar/bama): `/plugin install bama --marketplace sebastianov92/claude-skills`
- **captions** by [fahniazz](https://github.com/fahniazz/claude-shorts-skills): `/plugin install captions --marketplace sebastianov92/claude-skills`
- **cartoon-3d-short** by [fahniazz](https://github.com/fahniazz/claude-shorts-skills): `/plugin install cartoon-3d-short --marketplace sebastianov92/claude-skills`
- **find-skills** by [vercel-labs](https://github.com/vercel-labs/skills): `/plugin install find-skills --marketplace sebastianov92/claude-skills`
- **hallmark** by [nutlope](https://github.com/nutlope/hallmark): `/plugin install hallmark --marketplace sebastianov92/claude-skills`
- **ios-hig-design** by [wondelai](https://github.com/wondelai/skills): `/plugin install ios-hig-design --marketplace sebastianov92/claude-skills`
- **liquid-glass-design** by [affaan-m](https://github.com/affaan-m/ECC): `/plugin install liquid-glass-design --marketplace sebastianov92/claude-skills`
- **minecraft-shorts** by [fahniazz](https://github.com/fahniazz/claude-shorts-skills): `/plugin install minecraft-shorts --marketplace sebastianov92/claude-skills`
- **minecraft-story** by [fahniazz](https://github.com/fahniazz/claude-shorts-skills): `/plugin install minecraft-story --marketplace sebastianov92/claude-skills`
- **mobile-ios-design** by [wshobson](https://github.com/wshobson/agents): `/plugin install mobile-ios-design --marketplace sebastianov92/claude-skills`
- **rea** by [morluto](https://github.com/morluto/rea): `/plugin install rea --marketplace sebastianov92/claude-skills`
- **unslop** by [heydamir](https://github.com/heydamir/unslop): `/plugin install unslop --marketplace sebastianov92/claude-skills`
- **ux-audit** by [jezweb](https://github.com/jezweb/claude-skills): `/plugin install ux-audit --marketplace sebastianov92/claude-skills`
- **web-design-reviewer** by [github](https://github.com/github/awesome-copilot): `/plugin install web-design-reviewer --marketplace sebastianov92/claude-skills`
<!-- skills:end -->
