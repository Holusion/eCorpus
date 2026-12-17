import Handlebars from "handlebars";
import sanitizeHtml from "sanitize-html";

/**
 * A scene's title, introduction and copyright notice may hold some HTML, that Voyager shows as is.
 * Voyager's Story sanitizes them when they're typed (see CollectionTaskView in source/voyager),
 * but a document can be written by other means (API, zip import…): they're sanitized again
 * whenever they're shown here, with the same rules.
 */

/** A title may only be in italics, like in Voyager's Story */
export function sanitizeTitle(text: string): string {
  return sanitizeHtml(text, {
    allowedTags: ["i"],
  });
}

/** A copyright notice may have bold, italics and links, like in Voyager's Story */
export function sanitizeCopyright(text: string): string {
  return sanitizeHtml(text, {
    allowedTags: ["i", "b", "a"],
  });
}

/**
 * An introduction may have an annotation's lead's HTML (with links), plus paragraphs, line breaks and headings,
 * like Voyager's `sanitizeIntro`.
 */
export function sanitizeIntro(text: string): string {
  return sanitizeHtml(text, {
    allowedTags: ["p", "br", "h1", "h2", "h3", "h4", "h5", "h6", "b", "i", "em", "strong", "a", "sup", "sub"],
    allowedAttributes: {
      "a": ["href", "target"],
    },
  });
}

/**
 * The introduction is shown pre-formatted (`white-space: pre-line`), but its paragraphs and headings break lines already:
 * drops a line break typed next to them or after a <br>, else they'd add an empty line.
 * Voyager's `preformatIntro`, in HelpMain.ts
 */
export function preformatIntro(intro: string): string {
  return intro
    .replace(/(<\/(?:p|h[1-6])>|<br\s*\/?>)[ \t]*\r?\n/gi, "$1")
    .replace(/\r?\n[ \t]*(?=<(?:p|h[1-6])[\s>])/gi, "");
}

/**
 * Handlebars helper: `sanitizeTitle`
 *
 * Renders a scene's title, keeping only its italics. Its output isn't escaped again.
 *
 * Template syntax:
 *   <h2>{{sanitizeTitle displayedTitle}}</h2>
 */
export function sanitizeTitleHelper(this: any, text: unknown): Handlebars.SafeString {
  return new Handlebars.SafeString(typeof text === "string" ? sanitizeTitle(text) : "");
}

/**
 * Handlebars helper: `sanitizeCopyright`
 *
 * Renders a scene's copyright notice, keeping its bold, italics and links. Its output isn't escaped again.
 *
 * Template syntax:
 *   <p class="scene-copyright">{{sanitizeCopyright meta.copyright}}</p>
 */
export function sanitizeCopyrightHelper(this: any, text: unknown): Handlebars.SafeString {
  return new Handlebars.SafeString(typeof text === "string" ? sanitizeCopyright(text) : "");
}

/**
 * Handlebars helper: `sanitizeIntro`
 *
 * Renders a scene's introduction, keeping the HTML Voyager allows in it.
 * Show it in an element with `white-space: pre-line` (`.text-preformatted`), as Voyager does, and not in a <p>:
 * it may have paragraphs and headings. Its output isn't escaped again.
 *
 * Template syntax:
 *   <div class="text-preformatted">{{sanitizeIntro displayedIntro}}</div>
 */
export function sanitizeIntroHelper(this: any, text: unknown): Handlebars.SafeString {
  return new Handlebars.SafeString(typeof text === "string" ? preformatIntro(sanitizeIntro(text)) : "");
}
