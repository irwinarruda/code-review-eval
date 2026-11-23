import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const Plugins = [remarkGfm];

export function Markdown({ children }: { children: string }) {
  return (
    <div className="reading-surface terminal-prose">
      <ReactMarkdown remarkPlugins={Plugins}>{children}</ReactMarkdown>
    </div>
  );
}
