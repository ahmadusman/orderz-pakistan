import React, { useState, useEffect, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import { Send, Bot, Sparkles, Loader2, ArrowLeft } from 'lucide-react';
import MessageBubble from '@/components/assistant/MessageBubble';

const QUICK_PROMPTS = [
  'Which package is right for me?',
  'How do I sign up and get started?',
  'How do I upload my menu?',
  'How does the Design Studio work?',
  'How does the Kitchen Display work?',
  'How do I manage tables?',
  'How does the POS system work?',
  'How do I launch my PWA app in 10 minutes?'
];

export default function SupportAssistant() {
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const messagesEndRef = useRef(null);

  useEffect(() => {
    let unsubscribe = null;
    (async () => {
      try {
        const list = await base44.agents.listConversations({ agent_name: 'support_assistant' });
        let conv = list && list.length > 0 ? list[0] : null;
        if (!conv) {
          conv = await base44.agents.createConversation({
            agent_name: 'support_assistant',
            metadata: { name: 'OrderFlow Support Chat' }
          });
        }
        setConversation(conv);
        setMessages(conv.messages || []);
        unsubscribe = base44.agents.subscribeToConversation(conv.id, (data) => {
          setMessages(data.messages || []);
          const last = data.messages && data.messages[data.messages.length - 1];
          if (last && last.role === 'assistant' && last.content) setIsSending(false);
        });
        setLoading(false);
      } catch (e) {
        setError('Could not start the assistant. Please refresh the page.');
        setLoading(false);
      }
    })();
    return () => { if (unsubscribe) unsubscribe(); };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  const handleSend = async (text) => {
    const content = (text ?? input).trim();
    if (!content || !conversation || isSending) return;
    setInput('');
    setError('');
    setIsSending(true);
    try {
      await base44.agents.addMessage(conversation, { role: 'user', content });
    } catch (e) {
      setIsSending(false);
      setError('Failed to send message. Please try again.');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[80vh]">
        <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
      </div>
    );
  }

  const showQuickPrompts = messages.length === 0;

  return (
    <div className="flex flex-col h-[calc(100vh-64px)] max-w-3xl mx-auto bg-white">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-200 bg-gradient-to-r from-blue-600 to-blue-500 text-white rounded-t-lg">
        <Link to="/" className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center flex-shrink-0 transition">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
          <Bot className="w-5 h-5" />
        </div>
        <div>
          <h1 className="font-semibold flex items-center gap-2">OrderFlow Assistant <Sparkles className="w-4 h-4" /></h1>
          <p className="text-xs text-blue-100">Packages · Menu · Design · Kitchen · Tables · POS · PWA</p>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-6 space-y-4 bg-gray-50">
        {showQuickPrompts && (
          <div className="text-center py-8">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-blue-100 flex items-center justify-center">
              <Bot className="w-8 h-8 text-blue-600" />
            </div>
            <h2 className="text-xl font-bold text-gray-800 mb-2">Hi! I'm your OrderFlow Assistant 👋</h2>
            <p className="text-gray-500 mb-6">Ask me anything, or pick a topic below to get started.</p>
            <div className="grid sm:grid-cols-2 gap-2 max-w-lg mx-auto">
              {QUICK_PROMPTS.map((p) => (
                <button
                  key={p}
                  onClick={() => handleSend(p)}
                  className="text-left text-sm px-3 py-2 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 hover:border-blue-400 transition text-gray-700"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => <MessageBubble key={i} message={m} />)}
        {isSending && (
          <div className="flex justify-start">
            <div className="bg-white border border-gray-200 rounded-2xl px-4 py-3 shadow-sm">
              <div className="flex gap-1">
                <span className="w-2 h-2 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
                <span className="w-2 h-2 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
                <span className="w-2 h-2 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
              </div>
            </div>
          </div>
        )}
        {error && <p className="text-center text-sm text-red-500">{error}</p>}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="border-t border-gray-200 p-4 bg-white">
        <div className="flex gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleSend(); }}
            placeholder="Ask about packages, menu, design, kitchen, POS..."
            className="flex-1 px-4 py-2.5 rounded-full border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none text-sm"
          />
          <Button onClick={() => handleSend()} disabled={isSending || !input.trim()} className="rounded-full w-11 h-11 p-0 bg-blue-600 hover:bg-blue-700">
            <Send className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}