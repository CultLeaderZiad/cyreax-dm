import Link from "next/link"
import ReactMarkdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"

const components: Components = {
  h2: ({ children }) => <h2 className="mt-10 mb-4 text-2xl font-bold text-white">{children}</h2>,
  p: ({ children }) => <p className="my-3 leading-relaxed">{children}</p>,
  ul: ({ children }) => <ul className="my-3 list-disc space-y-2 ps-6">{children}</ul>,
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  strong: ({ children }) => <strong className="text-white">{children}</strong>,
  code: ({ children }) => <code dir="ltr" className="text-white">{children}</code>,
  a: ({ href = "", children }) =>
    href.startsWith("/") ? (
      <Link href={href} className="text-[#e5a93c] hover:underline">{children}</Link>
    ) : (
      <a href={href} className="text-[#e5a93c] hover:underline">{children}</a>
    ),
  table: ({ children }) => (
    <div className="mt-2 overflow-x-auto">
      <table className="w-full overflow-hidden rounded-xl border border-white/10 text-start text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-white/[0.04] text-white">{children}</thead>,
  tbody: ({ children }) => <tbody className="divide-y divide-white/[0.06]">{children}</tbody>,
  th: ({ children }) => <th className="px-4 py-3 text-start font-semibold">{children}</th>,
  td: ({ children }) => <td className="px-4 py-3">{children}</td>,
}

/** The Arabic text of a policy page, written as Markdown in lib/legal/ar.ts. */
export function ArabicLegal({ text }: { text: string }) {
  return (
    <div className="mt-10 max-w-none text-neutral-300">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>{text}</ReactMarkdown>
    </div>
  )
}
