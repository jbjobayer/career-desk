import React, { useMemo } from 'react';
import { sanitizeRichHtml } from '../../utils/richText';

interface SafeRichTextViewProps {
  html: string;
  emptyFallback?: string;
}

function domNodeToReact(node: Node, key: string): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  const children = Array.from(el.childNodes).map((child, idx) =>
    domNodeToReact(child, `${key}-${idx}`),
  );

  switch (tag) {
    case 'br':
      return <br key={key} />;
    case 'b':
    case 'strong':
      return (
        <strong key={key} className="font-bold">
          {children}
        </strong>
      );
    case 'i':
    case 'em':
      return (
        <em key={key} className="italic">
          {children}
        </em>
      );
    case 'u':
      return (
        <u key={key} className="underline">
          {children}
        </u>
      );
    case 'ul':
      return (
        <ul key={key} className="list-disc pl-6 my-2 space-y-1">
          {children}
        </ul>
      );
    case 'ol':
      return (
        <ol key={key} className="list-decimal pl-6 my-2 space-y-1">
          {children}
        </ol>
      );
    case 'li':
      return (
        <li key={key} className="leading-[1.75]">
          {children}
        </li>
      );
    case 'p':
      return (
        <p key={key} className="my-1.5 leading-[1.8]">
          {children.length > 0 ? children : <br />}
        </p>
      );
    case 'div':
      return (
        <div key={key} className="my-1 leading-[1.8]">
          {children}
        </div>
      );
    default:
      return <React.Fragment key={key}>{children}</React.Fragment>;
  }
}

export function SafeRichTextView({ html, emptyFallback = '—' }: SafeRichTextViewProps) {
  const rendered = useMemo(() => {
    const clean = sanitizeRichHtml(html);
    if (!clean.trim()) return null;
    if (typeof DOMParser === 'undefined') {
      return clean.replace(/<[^>]*>/g, '');
    }
    const parser = new DOMParser();
    const doc = parser.parseFromString(clean, 'text/html');
    const nodes = Array.from(doc.body.childNodes).map((node, idx) =>
      domNodeToReact(node, `rt-${idx}`),
    );
    const hasContent = (doc.body.textContent ?? '').trim().length > 0 || nodes.length > 0;
    return hasContent ? nodes : null;
  }, [html]);

  if (!rendered) {
    return (
      <p className="text-[14px] text-[#64748B] dark:text-[#94A3B8] italic">
        {emptyFallback}
      </p>
    );
  }

  return (
    <div className="text-[15px] text-[#0F172A] dark:text-[#F8FAFC] leading-[1.8] break-words">
      {rendered}
    </div>
  );
}
