import type { ReactNode } from 'react';

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Face({ employee, photo, color = '#6b3a1f' }: { employee: { name: string }; photo?: string; color?: string }) {
  if (photo) return <img className="face" src={photo} alt="" />;
  return <span className="face" style={{ background: color }} aria-hidden="true">{initials(employee.name)}</span>;
}

export function Loaf() {
  return (
    <svg width="52" height="52" viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#F6D48A" />
      <path d="M14 42c2-16 10-24 18-24s16 8 18 24v6H14v-6z" fill="#9C341F" />
      <path d="M24 40c2-6 6-9 8-9s6 3 8 9" fill="none" stroke="#FFFCF8" strokeWidth="3" strokeLinecap="round" />
      <path d="M32 20c-4-6-4-10 0-14 4 4 4 8 0 14z" fill="#146C43" />
    </svg>
  );
}

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) => (
    part.startsWith('**') ? <strong key={index}>{part.slice(2, -2)}</strong> : <span key={index}>{part}</span>
  ));
}

export function Guide({ markdown }: { markdown: string }) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (!list.length) return;
    const items = list;
    list = [];
    blocks.push(<ol key={blocks.length}>{items.map((item, index) => <li key={index}>{inline(item)}</li>)}</ol>);
  };
  for (const line of lines) {
    if (line.startsWith('## ')) {
      flush();
      blocks.push(<h2 key={blocks.length}>{inline(line.slice(3))}</h2>);
    } else if (line.startsWith('# ')) {
      flush();
      blocks.push(<h1 key={blocks.length}>{inline(line.slice(2))}</h1>);
    } else if (/^\d+\.\s/.test(line)) {
      list.push(line.replace(/^\d+\.\s/, ''));
    } else if (line.trim() === '') {
      flush();
    } else if (line.startsWith('- ')) {
      flush();
      blocks.push(<p key={blocks.length}>{inline(line.slice(2))}</p>);
    } else {
      flush();
      blocks.push(<p key={blocks.length}>{inline(line)}</p>);
    }
  }
  flush();
  return <article className="guide">{blocks}</article>;
}
