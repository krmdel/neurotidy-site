// Logs AI and search crawler visits so we can measure whether the engines actually fetch us.
// Static files produce no request logs on Vercel, so this middleware is the only visibility we have.
// Also negotiates Accept: text/markdown for agents, and returns a Markdown 404 for unknown routes.
// User-agent list vendored from github.com/ai-robots-txt/ai.robots.txt (see lib/distribution/seo/ai-bots.json).
export const config = {
  matcher: ["/((?!_vercel|favicon.ico|.*\\.(?:css|js|png|jpg|jpeg|svg|webp|ico|woff|woff2|xml|pdf|txt|md)$).*)"],
};

const BOTS = /(ApifyWebsiteContentCrawler|AI2Bot-DeepResearchEval|GoogleAgent-URLContext|GeistHaus-PageFetcher|Google-CloudVertexBot|MyCentralAIScraperBot|VelenPublicWebCrawler|Gemini-Deep-Research|meta-externalfetcher|Meta-ExternalFetcher|facebookexternalhit|GoogleAgent-Mariner|ISSCyberRiskCrawler|YandexAdditionalBot|Cloudflare-AutoRAG|meta-externalagent|Meta-ExternalAgent|Applebot-Extended|AzureAI-SearchBot|Factset_spyderbot|Google-Gemini-CLI|Google-NotebookLM|GoogleOther-Image|GoogleOther-Video|amazon-QBusiness|Aranet-SearchBot|Claude-SearchBot|Poggio-Citations|Querit-SearchBot|YandexAdditional|FriendlyCrawler|Google-Extended|Google-Firebase|meta-webindexer|Perplexity-User|SBIntuitionsBot|SemrushBot-OCOB|Webzio-Extended|webzio-extended|AmazonBuyForMe|Amzn-SearchBot|ChatGLM-Spider|CloudVertexBot|FirecrawlAgent|MistralAI-User|SemrushBot-SWA|amazon-kendra|atlassian-bot|DuckAssistBot|KunatoCrawler|OAI-SearchBot|PerplexityBot|Reflectionbot|AddSearchBot|Ai2Bot-Dolma|anthropic-ai|ChatGPT-User|ExaSearchBot|Google-Agent|ImagesiftBot|kagi-fetcher|KlaviyoAIBot|QualifiedBot|TikTokSpider|Channel3Bot|Claude-User|CragCrawler|DeepSeekBot|FacebookBot|GoogleOther|ICC-Crawler|imageSpider|BingPreview|DuckDuckBot|AgentTimes|AIWebIndex|bedrockbot|Bytespider|Claude-Web|Crawlspace|EchoboxBot|Manus-User|NotebookLM|TerraCotta|ZanistaBot|Amazonbot|Amzn-User|Brightbot|ClaudeBot|cohere-ai|Kimi-User|LinkupBot|omgilibot|QueritBot|Shap-User|TavilyBot|TongyiBot|TwinAgent|Googlebot|aiHitBot|ApifyBot|Applebot|Bravebot|BuddyBot|Cotoyogi|LinerBot|NagetBot|PanguBot|PetalBot|PhindBot|QuillBot|Thinkbot|Timpibot|YiyanBot|Andibot|Diffbot|HenkBot|iAskBot|NovaAct|ShapBot|WARDBot|WRTNBot|bingbot|AI2Bot|Awario|ExaBot|GPTBot|omgili|YouBot|CCBot|UseAI|wpbot)/i;

const INTERNAL = "x-neurotidy-internal";

function parseAccept(header) {
  return String(header || "")
    .split(",")
    .map((part) => {
      const [type, ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      return { type: type.trim().toLowerCase(), q: q ? Number(q.slice(2)) : 1 };
    })
    .filter((x) => x.type);
}

function wantsMarkdown(accept) {
  const parts = parseAccept(accept);
  if (!parts.length) return false;
  const md = parts.find((p) => p.type === "text/markdown");
  if (!md || md.q <= 0) return false;
  const html = parts.find((p) => p.type === "text/html");
  if (html && html.q > md.q) return false;
  return true;
}

function markdownPath(pathname) {
  if (!pathname || pathname === "/") return "/index.md";
  if (pathname.endsWith(".html")) return pathname.replace(/\.html$/, ".md");
  if (pathname.endsWith("/")) return `${pathname}index.md`;
  return `${pathname}/index.md`;
}

function markdown404(url) {
  const body = `# Page not found

The URL ${url} does not exist on Neurotidy (neurotidy.co).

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
  return new Response(body, {
    status: 404,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      Vary: "Accept",
      "Cache-Control": "public, max-age=0, must-revalidate",
    },
  });
}

function logHit(request) {
  const ua = request.headers.get("user-agent") || "";
  if (ua.includes("neurotidy-")) return;
  const hit = ua.match(BOTS);
  const url = new URL(request.url);
  if (!hit && url.pathname.startsWith("/go/")) {
    let ref = null;
    try {
      const r = new URL(request.headers.get("referer") || "");
      ref = r.host === url.host ? r.pathname : r.host;
    } catch { /* no referrer */ }
    console.log("GOHIT " + JSON.stringify({ path: url.pathname, ts: new Date().toISOString(), ref, country: request.headers.get("x-vercel-ip-country") || null }));
    return;
  }
  if (hit) {
    console.log(
      "BOTHIT " +
        JSON.stringify({
          bot: hit[1],
          path: url.pathname,
          ts: new Date().toISOString(),
          ua: ua.slice(0, 140),
        }),
    );
  }
}

export default async function middleware(request) {
  if (request.headers.get(INTERNAL) === "1") return;

  logHit(request);

  const url = new URL(request.url);
  if (url.pathname.startsWith("/go/")) return;
  if (!wantsMarkdown(request.headers.get("accept"))) return;

  const mdUrl = new URL(markdownPath(url.pathname), url.origin);
  const mdRes = await fetch(mdUrl, { headers: { [INTERNAL]: "1", Accept: "text/plain" } });
  if (mdRes.ok) {
    return new Response(await mdRes.text(), {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        Vary: "Accept",
        "Cache-Control": "public, max-age=0, must-revalidate",
      },
    });
  }

  const htmlRes = await fetch(url, { headers: { [INTERNAL]: "1", Accept: "text/html" }, redirect: "manual" });
  if (htmlRes.status >= 300 && htmlRes.status < 400) return;
  if (htmlRes.status === 404 || htmlRes.status === 410) return markdown404(url.pathname);
  return markdown404(url.pathname);
}
