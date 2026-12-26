/** The article body: blocks stacked with one gap. Markdown tags are styled in ./elements. */
export function Prose({ children }: { children: React.ReactNode }) {
  return (
    <div data-article-body className="flex min-w-0 flex-col gap-[22px]">
      {children}
    </div>
  );
}
