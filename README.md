# claude-skills

Sebastian's personal Claude Code skills marketplace. Every folder in `skills/` is one skill (`SKILL.md` + its files) and is published as its own plugin, so you can install them one by one.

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

The repo is private: Claude Code clones it with your GitHub login (`gh auth login` as sebastianov92).

It also works with the [skills CLI](https://github.com/vercel-labs/skills):

```
npx skills add sebastianov92/claude-skills
```

## Add a skill

1. Copy the skill folder into `skills/<name>/` (it must contain `SKILL.md` with `name` and `description` frontmatter). Keep the original `LICENSE` and note the source in `SOURCES.md`.
2. Run `node scripts/build-marketplace.mjs` to regenerate `.claude-plugin/marketplace.json`.
3. Commit and push. Then in Claude Code: `/plugin marketplace update sebastian-skills`.

## Skills

See [SOURCES.md](SOURCES.md).
