import React, { memo } from 'react';
import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import './chef-markdown.css';

const allowed = ['p','h1','h2','h3','h4','h5','h6','em','strong','del','ul','ol','li','blockquote','table','thead','tbody','tr','th','td','code','pre','hr','br','a','img'];
const components: Components = {
  h1: ({children}) => <h2>{children}</h2>, h2: ({children}) => <h2>{children}</h2>,
  h3: ({children}) => <h3>{children}</h3>, h4: ({children}) => <h3>{children}</h3>,
  h5: ({children}) => <h3>{children}</h3>, h6: ({children}) => <h3>{children}</h3>,
  // Never expose links, external content, raw HTML or arbitrary attributes from model output.
  a: ({children}) => <span className="df-chef-link-text">{children}</span>,
  img: ({alt}) => alt ? <span>{alt}</span> : null,
  table: ({children}) => <div className="df-chef-table-scroll" role="region" aria-label="Chef comparison table, scroll horizontally if needed" tabIndex={0}><table>{children}</table></div>,
  th: ({children}) => <th scope="col">{children}</th>, td: ({children}) => <td>{children}</td>,
};

// Some chat models wrap their entire answer in a Markdown fence or omit a small comparison table separator.
// Repair only simple pipe-delimited rows outside code fences; parsing and rendering remain CommonMark/GFM.
export function normalizeChefMarkdown(text: string): string {
  let content = text.slice(0, 12_000).replace(/\r\n?/g,'\n').trim();
  const outer = /^```(?:markdown|md)\s*\n([\s\S]*?)\n```$/i.exec(content);
  if (outer && !/^```/m.test(outer[1])) content = outer[1].trim();
  const lines = content.split('\n');
  const result: string[] = [];
  let fence: string | null = null;
  const pipeCells = (line: string): number => {
    const s = line.trim();
    return s.startsWith('|') && s.endsWith('|') && !s.includes('\\|') && !s.includes('`') ? s.slice(1,-1).split('|').length : 0;
  };
  const separator = (line: string): boolean => /^\s*\|?\s*:?[-]{3,}:?\s*(?:\|\s*:?[-]{3,}:?\s*)+\|?\s*$/.test(line);
  for (let i=0;i<lines.length;i++) {
    const match = /^\s{0,3}(`{3,}|~{3,})/.exec(lines[i]);
    if (match) { if (!fence) fence=match[1][0]; else if(fence===match[1][0]) fence=null; result.push(lines[i]); continue; }
    const count = pipeCells(lines[i]);
    if (!fence && count >= 2 && count <= 4 && !separator(lines[i]) && i+1<lines.length && pipeCells(lines[i+1])===count) {
      let end=i+1;while(end<lines.length && pipeCells(lines[end])===count) end++;
      // Only repair a bounded, comparison-like group with at least a header and two matching rows.
      const hasDivider=separator(lines[i+1]);
      if (hasDivider || (end-i >= 3 && end-i <= 6 && !lines.slice(i+1,end).some(separator))) {
        if (result.length && result.at(-1)?.trim()) result.push('');
        result.push(lines[i]);if(!hasDivider)result.push('| '+Array(count).fill('---').join(' | ')+' |');
        result.push(...lines.slice(i+1,end)); if(end<lines.length && lines[end].trim())result.push('');i=end-1;continue;
      }
    }
    result.push(lines[i]);
  }
  return result.join('\n');
}
export const ChefMarkdown = memo(function ChefMarkdown({text}:{text:string}) {
 return <div className="df-chef-markdown" dir="auto"><Markdown remarkPlugins={[remarkGfm]} skipHtml allowedElements={allowed} unwrapDisallowed components={components} urlTransform={()=>''}>{normalizeChefMarkdown(text)}</Markdown></div>;
});
