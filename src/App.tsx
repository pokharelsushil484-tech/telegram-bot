/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState, useRef } from 'react';
import { Bot, CheckCircle, XCircle, Loader2, Send, User, MessageSquare } from 'lucide-react';

type Message = {
  id: number;
  chatId: string;
  username: string;
  text: string;
  sender: 'user' | 'bot';
  timestamp: string;
};

export default function App() {
  const [status, setStatus] = useState<{ botConnected: boolean } | null>(null);
  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState<Message[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => {
        setStatus(data);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Failed to fetch status:', err);
        setLoading(false);
      });

    const fetchMessages = () => {
      fetch('/api/messages')
        .then((res) => res.json())
        .then((data) => {
          setMessages(data);
        })
        .catch((err) => console.error('Failed to fetch messages:', err));
    };

    fetchMessages();
    const interval = setInterval(fetchMessages, 3000); // Poll every 3 seconds
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    // Auto-select first chat if none selected
    if (!selectedChatId && messages.length > 0) {
      setSelectedChatId(messages[messages.length - 1].chatId);
    }
    scrollToBottom();
  }, [messages, selectedChatId]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChatId || !replyText) return;

    setSending(true);

    try {
      const res = await fetch('/api/send-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatId: selectedChatId, message: replyText }),
      });
      
      if (res.ok) {
        setReplyText('');
        // Optimistic update or wait for poll
      } else {
        alert('Failed to send message');
      }
    } catch (err) {
      console.error(err);
      alert('Network error');
    } finally {
      setSending(false);
    }
  };

  // Group messages by chat ID
  const chats = Array.from(new Set(messages.map(m => m.chatId))).map(chatId => {
    const lastMessage = messages.filter(m => m.chatId === chatId).pop();
    return {
      chatId,
      username: lastMessage?.username || 'Unknown',
      lastMessage: lastMessage?.text || '',
      timestamp: lastMessage?.timestamp
    };
  });

  const activeMessages = messages.filter(m => m.chatId === selectedChatId);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-900">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between shadow-sm z-10">
        <div className="flex items-center space-x-3">
          <div className="bg-blue-600 p-2 rounded-lg">
            <Bot className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Telegram Bot Dashboard</h1>
            <div className="flex items-center space-x-4 text-xs mt-0.5">
              <div className="flex items-center">
                <span className={`w-2 h-2 rounded-full mr-1.5 ${status?.botConnected ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
                <span className="text-slate-500">Telegram</span>
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar - Chat List */}
        <div className="w-80 bg-white border-r border-slate-200 flex flex-col">
          <div className="p-4 border-b border-slate-100">
            <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Active Chats</h2>
          </div>
          <div className="flex-1 overflow-y-auto">
            {chats.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-sm">
                <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-20" />
                No chats yet. Send a message to your bot on Telegram to start!
              </div>
            ) : (
              chats.map(chat => (
                <button
                  key={chat.chatId}
                  onClick={() => setSelectedChatId(chat.chatId)}
                  className={`w-full text-left p-4 border-b border-slate-50 hover:bg-slate-50 transition-colors ${selectedChatId === chat.chatId ? 'bg-blue-50 border-l-4 border-l-blue-500' : 'border-l-4 border-l-transparent'}`}
                >
                  <div className="flex justify-between items-start mb-1">
                    <span className="font-semibold text-slate-800 truncate">{chat.username}</span>
                    <span className="text-[10px] text-slate-400">{new Date(chat.timestamp!).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                  </div>
                  <p className="text-xs text-slate-500 truncate">{chat.lastMessage}</p>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Main Chat Area */}
        <div className="flex-1 flex flex-col bg-slate-50">
          {selectedChatId ? (
            <>
              {/* Messages View */}
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {activeMessages.map((msg) => (
                  <div key={msg.id} className={`flex ${msg.sender === 'user' ? 'justify-start' : 'justify-end'}`}>
                    <div className={`max-w-[70%] rounded-2xl px-4 py-3 shadow-sm ${
                      msg.sender === 'user' 
                        ? 'bg-white text-slate-800 rounded-tl-none border border-slate-100' 
                        : 'bg-blue-600 text-white rounded-tr-none'
                    }`}>
                      <div className="flex items-center space-x-2 mb-1">
                        {msg.sender === 'user' ? (
                          <User className="w-3 h-3 opacity-50" />
                        ) : (
                          <Bot className="w-3 h-3 opacity-50" />
                        )}
                        <span className="text-[10px] font-medium uppercase tracking-wider opacity-70">
                          {msg.sender === 'bot' ? 'Operator' : msg.username}
                        </span>
                      </div>
                      <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                      <div className="text-[10px] opacity-40 text-right mt-1">
                        {new Date(msg.timestamp).toLocaleTimeString()}
                      </div>
                    </div>
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>

              {/* Input Area */}
              <div className="p-4 bg-white border-t border-slate-200">
                <form onSubmit={handleSendMessage} className="flex items-center space-x-3">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Type a reply..."
                    className="flex-1 px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                  />
                  <button
                    type="submit"
                    disabled={sending || !replyText.trim()}
                    className="bg-blue-600 hover:bg-blue-700 text-white p-3 rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                  >
                    {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-slate-400">
              <div className="text-center">
                <MessageSquare className="w-12 h-12 mx-auto mb-3 opacity-20" />
                <p>Select a chat to view messages</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


