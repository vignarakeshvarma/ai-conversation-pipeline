import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  MessageSquare,
  Plus,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Info,
  Settings,
  Trash2,
  Sparkles,
  Volume2,
  Square,
  Copy,
  Check,
  RotateCcw,
} from "lucide-react";
import "./App.css";

type Message = {
  role: "user" | "assistant";
  content: string;
  summary?: string;
};

type Conversation = {
  id: string;
  title: string;
  messages: Message[];
};

type Page = "chat" | "about" | "settings";
type ResponseLength = "concise" | "balanced" | "detailed";

const STORAGE_KEY = "voxai_conversations_v1";
const ACTIVE_CHAT_KEY = "voxai_active_chat_v1";

// Split text into sentences, preserving punctuation and whitespace.
function getSentenceSegments(text: string): string[] {
  const segments = text.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g);
  return segments?.length ? segments : [text];
}

function loadSavedConversations(): Conversation[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return [];

    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) return [];

    return parsed.filter(
      (chat): chat is Conversation =>
        chat &&
        typeof chat.id === "string" &&
        typeof chat.title === "string" &&
        Array.isArray(chat.messages) &&
        chat.messages.every(
          (message: unknown) =>
            message &&
            typeof message === "object" &&
            "role" in message &&
            "content" in message &&
            ((message as Message).role === "user" ||
              (message as Message).role === "assistant") &&
            typeof (message as Message).content === "string"
        )
    );
  } catch {
    return [];
  }
}

function loadSavedActiveChatId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_CHAT_KEY);
  } catch {
    return null;
  }
}

function App() {
  const [conversations, setConversations] = useState<Conversation[]>(
    loadSavedConversations
  );

  const [activeChatId, setActiveChatId] = useState<string | null>(
    loadSavedActiveChatId
  );

  const [input, setInput] = useState("");

  const [responseLength, setResponseLength] =
    useState<ResponseLength>("balanced");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [voiceLoadingIndex, setVoiceLoadingIndex] = useState<string | null>(
    null
  );
  const [playingIndex, setPlayingIndex] = useState<string | null>(null);
  const [summarizingIndex, setSummarizingIndex] = useState<number | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<string | null>(null);

  // Sentence highlighting states
  const [activeHighlightKey, setActiveHighlightKey] = useState<string | null>(
    null
  );
  const [highlightedSentenceIndex, setHighlightedSentenceIndex] = useState(0);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [page, setPage] = useState<Page>("chat");
  const [searchTerm, setSearchTerm] = useState("");

  const chatEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);

  const [showScrollLatest, setShowScrollLatest] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);

  const activeConversation = conversations.find(
    (conversation) => conversation.id === activeChatId
  );

  const messages = activeConversation?.messages ?? [];

  // Render text with a moving sentence highlight during audio playback.
  function renderSpeechText(text: string, playbackKey: string) {
    const segments = getSentenceSegments(text);

    if (
      activeHighlightKey !== playbackKey ||
      playingIndex !== playbackKey
    ) {
      return text;
    }

    return segments.map((sentence, sentenceIndex) => (
      <span
        key={sentenceIndex}
        style={{
          background:
            sentenceIndex === highlightedSentenceIndex
              ? "rgba(99, 102, 241, 0.25)"
              : "transparent",
          color:
            sentenceIndex === highlightedSentenceIndex
              ? "#c7d2fe"
              : "inherit",
          borderRadius: "4px",
          transition: "background 0.3s ease, color 0.3s ease",
          boxShadow:
            sentenceIndex === highlightedSentenceIndex
              ? "0 0 0 2px rgba(99, 102, 241, 0.18)"
              : "none",
        }}
      >
        {sentence}
      </span>
    ));
  }

  // Save conversations to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
    } catch (storageError) {
      console.warn("Unable to save VoxAI chat history:", storageError);
    }
  }, [conversations]);

  // Save active chat ID
  useEffect(() => {
    try {
      if (activeChatId) {
        localStorage.setItem(ACTIVE_CHAT_KEY, activeChatId);
      } else {
        localStorage.removeItem(ACTIVE_CHAT_KEY);
      }
    } catch (storageError) {
      console.warn("Unable to save active VoxAI chat:", storageError);
    }
  }, [activeChatId]);

  // Smart scrolling
  useEffect(() => {
    if (isNearBottomRef.current) {
      chatEndRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "end",
      });
      setShowScrollLatest(false);
    } else if (messages.length > 0) {
      setShowScrollLatest(true);
    }
  }, [messages]);

  function handleMessagesScroll() {
    const container = messagesContainerRef.current;
    if (!container) return;

    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;

    const nearBottom = distanceFromBottom < 120;

    isNearBottomRef.current = nearBottom;
    setShowScrollLatest(!nearBottom && messages.length > 0);
  }

  function scrollToLatest() {
    const container = messagesContainerRef.current;
    if (!container) return;

    isNearBottomRef.current = true;
    setShowScrollLatest(false);

    container.scrollTo({
      top: container.scrollHeight,
      behavior: "smooth",
    });
  }

  // Copy text to clipboard
  async function copyResponse(text: string, copyKey: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(copyKey);

      setTimeout(() => {
        setCopiedIndex((current) => (current === copyKey ? null : current));
      }, 1500);
    } catch (err) {
      console.error("Copy error:", err);
      setError("Unable to copy text. Please try again.");
    }
  }

  // Stop audio playback and clear the sentence highlight.
  function stopAudio() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }

    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }

    setPlayingIndex(null);
    setActiveHighlightKey(null);
    setHighlightedSentenceIndex(0);
  }

  // Create a new conversation
  function createNewChat() {
    if (loading) return;

    stopAudio();
    isNearBottomRef.current = true;
    setShowScrollLatest(false);

    const newId = crypto.randomUUID();

    setConversations((prev) => [
      { id: newId, title: "New chat", messages: [] },
      ...prev,
    ]);

    setActiveChatId(newId);
    setPage("chat");
    setInput("");
    setError("");
  }

  // Open an existing conversation
  function openChat(id: string) {
    if (loading) return;

    stopAudio();
    isNearBottomRef.current = true;
    setShowScrollLatest(false);

    setActiveChatId(id);
    setPage("chat");
    setInput("");
    setError("");
  }

  // Delete a conversation
  function deleteChat(id: string) {
    if (loading) return;

    stopAudio();

    setConversations((prev) => prev.filter((chat) => chat.id !== id));

    if (activeChatId === id) {
      const remaining = conversations.filter((chat) => chat.id !== id);

      setActiveChatId(remaining[0]?.id ?? null);
      setPage("chat");
      setInput("");
      setError("");
    }
  }

  // Send a message and stream the AI response
  async function sendMessage() {
    const userMessage = input.trim();

    if (!userMessage || loading) return;

    let chatId = activeChatId;

    // Create a new chat automatically if necessary
    if (!chatId) {
      chatId = crypto.randomUUID();

      setConversations((prev) => [
        { id: chatId!, title: userMessage.slice(0, 32), messages: [] },
        ...prev,
      ]);

      setActiveChatId(chatId);
    }

    const currentChatId = chatId;

    setInput("");
    setError("");
    setLoading(true);

    setConversations((prev) =>
      prev.map((chat) =>
        chat.id === currentChatId
          ? {
              ...chat,
              title:
                chat.messages.length === 0
                  ? userMessage.slice(0, 32) +
                    (userMessage.length > 32 ? "…" : "")
                  : chat.title,
              messages: [
                ...chat.messages,
                { role: "user", content: userMessage },
                { role: "assistant", content: "" },
              ],
            }
          : chat
      )
    );

    try {
      const response = await fetch(
        "http://127.0.0.1:8000/api/chat/stream",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: userMessage,
            response_length: responseLength,
          }),
        }
      );

      if (!response.ok) {
        throw new Error(`Server error: ${response.status}`);
      }

      if (!response.body) {
        throw new Error("Streaming response body is unavailable.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();

        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";

        for (const event of events) {
          const dataLine = event
            .split("\n")
            .find((line) => line.startsWith("data: "));

          if (!dataLine) continue;

          const data = dataLine.slice(6);

          if (data === "[DONE]") continue;

          const token = JSON.parse(data) as string;

          setConversations((prev) =>
            prev.map((chat) => {
              if (chat.id !== currentChatId) return chat;

              const updatedMessages = [...chat.messages];
              const lastMessage = updatedMessages[updatedMessages.length - 1];

              if (lastMessage?.role === "assistant") {
                updatedMessages[updatedMessages.length - 1] = {
                  ...lastMessage,
                  content: lastMessage.content + token,
                };
              }

              return {
                ...chat,
                messages: updatedMessages,
              };
            })
          );
        }
      }
    } catch (err) {
      console.error(err);

      setError(
        "Unable to connect to the AI. Make sure the backend and Ollama are running."
      );
    } finally {
      setLoading(false);
    }
  }

  // Regenerate an assistant response to its original user question
  async function regenerateMessage(assistantIndex: number) {
    if (loading || !activeChatId) return;

    const chatId = activeChatId;
    const chat = conversations.find((conversation) => conversation.id === chatId);

    if (!chat) return;

    // Find the user question immediately before this assistant response
    let userIndex = assistantIndex - 1;

    while (userIndex >= 0 && chat.messages[userIndex].role !== "user") {
      userIndex--;
    }

    if (userIndex < 0) {
      setError("Could not find the original user question.");
      return;
    }

    const originalQuestion = chat.messages[userIndex].content;

    setError("");
    setLoading(true);
    stopAudio();

    // Clear the previous answer and summary before generating a new one
    setConversations((prev) =>
      prev.map((conversation) => {
        if (conversation.id !== chatId) return conversation;

        const updatedMessages = [...conversation.messages];

        updatedMessages[assistantIndex] = {
          role: "assistant",
          content: "",
        };

        return {
          ...conversation,
          messages: updatedMessages,
        };
      })
    );

    try {
      const response = await fetch(
        "http://127.0.0.1:8000/api/chat/stream",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: originalQuestion,
            response_length: responseLength,
          }),
        }
      );

      if (!response.ok) {
        throw new Error(`Server error: ${response.status}`);
      }

      if (!response.body) {
        throw new Error("Streaming response body is unavailable.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();

        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";

        for (const event of events) {
          const dataLine = event
            .split("\n")
            .find((line) => line.startsWith("data: "));

          if (!dataLine) continue;

          const data = dataLine.slice(6);

          if (data === "[DONE]") continue;

          const token = JSON.parse(data) as string;

          setConversations((prev) =>
            prev.map((conversation) => {
              if (conversation.id !== chatId) return conversation;

              const updatedMessages = [...conversation.messages];
              const currentMessage = updatedMessages[assistantIndex];

              if (currentMessage?.role === "assistant") {
                updatedMessages[assistantIndex] = {
                  ...currentMessage,
                  content: currentMessage.content + token,
                };
              }

              return {
                ...conversation,
                messages: updatedMessages,
              };
            })
          );
        }
      }
    } catch (err) {
      console.error("Regenerate error:", err);
      setError(
        "Unable to regenerate response. Make sure the backend and Ollama are running."
      );
    } finally {
      setLoading(false);
    }
  }

  // Summarize an AI response
  async function summarizeMessage(text: string, index: number) {
    if (!text.trim() || summarizingIndex !== null) return;

    const chatId = activeChatId;
    if (!chatId) return;

    setSummarizingIndex(index);
    setError("");

    try {
      const response = await fetch("http://127.0.0.1:8000/api/summarize", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ text }),
      });

      if (!response.ok) {
        throw new Error(`Summary server error: ${response.status}`);
      }

      const data = (await response.json()) as { summary: string };

      setConversations((prev) =>
        prev.map((chat) => {
          if (chat.id !== chatId) return chat;

          const updatedMessages = [...chat.messages];

          if (updatedMessages[index]?.role === "assistant") {
            updatedMessages[index] = {
              ...updatedMessages[index],
              summary: data.summary,
            };
          }

          return {
            ...chat,
            messages: updatedMessages,
          };
        })
      );
    } catch (err) {
      console.error("Summarize error:", err);
      setError("Unable to summarize response. Please check your backend.");
    } finally {
      setSummarizingIndex(null);
    }
  }

  // Generate and play AI voice with sentence highlighting
  async function speakText(text: string, playbackKey: string) {
    if (!text.trim() || voiceLoadingIndex !== null) return;

    if (playingIndex === playbackKey) {
      stopAudio();
      return;
    }

    stopAudio();
    setError("");
    setVoiceLoadingIndex(playbackKey);

    try {
      const response = await fetch("http://127.0.0.1:8000/api/tts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ text }),
      });

      if (!response.ok) {
        throw new Error(`TTS server error: ${response.status}`);
      }

      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);
      audioUrlRef.current = audioUrl;

      const audio = new Audio(audioUrl);
      audioRef.current = audio;

      // Estimate current sentence based on audio playback progress.
      audio.ontimeupdate = () => {
        if (!audio.duration || !Number.isFinite(audio.duration)) return;

        const segments = getSentenceSegments(text);

        const totalLength = segments.reduce(
          (sum, sentence) => sum + sentence.trim().length,
          0
        );

        if (totalLength === 0) return;

        const progress = audio.currentTime / audio.duration;
        const targetLength = progress * totalLength;

        let accumulatedLength = 0;
        let currentSentence = 0;

        for (let i = 0; i < segments.length; i++) {
          accumulatedLength += segments[i].trim().length;

          if (targetLength <= accumulatedLength) {
            currentSentence = i;
            break;
          }

          currentSentence = i;
        }

        setHighlightedSentenceIndex(currentSentence);
      };

      audio.onended = stopAudio;

      audio.onerror = () => {
        stopAudio();
        setError("Audio playback failed. Please try again.");
      };

      setHighlightedSentenceIndex(0);
      setActiveHighlightKey(playbackKey);
      setPlayingIndex(playbackKey);

      await audio.play();
    } catch (err) {
      console.error("TTS error:", err);
      stopAudio();

      setError(
        "Unable to generate voice. Check your internet connection and try again."
      );
    } finally {
      setVoiceLoadingIndex(null);
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }

  // Clear the current conversation
  function clearCurrentChat() {
    if (loading || !activeChatId) return;

    stopAudio();
    isNearBottomRef.current = true;
    setShowScrollLatest(false);

    setConversations((prev) =>
      prev.map((chat) =>
        chat.id === activeChatId
          ? { ...chat, messages: [], title: "New chat" }
          : chat
      )
    );

    setError("");
    setVoiceLoadingIndex(null);
  }

  const filteredConversations = conversations.filter((chat) =>
    chat.title.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className={`app-shell ${sidebarCollapsed ? "sidebar-is-collapsed" : ""}`}>
      {/* Sidebar */}
      <aside className={`sidebar ${sidebarCollapsed ? "collapsed" : ""}`}>
        <div className="sidebar-top">
          {!sidebarCollapsed && (
            <div className="sidebar-brand">
              <div className="brand-icon">✦</div>
              <span>VoxAI</span>
            </div>
          )}

          <button
            className="icon-button sidebar-toggle"
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setSidebarCollapsed((prev) => !prev)}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen size={18} />
            ) : (
              <PanelLeftClose size={18} />
            )}
          </button>
        </div>

        <button
          className="new-chat-button"
          onClick={createNewChat}
          disabled={loading}
          title="New Chat"
        >
          <Plus size={18} />
          {!sidebarCollapsed && <span>New Chat</span>}
        </button>

        {!sidebarCollapsed && (
          <>
            <div className="sidebar-search">
              <Search size={15} />
              <input
                type="text"
                placeholder="Search conversations"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <div className="history-section">
              <div className="history-heading">RECENT CHATS</div>

              <div className="history-list">
                {filteredConversations.length === 0 ? (
                  <div className="history-empty">
                    {searchTerm
                      ? "No matching chats"
                      : "Your chats will appear here"}
                  </div>
                ) : (
                  filteredConversations.map((chat) => (
                    <div
                      key={chat.id}
                      className={`history-item ${
                        activeChatId === chat.id ? "active" : ""
                      }`}
                    >
                      <button
                        className="history-select"
                        onClick={() => openChat(chat.id)}
                        disabled={loading}
                      >
                        <MessageSquare size={15} />
                        <span>{chat.title}</span>
                      </button>

                      <button
                        className="history-delete"
                        title="Delete conversation"
                        onClick={() => deleteChat(chat.id)}
                        disabled={loading}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}

        <div className="sidebar-bottom">
          <button
            className={`sidebar-nav-button ${page === "about" ? "active" : ""}`}
            onClick={() => setPage("about")}
            title="About VoxAI"
          >
            <Info size={17} />
            {!sidebarCollapsed && <span>About VoxAI</span>}
          </button>

          <button
            className={`sidebar-nav-button ${page === "settings" ? "active" : ""}`}
            onClick={() => setPage("settings")}
            title="Settings"
          >
            <Settings size={17} />
            {!sidebarCollapsed && <span>Settings</span>}
          </button>

          {!sidebarCollapsed && (
            <div className="sidebar-footer">
              <div className="sidebar-footer-icon">✦</div>
              <div>
                <strong>VoxAI</strong>
                <small>Local AI workspace</small>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main Workspace */}
      <main className="workspace">
        <header className="topbar">
          <div className="topbar-title">
            <div className="brand-icon mobile-brand-icon">✦</div>
            <div>
              <h1>VoxAI</h1>
              <span>AI Conversation Pipeline</span>
            </div>
          </div>

          <div className="status">
            <span className="status-dot" />
            Local AI
          </div>
        </header>

        {page === "about" ? (
          <section className="info-page">
            <div className="info-page-heading">
              <div className="info-icon">
                <Sparkles size={22} />
              </div>
              <div>
                <h2>About VoxAI</h2>
                <p>Streaming conversations with voice-powered AI.</p>
              </div>
            </div>

            <div className="info-card about-intro">
              <h3>AI Conversation Pipeline</h3>
              <p>
                VoxAI is an interactive AI assistant that streams responses from a
                local language model and converts them into speech.
              </p>
            </div>

            <div className="info-card">
              <h3>Technology Stack</h3>
              <div className="tech-grid">
                <div>
                  <strong>Frontend</strong>
                  <span>React · TypeScript · Vite</span>
                </div>
                <div>
                  <strong>Backend</strong>
                  <span>Python · FastAPI</span>
                </div>
                <div>
                  <strong>LLM</strong>
                  <span>Ollama · Llama 3.2 1B</span>
                </div>
                <div>
                  <strong>Speech</strong>
                  <span>Edge-TTS · MP3</span>
                </div>
                <div>
                  <strong>Streaming</strong>
                  <span>HTTP streaming · SSE format</span>
                </div>
                <div>
                  <strong>Audio</strong>
                  <span>Browser audio playback</span>
                </div>
              </div>
            </div>

            <div className="info-card">
              <h3>Conversation Pipeline</h3>
              <div className="pipeline-steps">
                {[
                  "User message",
                  "React frontend",
                  "FastAPI backend",
                  "Ollama LLM · Streaming",
                  "Edge-TTS · Speech",
                  "Audio playback",
                ].map((step, index) => (
                  <div className="pipeline-step" key={step}>
                    <span className="pipeline-number">{index + 1}</span>
                    <span>{step}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="info-card">
              <h3>Features</h3>
              <ul className="feature-list">
                <li>Streaming AI responses in real time</li>
                <li>Local LLM inference through Ollama</li>
                <li>Text-to-speech generation</li>
                <li>Listen and stop audio playback</li>
                <li>Sentence highlighting while listening</li>
                <li>Multiple conversation workspace</li>
                <li>Conversation search and management</li>
                <li>AI response summarization</li>
                <li>Copy full responses and summaries</li>
                <li>Regenerate AI responses</li>
              </ul>
            </div>

            <button
              className="back-to-chat-button"
              onClick={() => setPage("chat")}
            >
              ← Back to chat
            </button>
          </section>
        ) : page === "settings" ? (
          <section className="info-page">
            <div className="info-page-heading">
              <div className="info-icon">
                <Settings size={22} />
              </div>
              <div>
                <h2>Settings</h2>
                <p>VoxAI configuration and information.</p>
              </div>
            </div>

            <div className="info-card">
              <h3>AI Model</h3>
              <div className="settings-row">
                <span>Provider</span>
                <strong>Ollama (Local)</strong>
              </div>
              <div className="settings-row">
                <span>Model</span>
                <strong>Llama 3.2 1B</strong>
              </div>
              <div className="settings-row">
                <span>API endpoint</span>
                <strong>localhost:11434</strong>
              </div>
            </div>

            <div className="info-card">
              <h3>Voice</h3>
              <div className="settings-row">
                <span>Speech engine</span>
                <strong>Edge-TTS</strong>
              </div>
              <div className="settings-row">
                <span>Voice</span>
                <strong>Aria · English (US)</strong>
              </div>
              <p className="settings-note">
                Speech generation requires an internet connection.
              </p>
            </div>

            <div className="info-card">
              <h3>Application</h3>
              <div className="settings-row">
                <span>Frontend</span>
                <strong>React + Vite</strong>
              </div>
              <div className="settings-row">
                <span>Backend</span>
                <strong>FastAPI + Python</strong>
              </div>
            </div>

            <button
              className="back-to-chat-button"
              onClick={() => setPage("chat")}
            >
              ← Back to chat
            </button>
          </section>
        ) : (
          <section className="chat-panel">
            <div className="chat-heading">
              <div>
                <h2>AI Conversation</h2>
                <p>Chat, stream, and listen to AI responses.</p>
              </div>

              <button
                className="clear-button"
                onClick={clearCurrentChat}
                disabled={loading || messages.length === 0}
              >
                Clear chat
              </button>
            </div>

            <div
              className="messages"
              ref={messagesContainerRef}
              onScroll={handleMessagesScroll}
            >
              {messages.length === 0 ? (
                <div className="welcome">
                  <div className="welcome-icon">✦</div>
                  <h2>How can I help you today?</h2>
                  <p>Ask anything. Your AI response will stream live.</p>

                  <div className="suggestions">
                    {[
                      "Explain how AI works",
                      "Give me a Python coding tip",
                      "What is a large language model?",
                    ].map((suggestion) => (
                      <button
                        key={suggestion}
                        onClick={() => setInput(suggestion)}
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((message, index) => (
                  <div key={index} className={`message-row ${message.role}`}>
                    <div className="avatar">
                      {message.role === "assistant" ? "✦" : "You"}
                    </div>

                    <div className="message-content">
                      <span className="message-label">
                        {message.role === "assistant" ? "VoxAI" : "You"}
                      </span>

                      <div className="bubble">
                        {message.content
                          ? renderSpeechText(
                              message.content,
                              `response-${index}`
                            )
                          : loading && message.role === "assistant" ? (
                              <span className="typing-indicator">
                                <i />
                                <i />
                                <i />
                              </span>
                            ) : null}
                      </div>

                      {/* Response Actions */}
                      {message.role === "assistant" &&
                        message.content &&
                        !loading && (
                          <div
                            style={{
                              display: "flex",
                              flexWrap: "wrap",
                              gap: "8px",
                              marginTop: "10px",
                            }}
                          >
                            {/* Regenerate Response */}
                            <button
                              className="listen-button"
                              onClick={() => regenerateMessage(index)}
                              disabled={loading}
                              title="Generate a new response to the same question"
                            >
                              <RotateCcw size={14} /> Regenerate
                            </button>

                            {/* Copy Full Response */}
                            <button
                              className="listen-button"
                              onClick={() =>
                                copyResponse(message.content, `response-${index}`)
                              }
                              title="Copy AI response"
                            >
                              {copiedIndex === `response-${index}` ? (
                                <>
                                  <Check size={14} /> Copied!
                                </>
                              ) : (
                                <>
                                  <Copy size={14} /> Copy
                                </>
                              )}
                            </button>

                            {/* Listen Button */}
                            <button
                              className="listen-button"
                              onClick={() =>
                                speakText(message.content, `response-${index}`)
                              }
                              disabled={voiceLoadingIndex !== null}
                            >
                              {voiceLoadingIndex === `response-${index}` ? (
                                "Generating voice..."
                              ) : playingIndex === `response-${index}` ? (
                                <>
                                  <Square size={13} /> Stop audio
                                </>
                              ) : (
                                <>
                                  <Volume2 size={14} /> Listen to response
                                </>
                              )}
                            </button>

                            {/* Summarize Button */}
                            <button
                              className="listen-button"
                              onClick={() =>
                                summarizeMessage(message.content, index)
                              }
                              disabled={summarizingIndex !== null}
                            >
                              <Sparkles size={14} />
                              {summarizingIndex === index
                                ? "Summarizing..."
                                : message.summary
                                  ? "Summarize again"
                                  : "Summarize"}
                            </button>
                          </div>
                        )}

                      {/* Summary Display */}
                      {message.role === "assistant" && message.summary && (
                        <div style={{ marginTop: "16px" }}>
                          <span className="message-label">
                            <Sparkles size={14} /> Summary
                          </span>

                          <div
                            className="bubble"
                            style={{
                              border: "1px solid #343b50",
                              background: "#171d2b",
                              marginTop: "6px",
                            }}
                          >
                            {renderSpeechText(
                              message.summary,
                              `summary-${index}`
                            )}
                          </div>

                          {/* Summary Actions: Copy + Listen */}
                          <div
                            style={{
                              display: "flex",
                              flexWrap: "wrap",
                              gap: "8px",
                              marginTop: "10px",
                            }}
                          >
                            {/* Copy Summary */}
                            <button
                              className="listen-button"
                              onClick={() =>
                                copyResponse(
                                  message.summary!,
                                  `summary-${index}`
                                )
                              }
                              title="Copy summary"
                            >
                              {copiedIndex === `summary-${index}` ? (
                                <>
                                  <Check size={14} /> Copied!
                                </>
                              ) : (
                                <>
                                  <Copy size={14} /> Copy summary
                                </>
                              )}
                            </button>

                            {/* Summary Voice */}
                            <button
                              className="listen-button"
                              onClick={() =>
                                speakText(
                                  message.summary!,
                                  `summary-${index}`
                                )
                              }
                              disabled={voiceLoadingIndex !== null}
                            >
                              {voiceLoadingIndex === `summary-${index}` ? (
                                "Generating voice..."
                              ) : playingIndex === `summary-${index}` ? (
                                <>
                                  <Square size={13} /> Stop audio
                                </>
                              ) : (
                                <>
                                  <Volume2 size={14} /> Listen to response
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}

              {error && <div className="error-message">{error}</div>}

              <div ref={chatEndRef} />

              {showScrollLatest && (
                <button
                  className="scroll-latest-button"
                  onClick={scrollToLatest}
                  aria-label="Scroll to latest message"
                >
                  ↓ Latest
                </button>
              )}
            </div>

            {/* Composer */}
            <div className="composer">
              {/* Response Length Selector */}
              <div
                className="response-length-control"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "0 4px 10px",
                  color: "#a5acc0",
                  fontSize: "12px",
                }}
              >
                <Sparkles size={14} />
                <span>Response length</span>

                <select
                  value={responseLength}
                  onChange={(e) =>
                    setResponseLength(e.target.value as ResponseLength)
                  }
                  disabled={loading}
                  aria-label="Select response length"
                  style={{
                    background: "#1a1f2e",
                    color: "#e8eaf2",
                    border: "1px solid #343b50",
                    borderRadius: "8px",
                    padding: "6px 10px",
                    fontSize: "12px",
                    outline: "none",
                    cursor: "pointer",
                  }}
                >
                  <option value="concise">Concise</option>
                  <option value="balanced">Balanced</option>
                  <option value="detailed">Detailed</option>
                </select>
              </div>

              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Message VoxAI..."
                rows={2}
                disabled={loading}
              />

              <div className="composer-footer">
                <span>Enter to send · Shift + Enter for new line</span>

                <button
                  className="send-button"
                  onClick={sendMessage}
                  disabled={!input.trim() || loading}
                >
                  {loading ? "Generating..." : "Send ↑"}
                </button>
              </div>
            </div>
          </section>
        )}

        <footer className="app-footer">
          Powered by Ollama · FastAPI · React
        </footer>
      </main>
    </div>
  );
}

export default App;