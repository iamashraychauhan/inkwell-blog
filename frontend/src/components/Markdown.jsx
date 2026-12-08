import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export const slugifyHeading = (text) =>
  String(text).toLowerCase().replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-");

const textOf = (children) =>
  (Array.isArray(children) ? children : [children]).map((c) => (typeof c === "string" ? c : c?.props?.children ?? "")).join("");

export function extractHeadings(md = "") {
  return [...md.matchAll(/^(##|###)\s+(.+)$/gm)].map((m) => ({
    level: m[1].length,
    text: m[2].replace(/[*_`]/g, ""),
    id: slugifyHeading(m[2].replace(/[*_`]/g, "")),
  }));
}

export default function Markdown({ children, className = "prose" }) {
  return (
    <div className={className}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h2: ({ children }) => <h2 id={slugifyHeading(textOf(children))}>{children}</h2>,
          h3: ({ children }) => <h3 id={slugifyHeading(textOf(children))}>{children}</h3>,
          a: ({ href, children }) => <a href={href} target={href?.startsWith("http") ? "_blank" : undefined} rel="noreferrer">{children}</a>,
          img: ({ src, alt }) => <figure><img src={src} alt={alt || ""} loading="lazy" />{alt && <figcaption>{alt}</figcaption>}</figure>,
        }}
      >
        {children || ""}
      </ReactMarkdown>
    </div>
  );
}
