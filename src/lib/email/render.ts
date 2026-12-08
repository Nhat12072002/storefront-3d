/**
 * Shared layout for transactional email: wordmark, heading, paragraphs, one optional button and a footer.
 * Mail clients ignore stylesheets and CSS variables, so the layout is a table with inline styles and the
 * palette is repeated here as literals. Every interpolated value is escaped.
 */
import { SITE_URL, STORE } from "@/config/store";

export interface EmailContent {
  heading: string;
  /** One entry per paragraph. A line break inside an entry is kept. */
  paragraphs: string[];
  /** Primary button. A relative `url` is resolved against the site URL; only http and https are allowed. */
  action?: { label: string; url: string };
  /** Extra note above the standard footer, for example why the message was sent. */
  footer?: string;
}

export interface RenderedEmail {
  text: string;
  html: string;
}

/** The button of a message after its URL was validated and made absolute. */
interface ResolvedAction {
  label: string;
  url: string;
}

const PALETTE = {
  page: "#f3f1ec",
  card: "#ffffff",
  border: "#e2ded5",
  ink: "#1b1a18",
  muted: "#6b675f",
  buttonText: "#ffffff",
} as const;

const FONT_STACK = "-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";
const CARD_MAX_WIDTH_PX = 560;
const ALLOWED_LINK_PROTOCOLS = new Set(["http:", "https:"]);

const HTML_ESCAPES = new Map([
  ["&", "&amp;"],
  ["<", "&lt;"],
  [">", "&gt;"],
  ['"', "&quot;"],
  ["'", "&#39;"],
]);

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => HTML_ESCAPES.get(character) ?? character);
}

function escapeHtmlWithLineBreaks(value: string): string {
  return escapeHtml(value).replace(/\r?\n/g, "<br />");
}

/** Absolute, http(s)-only link target. Anything else (for example `javascript:`) is a programming error. */
function resolveActionUrl(url: string): string {
  const resolved = URL.parse(url, SITE_URL);
  if (!resolved || !ALLOWED_LINK_PROTOCOLS.has(resolved.protocol)) {
    throw new Error("Email action URLs must be http(s) URLs or paths on this site.");
  }
  return resolved.href;
}

function standardFooterLines(): string[] {
  return [`${STORE.legalName} · ${STORE.supportEmail}`, STORE.demoNotice];
}

function renderText(content: EmailContent, action: ResolvedAction | null): string {
  const blocks = [STORE.name, content.heading, ...content.paragraphs];
  if (action) blocks.push(`${action.label}:\n${action.url}`);
  blocks.push("--");
  if (content.footer) blocks.push(content.footer);
  blocks.push(standardFooterLines().join("\n"));
  return `${blocks.join("\n\n")}\n`;
}

function paragraphRow(paragraph: string): string {
  const style = `margin:0;font-family:${FONT_STACK};font-size:16px;line-height:1.6;color:${PALETTE.ink};`;
  return `<tr><td style="padding:0 32px 16px;"><p style="${style}">${escapeHtmlWithLineBreaks(paragraph)}</p></td></tr>`;
}

function actionRows(action: ResolvedAction): string {
  const href = escapeHtml(action.url);
  const buttonStyle =
    `display:inline-block;padding:14px 28px;background-color:${PALETTE.ink};color:${PALETTE.buttonText};` +
    `font-family:${FONT_STACK};font-size:16px;font-weight:600;text-decoration:none;border-radius:4px;`;
  const hintStyle = `margin:0;font-family:${FONT_STACK};font-size:13px;line-height:1.5;color:${PALETTE.muted};word-break:break-all;`;
  return [
    `<tr><td style="padding:8px 32px 20px;"><a href="${href}" style="${buttonStyle}">${escapeHtml(action.label)}</a></td></tr>`,
    `<tr><td style="padding:0 32px 16px;"><p style="${hintStyle}">If the button does not work, copy this link into your browser:<br />${href}</p></td></tr>`,
  ].join("\n");
}

function footerRow(content: EmailContent): string {
  const style = `margin:0 0 8px;font-family:${FONT_STACK};font-size:13px;line-height:1.5;color:${PALETTE.muted};`;
  const lines = [...(content.footer ? [content.footer] : []), ...standardFooterLines()];
  const paragraphs = lines.map((line) => `<p style="${style}">${escapeHtmlWithLineBreaks(line)}</p>`).join("");
  return `<tr><td style="padding:20px 32px 24px;border-top:1px solid ${PALETTE.border};">${paragraphs}</td></tr>`;
}

function renderHtml(content: EmailContent, action: ResolvedAction | null): string {
  const wordmarkStyle = `padding:28px 32px 0;font-family:${FONT_STACK};font-size:14px;font-weight:700;letter-spacing:0.28em;color:${PALETTE.ink};`;
  const headingStyle = `margin:0;font-family:${FONT_STACK};font-size:24px;line-height:1.3;font-weight:600;color:${PALETTE.ink};`;
  const cardStyle = `max-width:${CARD_MAX_WIDTH_PX}px;background-color:${PALETTE.card};border:1px solid ${PALETTE.border};`;
  const rows = [
    `<tr><td style="${wordmarkStyle}">${escapeHtml(STORE.name)}</td></tr>`,
    `<tr><td style="padding:20px 32px 16px;"><h1 style="${headingStyle}">${escapeHtml(content.heading)}</h1></td></tr>`,
    ...content.paragraphs.map(paragraphRow),
    ...(action ? [actionRows(action)] : []),
    footerRow(content),
  ];
  return [
    "<!doctype html>",
    '<html lang="en">',
    `<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>${escapeHtml(content.heading)}</title></head>`,
    `<body style="margin:0;padding:0;background-color:${PALETTE.page};">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${PALETTE.page};">`,
    '<tr><td align="center" style="padding:32px 16px;">',
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${cardStyle}">`,
    rows.join("\n"),
    "</table>",
    "</td></tr>",
    "</table>",
    "</body>",
    "</html>",
  ].join("\n");
}

/** Render one message as plain text and as HTML with the same content. */
export function renderEmail(content: EmailContent): RenderedEmail {
  const action = content.action
    ? { label: content.action.label, url: resolveActionUrl(content.action.url) }
    : null;
  return { text: renderText(content, action), html: renderHtml(content, action) };
}
