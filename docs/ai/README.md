# How to Use These Prompts with Your Agent

## Recommended Workflow
1. At the start of every session/task, load `SYSTEM.md` first.
2. Then load the specific prompt for the feature you are working on.
3. Optionally load `DESIGN-SYSTEM.md` for any UI-related work.
4. For any news article page, load `/.claude/skills/abflicks-article/SKILL.md` and `ARTICLE-TECHNOLOGIES.md` first. They hold the owner's standing article rules.

## Example Instruction to Agent
> First read `/docs/ai/SYSTEM.md`. Then read the relevant feature prompt (e.g. `MOVIES-DATABASE-2X.md`). Follow the design system rules strictly.

## Goal
Build TFIBuzzZone into the world’s #1 entertainment website for both design and content quality.
