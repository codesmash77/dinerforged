import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, Send, ChefHat, Bot, User, Loader2 } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { CHEF_QUESTION_LIMIT, localChefReply } from '../utils/vectorSearch';
import { ChefMarkdown } from '../components/chef/ChefMarkdown';
import { chefSafetyNote, CHEF_SAFETY_SOURCES } from '../../shared/chefGuidance';

type Mode = 'local' | 'cloud';
interface Message { id: number; sender: 'user' | 'chef'; text: string; label?: string; }

const examples = ['Heavy cream substitute', 'Fix broken mayonnaise', 'Why did my vegetables steam?', 'How to deglaze a pan'];
const initial: Message = {
  id: 0, sender: 'chef', label: 'Local tips',
  text: 'Try a substitution or a basic cooking tip. Local replies come from a small built-in guide. Cloud AI is optional.',
};

export const AIChefPage: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [mode, setMode] = useState<Mode>('local');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<Message[]>([initial]);
  const request = useRef<AbortController | null>(null);
  const chat = useRef<HTMLDivElement>(null);
  const nextId = useRef(1);
  const maxMessages = 25;
  useEffect(() => () => { const current = request.current; request.current = null; current?.abort(); }, []);
  useEffect(() => { const view = chat.current; if (view) view.scrollTop = view.scrollHeight; }, [messages, busy]);

  const add = (sender: Message['sender'], text: string, label?: string) => {
    const message = { id: nextId.current++, sender, text, label };
    setMessages(old => [...old.slice(1 - maxMessages), message]);
  };
  async function send(text: string, chosen: Mode = mode) {
    const query = text.trim();
    if (!query || query.length > CHEF_QUESTION_LIMIT || request.current) return;
    add('user', query);
    setInput('');
    const safety = chefSafetyNote(query);
    if (safety) { add('chef', safety, 'Local safety reference'); return; }
    if (chosen === 'local' || !isOnline) {
      add('chef', localChefReply(query), 'Local tips');
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    const timeout = window.setTimeout(() => controller.abort(), 15_000);
    try {
      const reply = await fetch('/.netlify/functions/ai-chef', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: query }), signal: controller.signal,
      });
      if (!reply.ok) throw new Error('Remote reply unavailable.');
      const value: unknown = await reply.json();
      const answer = typeof value === 'object' && value && 'reply' in value ? value.reply : undefined;
      if (typeof answer !== 'string' || !answer.trim() || answer.length > 12_000) throw new Error('Remote reply unavailable.');
      const safetySource = typeof value === 'object' && value && 'source' in value && value.source === 'safety-reference';
      if (request.current === controller) add('chef', answer.trim(), safetySource ? 'Local safety reference' : 'Cloud AI · review before using');
    } catch {
      if (request.current === controller) add('chef', 'Cloud AI is unavailable.\n\n' + localChefReply(query), 'Local tips');
    } finally {
      window.clearTimeout(timeout);
      if (request.current === controller) { request.current = null; setBusy(false); }
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 pb-24 pt-6 sm:px-6 lg:px-8 df-chef">
      <header className="flex items-center gap-3 border-b border-slate-300 pb-4 dark:border-slate-700">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-culinary-500 text-slate-950">
          <ChefHat className="h-6 w-6" aria-hidden="true" />
        </div>
        <div>
          <p className="text-[.65rem] uppercase tracking-widest opacity-70">Kitchen companion</p>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">AI Chef Companion</h1>
        </div>
      </header>
      <fieldset className="mt-3 rounded-lg border border-slate-300 p-2.5 dark:border-slate-700" disabled={busy}>
        <legend className="px-1 text-xs font-semibold">Reply mode</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          <label className="flex min-h-9 items-center gap-2 text-sm"><input type="radio" name="chef-mode" checked={mode === 'local' || !isOnline} onChange={() => setMode('local')} /> Local tips</label>
          <label className="flex min-h-9 items-center gap-2 text-sm"><input type="radio" name="chef-mode" disabled={!isOnline} checked={mode === 'cloud' && isOnline} onChange={() => setMode('cloud')} /> Cloud AI</label>
        </div>
        <p className="text-xs">{!isOnline ? 'Offline: only built-in tips are available.' : mode === 'cloud' ? 'Ordinary cooking questions are shared with the configured free OpenRouter service. Availability varies; safety queries are handled locally. Do not include personal information.' : 'Built-in tips stay on this device. They are not generated by AI.'}</p>
      </fieldset>

      <div ref={chat} role="log" aria-label="Chef conversation" aria-live="polite" aria-relevant="additions" tabIndex={0} className="df-chef-log my-3 min-h-28 space-y-3 overflow-y-auto pr-1">
        {messages.map(msg => (
          <div key={msg.id} className={`flex items-start gap-2 ${msg.sender === 'user' ? 'flex-row-reverse' : ''}`}>
            <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${msg.sender === 'user' ? 'bg-slate-900 text-white dark:bg-slate-700' : 'bg-culinary-500 text-slate-950'}`}>
              {msg.sender === 'user' ? <User className="h-4 w-4" aria-hidden="true" /> : <Bot className="h-4 w-4" aria-hidden="true" />}
            </div>
            <div className={`df-chef-bubble rounded-xl p-3 text-sm leading-relaxed ${msg.sender === 'user' ? 'bg-slate-900 text-white dark:bg-slate-800' : 'border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900'}`}>
              {msg.label && <p className="mb-1 text-[.68rem] font-semibold uppercase tracking-wide opacity-75">{msg.label}</p>}
              {msg.sender === 'chef' ? <ChefMarkdown text={msg.text} /> : <p className="whitespace-pre-wrap break-words">{msg.text}</p>}
            </div>
          </div>
        ))}
        {busy && <p className="flex items-center gap-2 text-xs" role="status"><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> Waiting for Cloud AI…</p>}
      </div>

      <div className="my-2 flex flex-wrap gap-2" aria-label="Try a local tip">
        {examples.map(chip => <button key={chip} type="button" disabled={busy} onClick={() => void send(chip, 'local')} className="rounded-full border border-slate-400 px-3 py-2 text-xs font-semibold">{chip}</button>)}
      </div>
      <details className="df-chef-safety-sources mb-2 text-xs"><summary className="min-h-11 cursor-pointer py-3 font-semibold">Food-safety references</summary><ul className="space-y-1.5 pb-2">{CHEF_SAFETY_SOURCES.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.label}</a></li>)}</ul></details>
      <form onSubmit={event => { event.preventDefault(); void send(input); }} className="flex items-end gap-2">
        <label className="min-w-0 flex-1 text-xs font-semibold">Your cooking question
          <input type="text" maxLength={CHEF_QUESTION_LIMIT} value={input} onChange={event => setInput(event.target.value)} className="mt-1 block min-w-0 w-full rounded-lg border border-slate-400 bg-white px-3 py-2.5 text-sm dark:bg-slate-900" />
        </label>
        <button type="submit" aria-label={mode === 'cloud' && isOnline ? 'Send to Cloud AI' : 'Get local tip'} disabled={busy || !input.trim()} className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg bg-culinary-500 px-3 text-xs font-semibold text-slate-950 disabled:opacity-50">
          {mode === 'cloud' && isOnline ? <Sparkles className="h-4 w-4" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
          {mode === 'cloud' && isOnline ? 'Cloud reply' : 'Get tip'}
        </button>
      </form>
    </div>
  );
};
