import { useState } from "react";
import { Check, CheckCircle, Edit2, Trash2, Smile, Reply, CornerUpRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ChatMessageBubbleProps {
  msg: any;
  isMe: boolean;
  isAdmin: boolean;
  allSeen: boolean;
  otherReadCount: number;
  onEdit: (messageId: string, newText: string) => void;
  onDelete: (messageId: string) => void;
  onReact: (messageId: string, emoji: string) => void;
  onReply: (msg: any) => void;
}

export function ChatMessageBubble({
  msg,
  isMe,
  isAdmin,
  allSeen,
  otherReadCount,
  onEdit,
  onDelete,
  onReact,
  onReply,
}: ChatMessageBubbleProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(msg.text);
  const [showOptions, setShowOptions] = useState(false);

  const handleSaveEdit = () => {
    if (editText.trim() && editText.trim() !== msg.text) {
      onEdit(msg.id, editText.trim());
    }
    setIsEditing(false);
  };

  const QUICK_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

  return (
    <div 
      className={`flex group ${isMe ? "justify-end" : "justify-start"}`}
      onMouseEnter={() => setShowOptions(true)}
      onMouseLeave={() => setShowOptions(false)}
    >
      <div className={`flex flex-col ${isMe ? "items-end" : "items-start"} max-w-[85%]`}>
        
        {/* Reply Preview */}
        {msg.replyToId && (
          <div className="flex items-center gap-1 text-xs text-muted-foreground mb-1 px-2">
            <CornerUpRight className="h-3 w-3" />
            <span>Replying to a message</span>
          </div>
        )}

        <div className="flex items-end gap-2">
          {/* Options (Left of message for sender, Right for receiver) */}
          {isMe && showOptions && !msg.isDeleted && (
            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
              <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setIsEditing(true)}>
                <Edit2 className="h-3 w-3 text-muted-foreground" />
              </Button>
              <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => onDelete(msg.id)}>
                <Trash2 className="h-3 w-3 text-red-500" />
              </Button>
            </div>
          )}

          <div
            className={`relative rounded-2xl px-4 py-2.5 shadow-sm ${
              isMe ? "rounded-br-md" : "rounded-bl-md"
            }`}
            style={
              isMe
                ? { background: "var(--gradient-gold)", color: "var(--gold-foreground)" }
                : { backgroundColor: "var(--muted)", color: "var(--foreground)" }
            }
          >
            {!isMe && (
              <div className="mb-0.5 text-xs font-semibold" style={{ color: "var(--gold)" }}>
                {msg.senderName}
              </div>
            )}
            
            {/* Attachments */}
            {msg.attachments && msg.attachments.length > 0 && (
              <div className="flex flex-col gap-2 mb-2">
                {msg.attachments.map((att: any, idx: number) => {
                  if (msg.messageType === "image" || att.mimeType?.startsWith("image/")) {
                    return (
                      <a key={idx} href={att.url} target="_blank" rel="noreferrer" className="block w-full max-w-sm rounded overflow-hidden">
                        <img src={att.url} alt={att.filename} className="w-full h-auto object-cover max-h-[300px]" loading="lazy" />
                      </a>
                    );
                  }
                  return (
                    <a key={idx} href={att.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 bg-black/10 dark:bg-black/20 p-2 rounded max-w-sm text-sm hover:underline">
                      <div className="bg-[var(--gold)] text-white text-xs font-bold px-2 py-1 rounded">FILE</div>
                      <span className="truncate">{att.filename}</span>
                    </a>
                  );
                })}
              </div>
            )}

            {isEditing ? (
              <div className="flex items-center gap-2 mt-1">
                <input
                  type="text"
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSaveEdit()}
                  className="text-sm bg-black/10 dark:bg-black/20 text-current rounded px-2 py-1 outline-none min-w-[150px]"
                  autoFocus
                />
                <button onClick={handleSaveEdit} className="text-xs font-bold uppercase hover:opacity-70">
                  Save
                </button>
                <button onClick={() => setIsEditing(false)} className="text-xs hover:opacity-70">
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <div className={`text-sm whitespace-pre-wrap break-words leading-relaxed ${msg.isDeleted ? "italic opacity-70" : ""}`}>
                {msg.text}
              </div>
            )}

            <div className={`mt-1 flex items-center gap-1.5 ${isMe ? "justify-end" : "justify-start"}`}>
              {msg.isEdited && !msg.isDeleted && (
                <span className="text-[10px] opacity-60 italic">edited</span>
              )}
              <span className="text-[10px] opacity-60">
                {new Date(msg.createdAt).toLocaleTimeString(undefined, {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
              {isMe && (
                <span className="text-[10px] flex items-center">
                  {allSeen ? (
                    <CheckCircle className="h-3 w-3 text-blue-400" />
                  ) : otherReadCount > 0 ? (
                    <CheckCircle className="h-3 w-3 text-white/60 dark:text-black/60" />
                  ) : (
                    <Check className="h-3 w-3 text-white/40 dark:text-black/40" />
                  )}
                </span>
              )}
            </div>

            {/* Reactions Display */}
            {msg.reactions && msg.reactions.length > 0 && (
              <div className="absolute -bottom-3 left-4 flex items-center gap-1">
                {Object.entries(
                  msg.reactions.reduce((acc: any, r: any) => {
                    acc[r.emoji] = (acc[r.emoji] || 0) + 1;
                    return acc;
                  }, {})
                ).map(([emoji, count]: any) => (
                  <button 
                    key={emoji} 
                    onClick={() => onReact(msg.id, emoji)}
                    className="flex items-center gap-0.5 rounded-full bg-background border shadow-sm px-1.5 text-[10px] hover:bg-muted"
                  >
                    <span>{emoji}</span>
                    {count > 1 && <span className="font-medium text-muted-foreground">{count}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Options for receiver */}
          {!isMe && showOptions && !msg.isDeleted && (
            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
              <Button variant="ghost" size="icon" className="h-6 w-6 group/react relative">
                <Smile className="h-3 w-3 text-muted-foreground" />
                <div className="absolute bottom-full left-0 mb-1 hidden group-hover/react:flex items-center gap-1 bg-background border shadow-md rounded-full p-1">
                  {QUICK_EMOJIS.map(emoji => (
                    <button key={emoji} onClick={() => onReact(msg.id, emoji)} className="hover:scale-110 transition-transform">
                      {emoji}
                    </button>
                  ))}
                </div>
              </Button>
              <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => onReply(msg)}>
                <Reply className="h-3 w-3 text-muted-foreground" />
              </Button>
              {isAdmin && (
                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => onDelete(msg.id)}>
                  <Trash2 className="h-3 w-3 text-red-500" />
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
