import React, { useRef, useState, useEffect } from 'react';
import { Send, Sparkles, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { ChatMessage } from '../../types/career';
import { createRecordId, generatePreviewAssistantReply } from '../../services/careerService';
import { formatTimeBD } from '../../utils/formatters';
import { SectionHeader } from '../ui/SectionHeader';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';

export function AIAssistantModule() {
  const { t, language, data, updateData } = useApp();
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [data.chatMessages.length]);

  const sendMessage = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const nowTime = new Date().toTimeString().slice(0, 5);

    const userMsg: ChatMessage = {
      id: createRecordId('msg-u'),
      role: 'user',
      origin: 'user',
      timestamp: nowTime,
      content: trimmed,
    };

    const replyMsg: ChatMessage = {
      id: createRecordId('msg-a'),
      role: 'assistant',
      origin: 'user',
      timestamp: nowTime,
      content: generatePreviewAssistantReply(trimmed, language),
    };

    updateData((prev) => ({
      ...prev,
      chatMessages: [...prev.chatMessages, userMsg, replyMsg],
    }));
    setInput('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  const clearChat = () => {
    updateData((prev) => ({ ...prev, chatMessages: [] }));
  };

  return (
    <div className="space-y-5 min-w-0">
      <SectionHeader
        moduleId="assistant"
        title={t.modules.assistant.title}
        subtitle={t.modules.assistant.subtitle}
        action={
          <Button variant="secondary" size="sm" onClick={clearChat}>
            <Trash2 className="h-3.5 w-3.5" />
            <span>{t.assistant.clearChat}</span>
          </Button>
        }
      />

      <div className="rounded-xl border border-purple-200 dark:border-purple-700/60 bg-purple-50/90 dark:bg-purple-950/35 px-4 py-3 text-[13px] font-medium text-purple-950 dark:text-purple-100 flex items-start gap-2.5 leading-[1.6]">
        <Sparkles className="h-4 w-4 mt-0.5 shrink-0 text-purple-600 dark:text-purple-400" />
        <span>{t.assistant.previewBanner}</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <Card padded={false} className="lg:col-span-8 flex flex-col h-[500px] sm:h-[540px] overflow-hidden min-w-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {data.chatMessages.length === 0 ? (
              <div className="h-full flex items-center justify-center text-[14.5px] text-[#475569] dark:text-[#94A3B8] text-center px-6 leading-[1.65]">
                {t.assistant.inputPlaceholder}
              </div>
            ) : (
              data.chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div className="mb-1 text-xs text-[#475569] dark:text-[#94A3B8]">
                    {msg.role === 'user' ? t.assistant.you : t.assistant.assistantName} ·{' '}
                    <span>{formatTimeBD(msg.timestamp, language)}</span>
                  </div>
                  <div
                    className={`max-w-[92%] sm:max-w-[85%] rounded-2xl px-4 py-3 text-[14.5px] leading-[1.7] whitespace-pre-line break-words shadow-xs ${
                      msg.role === 'user'
                        ? 'bg-gradient-to-br from-blue-600 to-indigo-600 text-white'
                        : 'bg-[#F1F5FD] text-[#0F172A] dark:bg-[#19243A] dark:text-[#F8FAFC] border border-[#DDE4F0] dark:border-[#273651]'
                    }`}
                  >
                    {msg.content}
                  </div>
                </div>
              ))
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={handleSubmit}
            className="border-t border-[#DDE4F0] dark:border-[#273651] p-3 flex items-center gap-2 bg-white dark:bg-[#131C2E]"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t.assistant.inputPlaceholder}
              className="flex-1 min-h-[42px] h-[42px] px-3.5 rounded-xl bg-[#F8FAFE] dark:bg-[#0E1626] border border-[#CBD5E1] dark:border-[#334666] text-[14px] text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#64748B] dark:placeholder:text-[#7F93B0] focus:outline-none focus:border-purple-600 dark:focus:border-purple-400 focus:ring-2 focus:ring-purple-500/15"
            />
            <Button variant="primary" type="submit" disabled={!input.trim()}>
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">{t.assistant.send}</span>
            </Button>
          </form>
        </Card>

        <Card className="lg:col-span-4 space-y-3">
          <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45]">
            {t.assistant.suggestedPromptsTitle}
          </h2>
          <div className="space-y-2.5">
            {t.assistant.suggestedPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => sendMessage(prompt)}
                className="w-full p-3.5 rounded-xl bg-[#F8FAFE] dark:bg-[#0E1626] border border-[#DDE4F0] dark:border-[#273651] hover:border-purple-400 dark:hover:border-purple-400/60 hover:bg-purple-50/70 dark:hover:bg-purple-500/15 text-left text-[14px] font-medium text-[#1E293B] dark:text-[#E2E8F0] hover:text-purple-800 dark:hover:text-purple-200 transition-all duration-150 cursor-pointer leading-[1.55]"
              >
                {prompt}
              </button>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
