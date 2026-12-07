import React from 'react';

function renderInline(line) {
  const parts = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|_[^_]+_|`[^`]+`)/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**')) {
      parts.push(<strong key={match.index} className="font-semibold">{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('*')) {
      parts.push(<strong key={match.index} className="font-semibold">{token.slice(1, -1)}</strong>);
    } else if (token.startsWith('_')) {
      parts.push(<em key={match.index} className="italic opacity-90">{token.slice(1, -1)}</em>);
    } else if (token.startsWith('`')) {
      parts.push(
        <code key={match.index} className="rounded bg-slate-900/10 px-1 py-0.5 font-mono text-[0.85em]">
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex));
  }
  return parts;
}

export default function MarkdownLite({ text }) {
  const lines = String(text || '').split('\n');
  return (
    <div className="space-y-1 text-sm leading-relaxed">
      {lines.map((line, idx) => (
        <div key={idx} className={line.trim() === '' ? 'h-1.5' : ''}>
          {renderInline(line)}
        </div>
      ))}
    </div>
  );
}
