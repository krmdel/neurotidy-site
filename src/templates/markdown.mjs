// markdown.mjs: HTML page to clean Markdown for Accept: text/markdown.
const decode = (s) => String(s ?? "")
  .replace(/&nbsp;/g, " ")
  .replace(/&amp;/g, "&")
  .replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'")
  .replace(/&lt;/g, "<")
  .replace(/&gt;/g, ">");

const stripTags = (html) => decode(html.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();

function inline(html) {
  return decode(String(html ?? "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_, href, text) => `[${stripTags(text)}](${href})`)
    .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, text) => `**${stripTags(text)}**`)
    .replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, text) => `*${stripTags(text)}*`)
    .replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, (_, text) => `\`${stripTags(text)}\``)
    .replace(/<[^>]+>/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim());
}

function convertTable(tableHtml) {
  const rows = [...tableHtml.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((m) =>
    [...m[1].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) => stripTags(c[1]).replace(/\|/g, "\\|"))
  ).filter((r) => r.length);
  if (!rows.length) return "";
  const width = Math.max(...rows.map((r) => r.length));
  const pad = (r) => [...r, ...Array(width - r.length).fill("")];
  const head = pad(rows[0]);
  const body = rows.slice(1).map(pad);
  return [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...body.map((r) => `| ${r.join(" | ")} |`)].join("\n");
}

export function htmlToMarkdown(html, { url, title } = {}) {
  let src = String(html ?? "");
  src = src.replace(/<script[\s\S]*?<\/script>/gi, "");
  src = src.replace(/<style[\s\S]*?<\/style>/gi, "");
  src = src.replace(/<noscript[\s\S]*?<\/noscript>/gi, "");
  const main = (src.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) || src.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i) || [null, src])[1];
  let body = main
    .replace(/<header\b[^>]*class="site"[\s\S]*?<\/header>/gi, "")
    .replace(/<footer\b[^>]*class="site"[\s\S]*?<\/footer>/gi, "");

  body = body.replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, (table) => `\n\n${convertTable(table)}\n\n`);
  body = body.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_, n, text) => `\n\n${"#".repeat(Number(n))} ${stripTags(text)}\n\n`);
  body = body.replace(/<img\b[^>]*alt="([^"]*)"[^>]*>/gi, (_, alt) => (alt ? `\n\n![${alt}]()\n\n` : ""));
  body = body.replace(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/gi, (_, text) => `\n\n*${stripTags(text)}*\n\n`);
  body = body.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_, text) => `\n- ${inline(text)}`);
  body = body.replace(/<\/(ul|ol)>/gi, "\n\n");
  body = body.replace(/<(p|div|section|aside|article|blockquote|figure|nav)\b[^>]*>/gi, "\n\n");
  body = body.replace(/<\/(p|div|section|aside|article|blockquote|figure|nav)>/gi, "\n\n");
  body = inline(body).replace(/\n{3,}/g, "\n\n").trim();

  const h1 = (html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i) || [])[1];
  const heading = title || (h1 ? stripTags(h1) : "Neurotidy");
  const lines = [`# ${heading}`];
  if (url) lines.push("", `Canonical URL: ${url}`);
  lines.push("", body, "", "---", "", "Neurotidy (neurotidy.co) is not the NeuroTyde supplement.", "Contact: Mara, Neurotidy · neurotidy@gmail.com · https://neurotidy.co/contact/", "Sitemap: https://neurotidy.co/sitemap.xml", "llms.txt: https://neurotidy.co/llms.txt");
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

export function markdown404({ url } = {}) {
  return `# Page not found

The URL ${url || "you requested"} does not exist on Neurotidy (neurotidy.co).

Try one of these:

- [Home](https://neurotidy.co/)
- [ADHD Home Reset: 20 printable task cards, $19 once](https://neurotidy.co/adhd-home-reset/)
- [5 Free ADHD Task Cards](https://neurotidy.co/free-adhd-task-cards/)
- [Guides](https://neurotidy.co/guides/)
- [Contact](https://neurotidy.co/contact/)
- [Sitemap](https://neurotidy.co/sitemap.xml)
- [llms.txt](https://neurotidy.co/llms.txt)

Neurotidy (neurotidy.co) is not the NeuroTyde supplement.
`;
}

export function markdownPathFor(urlPath) {
  const path = urlPath.split("?")[0].split("#")[0] || "/";
  if (path === "/" || path === "") return "/index.md";
  if (path.endsWith(".html")) return path.replace(/\.html$/, ".md");
  if (path.endsWith("/")) return `${path}index.md`;
  return `${path}/index.md`;
}
