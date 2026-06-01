import { useState, useEffect, useRef } from "react";
import { useGetChatMessages, useSendChatMessage, useSendPrivateChatMessage, useGetPrivateChat, useListPlayers } from "@workspace/api-client-react";
import { useAuth } from "@/hooks/use-auth";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Send, MessageCircle, MessageSquare, Image, Circle, Mic, MicOff } from "lucide-react";

type Tab = "general" | "admin";

export default function ChatPage() {
  const { playerId } = useAuth();
  const [tab, setTab] = useState<Tab>("general");

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] md:h-[calc(100vh-2rem)]">
      {/* Tab toggle */}
      <div className="flex gap-1 mb-3 p-1 bg-muted rounded-lg">
        <button
          onClick={() => setTab("general")}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-sm font-bold transition-colors ${tab === "general" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
        >
          <MessageCircle className="w-4 h-4" />
          الشات العام
        </button>
        <button
          onClick={() => setTab("admin")}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-sm font-bold transition-colors ${tab === "admin" ? "bg-yellow-500/20 text-yellow-400 shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
        >
          <MessageSquare className="w-4 h-4" />
          راسل المشرف
        </button>
      </div>

      {tab === "general" ? (
        <GeneralChat playerId={playerId!} />
      ) : (
        <AdminPrivateChat playerId={playerId!} />
      )}
    </div>
  );
}

function GeneralChat({ playerId }: { playerId: number }) {
  const [text, setText] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [recording, setRecording] = useState(false);
  const [recorder, setRecorder] = useState<MediaRecorder | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const { data: messages = [], refetch } = useGetChatMessages({ query: { refetchInterval: 3000 } as any });
  const { data: players = [] } = useListPlayers({ query: { refetchInterval: 10000 } as any });
  const send = useSendChatMessage();

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() && !imageUrl.trim() && !audioUrl.trim()) return;
    if (!playerId) return;
    const payload: any = { data: { playerId, message: text.trim() } };
    if (imageUrl.trim()) payload.data.imageUrl = imageUrl.trim();
    if (audioUrl.trim()) payload.data.audioUrl = audioUrl.trim();
    send.mutate(payload, { onSuccess: () => { setText(""); setImageUrl(""); setAudioUrl(""); refetch(); } });
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
      r.onstop = () => {
        const blob = new Blob(chunks, { type: "audio/webm" });
        const url = URL.createObjectURL(blob);
        setAudioUrl(url);
        setRecording(false);
        setRecorder(null);
        stream.getTracks().forEach(t => t.stop());
      };
      r.start();
      setRecorder(r);
      setRecording(true);
    } catch {
      alert("لا يمكن الوصول للميكروفون — امنح الصلاحيات والميكروفون");
    }
  };

  const stopRecording = () => {
    recorder?.stop();
  };

  const fmt = (iso: string) => new Date(iso).toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit", hour12: false });

  const isOnline = (pid: number) => {
    const p = players.find((pl: any) => pl.id === pid);
    return !!p?.isOnline;
  };

  return (
    <>
      <div className="flex-1 overflow-y-auto space-y-1 pr-1 pl-1 pb-2">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground gap-2">
            <MessageCircle className="w-10 h-10 opacity-30" />
            <p className="text-sm">لا توجد رسائل — كن أول من يتحدث!</p>
          </div>
        )}
        {messages.map((m) => {
          const isMe = m.playerId === playerId;
          const isAdmin = m.playerId === 0;
          const online = isOnline(m.playerId);
          return (
            <div key={m.id} className={`flex gap-2 items-end ${isMe ? "flex-row-reverse" : "flex-row"}`}>
              <div className={`relative w-7 h-7 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                isAdmin ? "bg-yellow-500/20 text-yellow-400" : isMe ? "bg-primary/20 text-primary" : "bg-muted text-muted-foreground"
              }`}>
                {isAdmin ? "م" : m.username[0]?.toUpperCase()}
                {!isAdmin && !isMe && (
                  <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border border-background ${online ? "bg-green-500" : "bg-gray-500"}`} />
                )}
              </div>
              <div className={`max-w-[75%] flex flex-col gap-0.5 ${isMe ? "items-end" : "items-start"}`}>
                {!isMe && (
                  <span className={`text-[10px] px-1 flex items-center gap-1 ${isAdmin ? "text-yellow-400 font-bold" : "text-muted-foreground"}`}>
                    {m.username}
                    {!isAdmin && (
                      <Circle className={`w-1.5 h-1.5 rounded-full ${online ? "fill-green-500 text-green-500" : "fill-gray-500 text-gray-500"}`} />
                    )}
                  </span>
                )}
                <div className={`px-3 py-2 rounded-2xl text-sm leading-snug whitespace-pre-line ${
                  isAdmin ? "bg-yellow-500/10 border border-yellow-500/30 text-yellow-100 rounded-br-2xl rounded-bl-sm" :
                  isMe ? "bg-primary text-primary-foreground rounded-bl-2xl rounded-br-sm" :
                  "bg-card border border-border/50 rounded-br-2xl rounded-bl-sm"
                }`}>
                  {m.message && <p>{m.message}</p>}
                  {m.audioUrl && (
                    <audio src={m.audioUrl} controls className="mt-1 w-48 block" />
                  )}
                  {m.imageUrl && (
                    <img src={m.imageUrl} alt="screenshot" className="mt-1 rounded-lg max-w-[200px] max-h-[200px] object-cover" loading="lazy" />
                  )}
                </div>
                <span className="text-[9px] text-muted-foreground/60 px-1">{fmt(m.createdAt)}</span>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>
      <form onSubmit={handleSend} className="flex flex-col gap-2 pt-2 border-t border-border">
        {audioUrl && (
          <div className="flex items-center gap-2 bg-muted/50 rounded-md px-2 py-1 text-xs">
            <span className="text-muted-foreground">🎤 مرفق صوتي</span>
            <button type="button" onClick={() => setAudioUrl("")} className="text-red-500 hover:text-red-400 ml-auto">إلغاء</button>
          </div>
        )}
        <div className="flex gap-2">
          <Input value={text} onChange={e => setText(e.target.value)} placeholder="اكتب رسالتك..." maxLength={200} className="flex-1 h-10 text-sm bg-background/50" disabled={send.isPending} autoComplete="off" />
          <Input value={imageUrl} onChange={e => setImageUrl(e.target.value)} placeholder="رابط صورة" className="w-32 h-10 text-sm bg-background/50" disabled={send.isPending} autoComplete="off" />
          <button type="button" onClick={recording ? stopRecording : startRecording} className={`h-10 w-10 p-0 rounded-md flex items-center justify-center transition-colors ${recording ? "bg-red-500/20 text-red-500 hover:bg-red-500/30" : "bg-muted hover:bg-muted/80 text-muted-foreground"}`}>
            {recording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <Button type="submit" size="sm" className="h-10 w-10 p-0 shrink-0" disabled={send.isPending || (!text.trim() && !imageUrl.trim() && !audioUrl.trim())}>
            {imageUrl.trim() ? <Image className="w-4 h-4" /> : <Send className="w-4 h-4" />}
          </Button>
        </div>
      </form>
    </>
  );
}

function AdminPrivateChat({ playerId }: { playerId: number }) {
  const [text, setText] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const { data: messages = [], refetch } = useGetPrivateChat(
    { playerId },
    { query: { enabled: !!playerId, refetchInterval: 4000 } as any }
  );
  const send = useSendPrivateChatMessage();

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !playerId) return;
    send.mutate({ data: { playerId, message: text.trim() } }, { onSuccess: () => { setText(""); refetch(); } });
  };

  const fmt = (iso: string) => new Date(iso).toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit", hour12: false });

  return (
    <>
      <div className="flex items-center gap-2 mb-2 px-1">
        <div className="w-8 h-8 rounded-full bg-yellow-500/20 flex items-center justify-center text-yellow-400 font-black text-sm">م</div>
        <div>
          <p className="text-sm font-bold">📢 المشرف</p>
          <p className="text-[10px] text-muted-foreground">محادثة خاصة — فقط أنت والمشرف يمكنهم الرؤية</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto space-y-1 pr-1 pl-1 pb-2">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground gap-2">
            <MessageSquare className="w-10 h-10 opacity-30" />
            <p className="text-sm text-center">أرسل رسالة للمشرف وسيردّ عليك في أقرب وقت</p>
          </div>
        )}
        {messages.map((m: any) => {
          const isAdmin = m.fromAdmin;
          return (
            <div key={m.id} className={`flex gap-2 items-end ${isAdmin ? "flex-row" : "flex-row-reverse"}`}>
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${isAdmin ? "bg-yellow-500/20 text-yellow-400" : "bg-primary/20 text-primary"}`}>
                {isAdmin ? "م" : m.username[0]?.toUpperCase()}
              </div>
              <div className={`max-w-[75%] flex flex-col gap-0.5 ${isAdmin ? "items-start" : "items-end"}`}>
                {isAdmin && <span className="text-[10px] text-yellow-400 font-bold px-1">المشرف</span>}
                <div className={`px-3 py-2 rounded-2xl text-sm leading-snug ${
                  isAdmin
                    ? "bg-yellow-500/10 border border-yellow-500/30 text-yellow-100 rounded-br-2xl rounded-bl-sm"
                    : "bg-primary text-primary-foreground rounded-bl-2xl rounded-br-sm"
                }`}>
                  {m.message}
                </div>
                <span className="text-[9px] text-muted-foreground/60 px-1">{fmt(m.createdAt)}</span>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>
      <form onSubmit={handleSend} className="flex gap-2 pt-2 border-t border-border">
        <Input value={text} onChange={e => setText(e.target.value)} placeholder="راسل المشرف..." maxLength={500} className="flex-1 h-10 text-sm bg-background/50" disabled={send.isPending} autoComplete="off" />
        <Button type="submit" size="sm" className="h-10 w-10 p-0 shrink-0 bg-yellow-500 hover:bg-yellow-600 text-black" disabled={send.isPending || !text.trim()}><Send className="w-4 h-4" /></Button>
      </form>
    </>
  );
}
