import fs from "node:fs";
import path from "node:path";
import type { Skill } from "./types.js";

const FRONTMATTER_RE = /^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n([\s\S]*))?$/;

/**
 * Splits optional YAML-like frontmatter delimited by --- lines from Markdown body.
 */
export function splitFrontmatter(text: string): {
  header: Record<string, string>;
  instructions: string;
} {
  const match = FRONTMATTER_RE.exec(text);
  if (!match) {
    return { header: {}, instructions: text.trim() };
  }

  const headerText = match[1] ?? "";
  const instructions = (match[2] ?? "").trim();
  const header: Record<string, string> = {};

  for (const rawLine of headerText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || !line.includes(":")) continue;
    const colonIdx = line.indexOf(":");
    const key = line.slice(0, colonIdx).trim();
    const value = line
      .slice(colonIdx + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
    if (key) {
      header[key] = value;
    }
  }

  return { header, instructions };
}

/**
 * Discovers skills from skills/<folder>/SKILL.md inside the working directory.
 */
export function loadSkills(cwd: string): Record<string, Skill> {
  const skills: Record<string, Skill> = {};
  const skillsRoot = path.join(cwd, "skills");

  if (!fs.existsSync(skillsRoot)) {
    return skills;
  }

  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(skillsRoot, { withFileTypes: true });
  } catch {
    return skills;
  }

  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    const folderPath = path.join(skillsRoot, entry.name);
    let isDir = entry.isDirectory();
    if (!isDir && entry.isSymbolicLink()) {
      try {
        isDir = fs.statSync(folderPath).isDirectory();
      } catch {
        isDir = false;
      }
    }
    if (!isDir) continue;

    const skillFile = path.join(folderPath, "SKILL.md");
    if (!fs.existsSync(skillFile)) continue;

    let raw: string;
    try {
      raw = fs.readFileSync(skillFile, "utf8");
    } catch {
      continue;
    }

    const { header, instructions } = splitFrontmatter(raw);
    const name = (header.name || entry.name).trim();
    const description = (header.description || "").trim();

    skills[name] = {
      name,
      description,
      instructions,
      folder: `skills/${entry.name}`,
    };
  }

  return skills;
}

/**
 * Renders a skill's instructions with its folder path and argument substitution.
 */
export function renderSkill(skill: Skill, rawArgs: string): string {
  const args = rawArgs.trim();
  let body = skill.instructions;

  if (body.includes("$ARGUMENTS")) {
    body = body.replaceAll("$ARGUMENTS", args);
  } else if (args.length > 0) {
    body = `${body}\n\nARGUMENTS: ${args}`;
  }

  return `Skill folder: ${skill.folder}\n\n${body}`;
}
