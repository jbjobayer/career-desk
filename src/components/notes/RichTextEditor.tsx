import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bold, Italic, List, ListOrdered, Underline } from 'lucide-react';
import { sanitizeRichHtml } from '../../utils/richText';

interface RichTextEditorProps {
  noteId: string;
  initialHtml: string;
  placeholder: string;
  onChangeHtml: (html: string) => void;
}

interface ActiveFormats {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  unorderedList: boolean;
  orderedList: boolean;
}

const DEFAULT_FORMATS: ActiveFormats = {
  bold: false,
  italic: false,
  underline: false,
  unorderedList: false,
  orderedList: false,
};

export function RichTextEditor({
  noteId,
  initialHtml,
  placeholder,
  onChangeHtml,
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const composingRef = useRef(false);
  const lastLoadedKeyRef = useRef<string>('');
  const [formats, setFormats] = useState<ActiveFormats>(DEFAULT_FORMATS);
  const [isEmpty, setIsEmpty] = useState(() => !initialHtml.replace(/<[^>]+>/g, '').trim());

  const refreshActiveFormats = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const sel = document.getSelection();
    if (!sel || sel.rangeCount === 0 || !el.contains(sel.anchorNode)) {
      return;
    }
    try {
      setFormats({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline'),
        unorderedList: document.queryCommandState('insertUnorderedList'),
        orderedList: document.queryCommandState('insertOrderedList'),
      });
    } catch {
      // Ignore browser command-state exceptions on detached ranges
    }
  }, []);

  // Load sanitized HTML only when switching to a different note
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (lastLoadedKeyRef.current === noteId) return;
    lastLoadedKeyRef.current = noteId;
    const clean = sanitizeRichHtml(initialHtml);
    el.innerHTML = clean;
    setIsEmpty(!(el.textContent ?? '').trim() && !/<(ul|ol|li)\b/i.test(clean));
    setFormats(DEFAULT_FORMATS);
  }, [noteId, initialHtml]);

  useEffect(() => {
    const onSelectionChange = () => refreshActiveFormats();
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, [refreshActiveFormats]);

  const emitSanitizedChange = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const clean = sanitizeRichHtml(el.innerHTML);
    setIsEmpty(!(el.textContent ?? '').trim() && !/<(ul|ol|li)\b/i.test(clean));
    onChangeHtml(clean);
    refreshActiveFormats();
  }, [onChangeHtml, refreshActiveFormats]);

  const applyCommand = (command: 'bold' | 'italic' | 'underline' | 'insertUnorderedList' | 'insertOrderedList') => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    document.execCommand(command, false);
    emitSanitizedChange();
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const htmlData = e.clipboardData.getData('text/html');
    const textData = e.clipboardData.getData('text/plain');
    if (htmlData) {
      const clean = sanitizeRichHtml(htmlData);
      document.execCommand('insertHTML', false, clean);
    } else if (textData) {
      document.execCommand('insertText', false, textData);
    }
    emitSanitizedChange();
  };

  const toolbarButtons: Array<{
    command: 'bold' | 'italic' | 'underline' | 'insertUnorderedList' | 'insertOrderedList';
    active: boolean;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { command: 'bold', active: formats.bold, label: 'Bold', icon: Bold },
    { command: 'italic', active: formats.italic, label: 'Italic', icon: Italic },
    { command: 'underline', active: formats.underline, label: 'Underline', icon: Underline },
    {
      command: 'insertUnorderedList',
      active: formats.unorderedList,
      label: 'Bullet List',
      icon: List,
    },
    {
      command: 'insertOrderedList',
      active: formats.orderedList,
      label: 'Numbered List',
      icon: ListOrdered,
    },
  ];

  return (
    <div className="rounded-xl border border-[#CBD5E1] dark:border-[#334666] bg-white dark:bg-[#0E1626] overflow-hidden focus-within:border-[#2563EB] dark:focus-within:border-[#60A5FA] focus-within:ring-2 focus-within:ring-[#2563EB]/15 dark:focus-within:ring-[#60A5FA]/20 transition-all">
      {/* Formatting toolbar */}
      <div
        role="toolbar"
        aria-label="Formatting"
        className="flex flex-wrap items-center gap-1 px-2.5 py-2 border-b border-[#DDE4F0] dark:border-[#273651] bg-[#F8FAFC] dark:bg-[#131C2E]"
      >
        {toolbarButtons.map((btn) => {
          const Icon = btn.icon;
          return (
            <button
              key={btn.command}
              type="button"
              aria-label={btn.label}
              aria-pressed={btn.active}
              title={btn.label}
              onMouseDown={(e) => {
                e.preventDefault();
                applyCommand(btn.command);
              }}
              className={`h-8 w-8 rounded-lg inline-flex items-center justify-center transition-colors cursor-pointer ${
                btn.active
                  ? 'bg-[#2563EB] text-white shadow-xs'
                  : 'text-[#334155] dark:text-[#CBD5E1] hover:bg-[#E7EEF9] dark:hover:bg-[#1B2740]'
              }`}
            >
              <Icon className="h-4 w-4" />
            </button>
          );
        })}
      </div>

      {/* Editable content area */}
      <div className="relative">
        {isEmpty && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-3 text-[14.5px] text-[#64748B] dark:text-[#7F93B0] select-none"
          >
            {placeholder}
          </div>
        )}
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="Note content"
          onCompositionStart={() => {
            composingRef.current = true;
          }}
          onCompositionEnd={() => {
            composingRef.current = false;
            emitSanitizedChange();
          }}
          onInput={() => {
            if (!composingRef.current) {
              emitSanitizedChange();
            }
          }}
          onKeyUp={refreshActiveFormats}
          onMouseUp={refreshActiveFormats}
          onPaste={handlePaste}
          className="min-h-[220px] max-h-[420px] overflow-y-auto px-3.5 py-3 text-[14.5px] leading-[1.75] text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:my-1.5 [&_li]:my-0.5 [&_p]:my-1"
        />
      </div>
    </div>
  );
}
