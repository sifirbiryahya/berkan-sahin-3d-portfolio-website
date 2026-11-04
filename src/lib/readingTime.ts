import { READING_WORDS_PER_MINUTE } from "@/config/posts";

const FRONTMATTER_BLOCK = /^﻿?---\r?\n[\s\S]*?\r?\n---\r?\n?/;

/** Removes the leading `---` YAML block of an MDX/Markdown file, if there is one. */
export function stripFrontmatter(source: string): string {
  return source.replace(FRONTMATTER_BLOCK, "");
}

/** Markdown/MDX syntax that is not read aloud: code fences, inline code, images, tags, markers. */
function toPlainText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/^[\s>#*+-]+/gm, " ")
    .replace(/[*_~|]/g, " ");
}

export function countWords(markdown: string): number {
  const words = toPlainText(markdown).match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu);
  return words?.length ?? 0;
}

/** Whole minutes to read the post body, never less than 1. */
export function readingMinutes(source: string): number {
  const words = countWords(stripFrontmatter(source));
  return Math.max(1, Math.ceil(words / READING_WORDS_PER_MINUTE));
}
