// Turns the Markdown in docs/ into HTML. Pure functions, so they are tested like
// the rest of the code; the file reads and writes live in scripts/build-site.ts.
import path from "node:path";
import MarkdownIt, { type Token } from "markdown-it";
import { createHighlighter, type Highlighter } from "shiki";
import { pageUrl } from "./docs-config.ts";

export type Heading = { level: number; id: string; text: string };
export type Section = { heading: string; id: string; text: string };
export type Rendered = {
  html: string;
  headings: Heading[];
  links: string[];
  sections: Section[];
};
export type Renderer = (markdown: string, url: string) => Rendered;

type Env = { url: string; links: string[]; blocks: string[]; groups: number };

export const parseFrontMatter = (
  source: string,
): { data: Record<string, string>; body: string } => {
  const match = source.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!match) return { data: {}, body: source };
  const [whole = "", header = ""] = match;
  const entries = header.split("\n").map((line): [string, string] => {
    const [key = "", ...value] = line.split(":");
    return [key.trim(), value.join(":").trim()];
  });
  return {
    data: Object.fromEntries(entries),
    body: source.slice(whole.length),
  };
};

export const slugify = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");

export const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** The path from one site URL to another, relative so the site works under any base path. */
export const relativeUrl = (from: string, to: string): string => {
  const relative = path.posix.relative(from, to);
  if (!relative) return "./";
  return to.endsWith("/") ? `${relative}/` : relative;
};

const LANGUAGES: Record<string, string> = {
  sh: "bash",
  shell: "bash",
  ts: "typescript",
};

export const parseInfo = (info: string): { lang: string; label: string } => {
  const [, lang = "", label = ""] =
    info.trim().match(/^(\S*)(?:\s+\[([^\]]+)\])?/) ?? [];
  return { lang, label };
};

const highlight = (highlighter: Highlighter, code: string, lang: string) => {
  const language = LANGUAGES[lang] ?? lang;
  if (!highlighter.getLoadedLanguages().includes(language)) {
    return `<pre class="shiki"><code>${escapeHtml(code)}</code></pre>`;
  }
  return highlighter.codeToHtml(code, {
    lang: language,
    themes: { light: "github-light", dark: "github-dark" },
    defaultColor: false,
  });
};

const codeBlock = (
  highlighter: Highlighter,
  info: string,
  code: string,
  titled = true,
): string => {
  const { lang, label } = parseInfo(info);
  const title =
    titled && label ? `<div class="code-title">${escapeHtml(label)}</div>` : "";
  return `<div class="code-block">${title}<button class="copy" type="button" data-copy-code>Copy</button>${highlight(highlighter, code.replace(/\n$/, ""), lang)}</div>`;
};

const FENCE = /^```(.*)\n([\s\S]*?)\n```$/gm;

const codeGroup = (
  highlighter: Highlighter,
  inner: string,
  id: number,
): string => {
  const tabs = [...inner.matchAll(FENCE)].map(
    ([, info = "", code = ""], i) => ({
      label: parseInfo(info).label || `Tab ${i + 1}`,
      html: codeBlock(highlighter, info, code, false),
    }),
  );
  const controls = tabs
    .map(
      ({ label }, i) =>
        `<input type="radio" class="tab-input" name="group-${id}" id="group-${id}-${i}"${i ? "" : " checked"}><label class="tab-label" for="group-${id}-${i}" data-label="${escapeHtml(label)}">${escapeHtml(label)}</label>`,
    )
    .join("");
  const panels = tabs
    .map(({ html }) => `<div class="tab-panel">${html}</div>`)
    .join("");
  return `<div class="code-group">${controls}<div class="panels">${panels}</div></div>`;
};

const CALLOUT_TITLES: Record<string, string> = {
  tip: "Tip",
  info: "Note",
  warning: "Warning",
  danger: "Danger",
};

/** Replaces `::: code-group` and `::: tip` blocks. Code goes in `env.blocks`, and a comment marks its place. */
const preprocess = (
  highlighter: Highlighter,
  source: string,
  env: Env,
): string =>
  source
    .replace(/^::: code-group\n([\s\S]*?)\n:::$/gm, (_, inner: string) => {
      env.groups += 1;
      env.blocks.push(codeGroup(highlighter, inner, env.groups));
      return `
<!--block:${env.blocks.length - 1}-->
`;
    })
    .replace(
      /^::: (tip|info|warning|danger)(?: (.+))?\n([\s\S]*?)\n:::$/gm,
      (_, kind: string, title: string | undefined, body: string) =>
        `<div class="callout ${kind}">
<p class="callout-title">${escapeHtml(title ?? CALLOUT_TITLES[kind] ?? kind)}</p>

${body}

</div>`,
    );

const inlineText = (token: Token): string =>
  (token.children ?? [])
    .filter(({ type }) => type === "text" || type === "code_inline")
    .map(({ content }) => content)
    .join("");

const CUSTOM_ID = /\s*\{#([\w-]+)\}$/;

/** Gives every heading an id: a `{#custom-id}` suffix if it has one, otherwise a slug of its text. */
const identify = (tokens: Token[]): Heading[] =>
  tokens.flatMap((token, index) => {
    const inline = tokens[index + 1];
    if (token.type !== "heading_open" || !inline) return [];
    const text = inlineText(inline);
    const [, custom] = text.match(CUSTOM_ID) ?? [];
    const clean = text.replace(CUSTOM_ID, "");
    inline.children?.forEach((child) => {
      child.content = child.content.replace(CUSTOM_ID, "");
    });
    const id = custom ?? slugify(clean);
    token.attrSet("id", id);
    return [{ level: Number(token.tag.slice(1)), id, text: clean }];
  });

/** What search should find: prose and code, with the whitespace squashed. */
const searchableText = (token: Token): string => {
  if (token.type === "fence") return token.content.replace(/\s+/g, " ").trim();
  return token.type === "inline" ? inlineText(token) : "";
};

const sectionsOf = (tokens: Token[]): Section[] =>
  tokens.reduce<Section[]>((sections, token, index) => {
    const previous = tokens[index - 1];
    if (token.type === "heading_open") {
      const heading = inlineText(tokens[index + 1] as Token);
      return [
        ...sections,
        { heading, id: String(token.attrGet("id") ?? ""), text: "" },
      ];
    }
    const text = searchableText(token);
    if (!text || previous?.type === "heading_open") return sections;
    const last = sections.at(-1);
    return last
      ? [
          ...sections.slice(0, -1),
          { ...last, text: `${last.text} ${text}`.trim() },
        ]
      : sections;
  }, []);

type Markdown = InstanceType<typeof MarkdownIt>;

const createMarkdown = (highlighter: Highlighter): Markdown => {
  const md = new MarkdownIt({ html: true, linkify: true });

  md.renderer.rules.fence = (tokens, index) => {
    const { info, content } = tokens[index] as Token;
    return codeBlock(highlighter, info, content);
  };

  md.renderer.rules.heading_open = (tokens, index) => {
    const token = tokens[index] as Token;
    const { tag } = token;
    const id = String(token.attrGet("id") ?? "");
    const anchor =
      id && tag !== "h1"
        ? `<a class="anchor" href="#${id}" aria-label="Link to this section">#</a>`
        : "";
    return `<${tag}${id ? ` id="${id}"` : ""}>${anchor}`;
  };

  md.renderer.rules.link_open = (tokens, index, _options, rawEnv: unknown) => {
    const env = rawEnv as Env;
    const token = tokens[index] as Token;
    const href = String(token.attrGet("href") ?? "");
    if (!href.startsWith("/")) {
      return `<a href="${escapeHtml(href)}" rel="noopener">`;
    }
    const [target = "", hash] = href.split("#");
    env.links.push(href);
    const url = relativeUrl(env.url, pageUrl(target));
    return `<a href="${url}${hash ? `#${hash}` : ""}">`;
  };

  return md;
};

export const createRenderer = async (): Promise<Renderer> => {
  const highlighter = await createHighlighter({
    themes: ["github-light", "github-dark"],
    langs: ["bash", "yaml", "json", "typescript", "groovy"],
  });
  const md = createMarkdown(highlighter);

  return (markdown, url) => {
    const env: Env = { url, links: [], blocks: [], groups: 0 };
    const tokens = md.parse(preprocess(highlighter, markdown, env), env);
    const headings = identify(tokens);
    const html = md.renderer
      .render(tokens, md.options, env)
      .replace(
        /<!--block:(\d+)-->/g,
        (_: string, n: string) => env.blocks[Number(n)] ?? "",
      );
    return { html, headings, links: env.links, sections: sectionsOf(tokens) };
  };
};

export type Example = { lang: string; label: string; code: string };

const parse = (markdown: string): Token[] =>
  new MarkdownIt({ html: true }).parse(markdown, {});

/** The code blocks of a page, read with the Markdown parser. */
export const fences = (markdown: string): Example[] =>
  parse(markdown)
    .filter(({ type }) => type === "fence")
    .map(({ info, content }) => ({
      ...parseInfo(info),
      code: content.replace(/\n$/, ""),
    }));

/** The `##` headings of a page, read with the Markdown parser. */
export const sectionTitles = (markdown: string): string[] => {
  const tokens = parse(markdown);
  return tokens.flatMap((token, index) =>
    token.type === "heading_open" && token.tag === "h2"
      ? [inlineText(tokens[index + 1] as Token)]
      : [],
  );
};
