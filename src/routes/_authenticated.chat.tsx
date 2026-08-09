import { useState, useEffect, useRef } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useChatMessages } from "@/hooks/useChatMessages";
import { useRealtime } from "@/hooks/useRealtime";
import { useSession } from "@/lib/use-session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  listReferees,
  sendChatRequest,
  cancelChatRequest,
  listIncomingRequests,
  listOutgoingRequests,
  respondToRequest,
  listChats,
  getMessages,
  sendMessage,
  createGroupChat,
  startDirectChat,
  updateGroupParticipants,
  toggleMuteChat,
  listAllUsers,
  deleteChat,
  updateLastActive,
  getChatStatuses,
  editMessage,
  deleteMessage,
  reactToMessage,
} from "@/lib/api/chat";
import { ChatMessageBubble } from "@/components/chat/ChatMessageBubble";
import { UploadButton } from "@/lib/uploadthing-client";
import {
  MessageSquare,
  Send,
  Check,
  X,
  UserPlus,
  Clock,
  ArrowLeft,
  Users,
  Shield,
  VolumeX,
  Volume2,
  Plus,
  Search,
  MessageCircle,
  ChevronRight,
  UserMinus,
  UserCheck,
  CheckCircle,
  Trash2,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/chat")({
  component: ChatPage,
});

type View = "conversations" | "referees" | "requests" | "admin" | "messages" | "group-members";

function ChatPage() {
  const { user } = useSession();
  const qc = useQueryClient();
  const isAdmin = user?.role === "admin";
  const [view, setView] = useState<View>("conversations");
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [messageText, setMessageText] = useState("");
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [localPending, setLocalPending] = useState<Record<string, { requestId: string }>>({});
  const [replyingTo, setReplyingTo] = useState<any>(null);
  const [groupNameInput, setGroupNameInput] = useState("");
  const [groupSearchQuery, setGroupSearchQuery] = useState("");
  const [selectedGroupMembers, setSelectedGroupMembers] = useState<string[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<any>(null);
  const [addMemberSearch, setAddMemberSearch] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const { data: chatsData } = useQuery({
    enabled: !!user,
    queryKey: ["chats", user?.userId],
    queryFn: () => listChats({ data: { page: 1 } }),
    refetchInterval: 5000,
  });
  const chats = chatsData?.chats || [];

  const {
    messages,
    hasMore: hasMoreMessages,
    loadOlder: loadOlderMessages,
    isLoadingOlder,
    sendMessage: handleSendMessage,
    isSending,
  } = useChatMessages(activeChatId);

  const { isConnected: isRealtimeConnected, emitTypingStart, emitTypingStop, typingUsers } = useRealtime(user?.userId, activeChatId);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleTyping = (e: React.ChangeEvent<HTMLInputElement>) => {
    setMessageText(e.target.value);
    if (!activeChatId || !user) return;
    
    emitTypingStart(activeChatId, user.fullName);
    
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      emitTypingStop(activeChatId);
    }, 2000);
  };

  const { data: referees = [] } = useQuery({
    enabled: !!user,
    queryKey: ["referees"],
    queryFn: listReferees,
    refetchInterval: 30000, // refresh every 30s for online status
  });

  const { data: allUsers = [] } = useQuery({
    enabled: isAdmin,
    queryKey: ["allUsers"],
    queryFn: listAllUsers,
    refetchInterval: 30000, // refresh every 30s for online status
  });

  const { data: incoming = [] } = useQuery({
    enabled: !!user,
    queryKey: ["incomingRequests", user?.userId],
    queryFn: listIncomingRequests,
    refetchInterval: 5000,
  });

  const { data: outgoing = [] } = useQuery({
    enabled: !!user,
    queryKey: ["outgoingRequests", user?.userId],
    queryFn: listOutgoingRequests,
    refetchInterval: 5000,
  });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (activeChatId) inputRef.current?.focus();
  }, [activeChatId]);

  useEffect(() => {
    if (view === "referees") searchInputRef.current?.focus();
  }, [view]);

  // ─── Online status tracking ───
  // Periodically update lastActive timestamp
  useEffect(() => {
    if (!user) return;
    const interval = setInterval(() => {
      updateLastActive().catch(() => {});
    }, 60000); // every 60 seconds
    // Update immediately on mount
    updateLastActive().catch(() => {});
    return () => clearInterval(interval);
  }, [user]);

  // Get online statuses for active chat participants
  const { data: chatStatuses = [] } = useQuery({
    enabled: !!activeChatId,
    queryKey: ["chatStatuses", activeChatId],
    queryFn: async () => {
      if (!activeChatId) return [];
      return await getChatStatuses({ data: { chatId: activeChatId } });
    },
    refetchInterval: 30000, // every 30 seconds
  });

  // Build a quick lookup map: userId -> isOnline from all available sources
  const onlineMap: Record<string, boolean> = {};
  referees.forEach((r: any) => {
    onlineMap[r.id] = r.isOnline;
  });
  allUsers.forEach((u: any) => {
    onlineMap[u.id] = u.isOnline;
  });
  chatStatuses.forEach((s: any) => {
    onlineMap[s.userId] = s.isOnline;
  });

  // For the active chat: get the other participant's online status
  const otherParticipantStatus = chatStatuses.find((s: any) => s.userId !== user?.userId);
  const otherIsOnline = otherParticipantStatus?.isOnline || false;

  // Search: only exact email match — no quick name search
  const filteredReferees = referees.filter((ref: any) => {
    if (!searchQuery.trim()) return false;
    const q = searchQuery.trim().toLowerCase();
    return ref.email.toLowerCase() === q;
  });

  const activeChat = chats.find((c: any) => c.id === activeChatId);
  const isMuted = activeChat?.settings?.isMuted;
  const groups = chats.filter((c: any) => c.type === "group");

  // Filter users for group member selection
  const filteredUsers = allUsers.filter((u: any) => {
    if (!groupSearchQuery.trim()) return true;
    const q = groupSearchQuery.trim().toLowerCase();
    return u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
  });

  const filteredAddMember = allUsers.filter((u: any) => {
    if (!addMemberSearch.trim()) return true;
    const q = addMemberSearch.trim().toLowerCase();
    const isInGroup = selectedGroup?.participantIds?.includes(u.id);
    if (isInGroup) return false;
    return u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
  });

  async function handleSend() {
    if (!messageText.trim() || !activeChatId) return;
    const textToSend = replyingTo ? `> Replying to: ${replyingTo.text.substring(0, 50)}...\n\n${messageText}` : messageText;
    await handleSendMessage(textToSend); // using basic quote reply for now
    setMessageText("");
    setReplyingTo(null);
  }

  async function handleEditMessage(messageId: string, text: string) {
    try {
      await editMessage({ data: { messageId, text } });
    } catch (err) {
      console.error(err);
    }
  }

  async function handleDeleteMessage(messageId: string) {
    if (!window.confirm("Are you sure you want to delete this message?")) return;
    try {
      await deleteMessage({ data: { messageId } });
    } catch (err) {
      console.error(err);
    }
  }

  async function handleReactToMessage(messageId: string, emoji: string) {
    try {
      await reactToMessage({ data: { messageId, emoji } });
    } catch (err) {
      console.error(err);
    }
  }

  function handleReplyToMessage(msg: any) {
    setReplyingTo(msg);
    inputRef.current?.focus();
  }

  async function handleSendRequest(refereeId: string) {
    try {
      const result = await sendChatRequest({ data: { toUserId: refereeId } });
      // Optimistically set local pending state so button changes immediately
      if (result && result.requestId) {
        setLocalPending((prev) => ({ ...prev, [refereeId]: { requestId: result.requestId } }));
      }
      qc.invalidateQueries({ queryKey: ["outgoingRequests", user?.userId] });
    } catch {
      // silent
    }
  }

  async function handleCancelRequest(refereeId: string, requestId: string) {
    try {
      await cancelChatRequest({ data: { requestId } });
      // Remove from local pending state immediately
      setLocalPending((prev) => {
        const next = { ...prev };
        delete next[refereeId];
        return next;
      });
      qc.invalidateQueries({ queryKey: ["outgoingRequests", user?.userId] });
      qc.invalidateQueries({ queryKey: ["incomingRequests", user?.userId] });
    } catch {
      // silent
    }
  }

  async function handleRespond(requestId: string, action: "accept" | "reject") {
    try {
      await respondToRequest({ data: { requestId, action } });
      qc.invalidateQueries({ queryKey: ["incomingRequests", user?.userId] });
      qc.invalidateQueries({ queryKey: ["chats", user?.userId] });
    } catch {
      // silent
    }
  }

  async function handleAdminDirectMessage(targetUserId: string) {
    try {
      const result = await startDirectChat({ data: { userId: targetUserId } });
      setActiveChatId(result.id);
      setView("messages");
      qc.invalidateQueries({ queryKey: ["chats", user?.userId] });
    } catch {
      // silent
    }
  }

  async function handleCreateGroup() {
    if (!groupNameInput.trim()) return;
    try {
      const result = await createGroupChat({
        data: {
          name: groupNameInput.trim(),
          participants: selectedGroupMembers,
        },
      });
      setGroupNameInput("");
      setSelectedGroupMembers([]);
      setActiveChatId(result.id);
      setView("messages");
      qc.invalidateQueries({ queryKey: ["chats", user?.userId] });
    } catch {
      // silent
    }
  }

  async function handleToggleMute(chatId: string) {
    // Optimistic: toggle mute immediately in local state
    qc.setQueryData(["chats", user?.userId], (old: any) => {
      if (!old) return old;
      return old.map((c: any) =>
        c.id === chatId ? { ...c, settings: { ...c.settings, isMuted: !c.settings?.isMuted } } : c,
      );
    });
    try {
      await toggleMuteChat({ data: { chatId } });
      qc.invalidateQueries({ queryKey: ["chats", user?.userId] });
    } catch {
      // silent — revert on error
      qc.invalidateQueries({ queryKey: ["chats", user?.userId] });
    }
  }

  async function handleDeleteChat(chatId: string) {
    if (
      !window.confirm("هل أنت متأكد من حذف هذه المحادثة؟ سيتم حذف جميع الرسائل ولا يمكن التراجع.")
    )
      return;
    // Optimistic: remove from local list immediately
    qc.setQueryData(["chats", user?.userId], (old: any) => {
      if (!old) return old;
      return old.filter((c: any) => c.id !== chatId);
    });
    if (activeChatId === chatId) {
      setActiveChatId(null);
      setView("conversations");
    }
    try {
      await deleteChat({ data: { chatId } });
      qc.invalidateQueries({ queryKey: ["chats", user?.userId] });
    } catch {
      // silent — revert on error
      qc.invalidateQueries({ queryKey: ["chats", user?.userId] });
    }
  }

  async function handleAddMember(userId: string) {
    if (!selectedGroup) return;
    // Optimistic: add member to local state immediately
    setSelectedGroup((prev: any) => {
      if (!prev) return prev;
      return {
        ...prev,
        participantIds: prev.participantIds ? [...prev.participantIds, userId] : [userId],
      };
    });
    setAddMemberSearch("");
    try {
      await updateGroupParticipants({ data: { chatId: selectedGroup.id, userId, action: "add" } });
      qc.invalidateQueries({ queryKey: ["chats", user?.userId] });
    } catch {
      // silent — revert on error
      qc.invalidateQueries({ queryKey: ["chats", user?.userId] });
    }
  }

  async function handleRemoveMember(userId: string) {
    if (!selectedGroup) return;
    // Optimistic: remove member from local state immediately
    setSelectedGroup((prev: any) => {
      if (!prev) return prev;
      return {
        ...prev,
        participantIds: prev.participantIds
          ? prev.participantIds.filter((id: string) => id !== userId)
          : [],
      };
    });
    try {
      await updateGroupParticipants({
        data: { chatId: selectedGroup.id, userId, action: "remove" },
      });
      qc.invalidateQueries({ queryKey: ["chats", user?.userId] });
    } catch {
      // silent — revert on error
      qc.invalidateQueries({ queryKey: ["chats", user?.userId] });
    }
  }

  function openGroupMembers(group: any) {
    setSelectedGroup(group);
    setAddMemberSearch("");
    setView("group-members");
  }

  const totalUnread = chats.reduce((sum: number, c: any) => sum + (c.unreadCount || 0), 0);

  return (
    <div className="mx-auto flex h-[calc(100vh-6rem)] max-w-7xl flex-col gap-0 md:flex-row md:gap-6">
      {/* Sidebar */}
      <div className="flex shrink-0 flex-col md:w-80 md:border-r md:border-border md:pr-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-xl font-bold text-primary flex items-center gap-2">
            <MessageCircle className="h-5 w-5 text-[var(--gold)]" />
            Chat
            {totalUnread > 0 && (
              <span className="ml-1 rounded-full bg-red-500 px-2 py-0.5 text-xs font-bold text-white">
                {totalUnread}
              </span>
            )}
          </h2>
          <div className="flex items-center gap-0.5">
            {isAdmin && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setShowAdminPanel(!showAdminPanel);
                  setView("admin");
                }}
                className={`h-8 w-8 p-0 ${showAdminPanel ? "text-[var(--gold)]" : "text-muted-foreground"}`}
                title="Admin Panel"
              >
                <Shield className="h-4 w-4" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setView("referees");
                setSearchQuery("");
              }}
              className="h-8 w-8 p-0 text-muted-foreground"
              title="Find Referees / ابحث عن حكام"
            >
              <UserPlus className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setView("requests")}
              className="relative h-8 w-8 p-0 text-muted-foreground"
              title="Requests / الطلبات"
            >
              <Clock className="h-4 w-4" />
              {incoming.length > 0 && (
                <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-red-500 text-[8px] font-bold text-white flex items-center justify-center">
                  {incoming.length}
                </span>
              )}
            </Button>
          </div>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto">
          {chats.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <div className="rounded-2xl bg-muted p-5 mb-4">
                <MessageCircle className="h-10 w-10 text-muted-foreground/40" />
              </div>
              <p className="font-display text-base font-semibold text-muted-foreground">
                No conversations yet
              </p>
              <p className="mt-1.5 text-xs text-muted-foreground/70">
                Click <UserPlus className="inline h-3 w-3" /> to find referees
              </p>
            </div>
          ) : (
            <>
              <button
                onClick={() => {
                  setView("conversations");
                  setActiveChatId(null);
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium transition ${
                  view === "conversations" && !activeChatId
                    ? "bg-[var(--gold)]/10 text-[var(--gold)]"
                    : "text-muted-foreground hover:bg-muted"
                }`}
              >
                <MessageSquare className="h-4 w-4 shrink-0" />
                <span>All Conversations</span>
              </button>
              {chats.map((chat: any) => (
                <button
                  key={chat.id}
                  onClick={() => {
                    setActiveChatId(chat.id);
                    setView("messages");
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium transition ${
                    activeChatId === chat.id
                      ? "bg-[var(--gold)]/10 text-[var(--gold)]"
                      : "text-muted-foreground hover:bg-muted"
                  }`}
                >
                  <div className="relative shrink-0">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-full"
                      style={{ background: "var(--gradient-hero)" }}
                    >
                      <span className="text-sm font-bold text-white">
                        {chat.isAdminGroup ? "A" : chat.displayName.charAt(0).toUpperCase()}
                      </span>
                    </div>
                    {chat.type === "direct" && chat.participantIds && (
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white dark:border-gray-900 ${(() => {
                          const otherId = chat.participantIds.find(
                            (pid: string) => pid !== user?.userId,
                          );
                          return otherId && onlineMap[otherId] ? "bg-green-400" : "bg-gray-400";
                        })()}`}
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-semibold">{chat.displayName}</span>
                      {chat.type === "group" && (
                        <Users className="h-3 w-3 shrink-0 text-blue-400" />
                      )}
                      {chat.settings?.isMuted && (
                        <VolumeX className="h-3 w-3 shrink-0 text-muted-foreground" />
                      )}
                    </div>
                    {chat.lastMessage && (
                      <div className="truncate text-xs text-muted-foreground/70 mt-0.5">
                        {chat.lastMessage.text}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    {chat.unreadCount > 0 && (
                      <span className="rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {chat.unreadCount}
                      </span>
                    )}
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/40" />
                  </div>
                </button>
              ))}
            </>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-h-0">
        {view === "messages" && activeChatId ? (
          <>
            <div className="flex items-center gap-3 border-b border-border pb-3 mb-3">
              <Button
                variant="ghost"
                size="sm"
                className="md:hidden"
                onClick={() => setView("conversations")}
              >
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
                style={{ background: "var(--gradient-hero)" }}
              >
                <span className="text-sm font-bold text-white">
                  {activeChat?.isAdminGroup
                    ? "A"
                    : activeChat?.displayName?.charAt(0)?.toUpperCase() || "?"}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-display font-semibold text-primary flex items-center gap-2 truncate">
                  {activeChat?.displayName || "Chat"}
                  {activeChat?.isAdminGroup && (
                    <Shield className="h-4 w-4 shrink-0 text-amber-500" />
                  )}
                  {isRealtimeConnected && (
                    <span className="ml-2 flex h-2 w-2 rounded-full bg-green-500" title="Connected to Realtime Server" />
                  )}
                  {!activeChat?.isAdminGroup && activeChat?.type === "direct" && (
                    <span
                      className={`inline-block h-2.5 w-2.5 rounded-full ${otherIsOnline ? "bg-green-400" : "bg-gray-400"}`}
                      title={otherIsOnline ? "Online" : "Offline"}
                    />
                  )}
                  {activeChat?.type === "direct" && (
                    <span className="text-[11px] font-normal text-muted-foreground">
                      {otherIsOnline ? "Online" : "Offline"}
                    </span>
                  )}
                  {isMuted && (
                    <span className="text-xs font-normal text-muted-foreground">(Read-only)</span>
                  )}
                </div>
              </div>
              {isAdmin && activeChat?.type === "group" && (
                <>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => openGroupMembers(activeChat)}
                    className="h-9 w-9 p-0 text-muted-foreground hover:text-[var(--gold)]"
                    title="Manage Members / إدارة الأعضاء"
                  >
                    <Users className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleToggleMute(activeChatId)}
                    className="h-9 w-9 p-0 text-muted-foreground hover:text-[var(--gold)]"
                    title={isMuted ? "Unmute (allow messages)" : "Mute (read-only)"}
                  >
                    {isMuted ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDeleteChat(activeChatId)}
                    className="h-9 w-9 p-0 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20"
                    title="Delete Chat / حذف المحادثة"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </>
              )}
              {isAdmin && activeChat?.type === "direct" && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleDeleteChat(activeChatId)}
                  className="h-9 w-9 p-0 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20"
                  title="Delete Chat / حذف المحادثة"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto pb-3 px-0.5">
              {messages.length === 0 && (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <div className="rounded-2xl bg-muted p-5 mb-4">
                    <MessageCircle className="h-10 w-10 text-muted-foreground/40" />
                  </div>
                  <p className="font-display text-base font-semibold text-muted-foreground">
                    {isMuted && !isAdmin ? "No messages yet" : "Start the conversation!"}
                  </p>
                  <p className="text-xs text-muted-foreground/70 mt-1">
                    {isMuted && !isAdmin ? "Chat is read-only by admin" : "Send a message to begin"}
                  </p>
                </div>
              )}
              {hasMoreMessages && messages.length > 0 && (
                <div className="flex justify-center mb-4">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={loadOlderMessages}
                    disabled={isLoadingOlder}
                    className="text-xs text-muted-foreground hover:text-primary"
                  >
                    {isLoadingOlder ? "Loading..." : "Load older messages"}
                  </Button>
                </div>
              )}
              {messages.map((msg: any) => {
                const isMe = msg.senderId === user?.userId;
                const otherParticipants = activeChat?.participantIds || [];
                // Count how many other participants have read this message
                const otherReadCount = otherParticipants.filter(
                  (pid: string) => pid !== user?.userId && msg.readBy?.includes(pid),
                ).length;
                const totalOtherParticipants = otherParticipants.filter(
                  (pid: string) => pid !== user?.userId,
                ).length;
                const allSeen =
                  totalOtherParticipants > 0 && otherReadCount >= totalOtherParticipants;
                return (
                  <ChatMessageBubble
                    key={msg.id}
                    msg={msg}
                    isMe={isMe}
                    isAdmin={isAdmin}
                    allSeen={allSeen}
                    otherReadCount={otherReadCount}
                    onEdit={handleEditMessage}
                    onDelete={handleDeleteMessage}
                    onReact={handleReactToMessage}
                    onReply={handleReplyToMessage}
                  />
                );
              })}
              
              {/* Typing Indicator */}
              {activeChatId && typingUsers[activeChatId] && typingUsers[activeChatId].length > 0 && (
                <div className="flex items-center gap-2 px-2 text-xs text-muted-foreground italic">
                  <div className="flex items-center gap-1">
                    <span className="h-1.5 w-1.5 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="h-1.5 w-1.5 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="h-1.5 w-1.5 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                  {typingUsers[activeChatId].join(", ")} is typing...
                </div>
              )}
              
              <div ref={messagesEndRef} />
            </div>

            <div className="flex flex-col border-t border-border pt-3">
              {replyingTo && (
                <div className="flex items-center justify-between bg-muted/50 rounded-t-xl px-3 py-2 mb-2 text-sm border-l-2 border-[var(--gold)]">
                  <div className="truncate">
                    <span className="font-semibold text-xs text-[var(--gold)] block">Replying to {replyingTo.senderName}</span>
                    <span className="text-muted-foreground truncate block">{replyingTo.text}</span>
                  </div>
                  <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={() => setReplyingTo(null)}>
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              )}
              <div className="flex items-center gap-2">
                {!isMuted || isAdmin ? (
                  <UploadButton
                    endpoint="chatAttachment"
                    onClientUploadComplete={async (res) => {
                      if (res && res.length > 0) {
                        const attachments = res.map((f) => ({
                          url: f.url,
                          filename: f.name,
                          mimeType: f.type,
                          sizeBytes: f.size,
                        }));
                        const isImage = attachments.some(a => a.mimeType.startsWith("image/"));
                        await handleSendMessage(messageText || "", isImage ? "image" : "file", attachments);
                        setMessageText("");
                        setReplyingTo(null);
                      }
                    }}
                    onUploadError={(error: Error) => {
                      alert(`ERROR! ${error.message}`);
                    }}
                    appearance={{
                      button: "h-10 px-3 bg-muted text-muted-foreground hover:bg-muted/80 rounded-xl transition text-xs font-semibold border-none cursor-pointer",
                      allowedContent: "hidden",
                    }}
                    content={{
                      button({ ready, isUploading }) {
                        if (isUploading) return "Uploading...";
                        if (ready) return "+ Attach";
                        return "Loading...";
                      },
                    }}
                  />
                ) : null}
                <Input
                ref={inputRef}
                placeholder={isMuted && !isAdmin ? "Chat is read-only..." : "Type a message..."}
                value={messageText}
                onChange={handleTyping}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !isSending) handleSend();
                }}
                disabled={(isMuted && !isAdmin) || isSending}
                className="flex-1 rounded-xl"
              />
              <Button
                size="icon"
                onClick={handleSend}
                disabled={!messageText.trim() || (isMuted && !isAdmin) || isSending}
                className="h-10 w-10 shrink-0 rounded-xl p-0 transition-transform active:scale-95"
                style={{ backgroundColor: "var(--gold)", color: "var(--gold-foreground)" }}
              >
                <Send className={`h-4 w-4 ${isSending ? "opacity-50" : ""}`} />
              </Button>
              </div>
            </div>
          </>
        ) : view === "referees" ? (
          <div className="space-y-5">
            {/* Hero Header */}
            <div
              className="rounded-3xl p-6 text-white shadow-[var(--shadow-soft)]"
              style={{ background: "var(--gradient-hero)" }}
            >
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-white/15 p-2.5">
                  <UserPlus className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-xl font-bold">Find Referees</h3>
                  <p className="text-sm text-white/70">ابحث عن حكام للتواصل معهم</p>
                </div>
              </div>
            </div>

            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                ref={searchInputRef}
                placeholder="Search by name or email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 h-11 rounded-xl"
              />
            </div>

            <div className="space-y-2">
              {searchQuery.trim() && filteredReferees.length === 0 && (
                <div className="rounded-2xl border border-border bg-card p-10 text-center shadow-[var(--shadow-soft)]">
                  <Search className="mx-auto h-10 w-10 text-muted-foreground/30" />
                  <p className="mt-3 font-display text-lg font-semibold text-muted-foreground">
                    No referees found
                  </p>
                  <p className="text-sm text-muted-foreground/70">Try a different name or email</p>
                </div>
              )}
              {!searchQuery.trim() && (
                <div className="rounded-2xl border border-border bg-card p-10 text-center shadow-[var(--shadow-soft)]">
                  <Search className="mx-auto h-10 w-10 text-muted-foreground/30" />
                  <p className="mt-3 font-display text-lg font-semibold text-muted-foreground">
                    Type to search
                  </p>
                  <p className="text-sm text-muted-foreground/70">
                    Search by name (any part) or email (full match)
                  </p>
                </div>
              )}
              {filteredReferees.map((ref: any) => {
                const isLocallyPending = !!localPending[ref.id];
                const isServerPending = outgoing.some((o: any) => o.toUserId === ref.id);
                const isPending = isLocallyPending || isServerPending;
                const pendingRequestId =
                  localPending[ref.id]?.requestId ||
                  outgoing.find((o: any) => o.toUserId === ref.id)?.id;
                return (
                  <div
                    key={ref.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)] transition hover:shadow-md"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
                        style={{ background: "var(--gradient-hero)" }}
                      >
                        {ref.fullName.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-semibold text-primary flex items-center gap-2">
                          {ref.fullName}
                          <span
                            className={`inline-block h-2.5 w-2.5 rounded-full ${ref.isOnline ? "bg-green-400" : "bg-gray-400"}`}
                            title={ref.isOnline ? "Online / نشط" : "Offline / غير نشط"}
                          />
                        </div>
                        <div className="text-xs text-muted-foreground flex items-center gap-2">
                          <span>Referee • {ref.refereeGrade}</span>
                          <span className="text-[10px] text-muted-foreground/60">
                            {ref.isOnline
                              ? "Online"
                              : ref.lastActive
                                ? `Last seen ${new Date(ref.lastActive).toLocaleDateString()}`
                                : "Offline"}
                          </span>
                        </div>
                      </div>
                    </div>
                    {isAdmin ? (
                      <Button
                        size="sm"
                        onClick={() => handleAdminDirectMessage(ref.id)}
                        className="gap-1.5 shrink-0"
                        style={{ backgroundColor: "var(--gold)", color: "var(--gold-foreground)" }}
                      >
                        <MessageCircle className="h-4 w-4" />
                        Message
                      </Button>
                    ) : isPending ? (
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                          Pending
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleCancelRequest(ref.id, pendingRequestId)}
                          className="h-8 text-xs gap-1 text-red-500 border-red-200 hover:bg-red-50 dark:border-red-900/40 dark:hover:bg-red-950/20"
                        >
                          <X className="h-3 w-3" /> Cancel
                        </Button>
                      </div>
                    ) : (
                      <Button
                        size="sm"
                        variant="default"
                        onClick={() => handleSendRequest(ref.id)}
                        className="gap-1.5 shrink-0"
                        style={{ backgroundColor: "var(--gold)", color: "var(--gold-foreground)" }}
                      >
                        <UserPlus className="h-4 w-4" />
                        Connect
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setView("conversations")}
              className="gap-2"
            >
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
          </div>
        ) : view === "requests" ? (
          <div className="space-y-5">
            <div
              className="rounded-3xl p-6 text-white shadow-[var(--shadow-soft)]"
              style={{ background: "var(--gradient-hero)" }}
            >
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-white/15 p-2.5">
                  <Clock className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-xl font-bold">Chat Requests</h3>
                  <p className="text-sm text-white/70">طلبات التواصل</p>
                </div>
              </div>
            </div>

            {incoming.length > 0 && (
              <div>
                <h4 className="mb-2 text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                  Incoming Requests ({incoming.length})
                </h4>
                <div className="space-y-2">
                  {incoming.map((req: any) => (
                    <div
                      key={req.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
                          style={{ background: "var(--gradient-hero)" }}
                        >
                          {req.fromName.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="font-semibold text-primary">{req.fromName}</div>
                          <div className="text-xs text-muted-foreground">
                            {req.fromGrade} — {new Date(req.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleRespond(req.id, "reject")}
                          className="gap-1 text-red-600 border-red-200 hover:bg-red-50 dark:border-red-900/40 dark:hover:bg-red-950/20"
                        >
                          <X className="h-4 w-4" /> Reject
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => handleRespond(req.id, "accept")}
                          className="gap-1"
                          style={{
                            backgroundColor: "var(--gold)",
                            color: "var(--gold-foreground)",
                          }}
                        >
                          <Check className="h-4 w-4" /> Accept
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {outgoing.length > 0 && (
              <div>
                <h4 className="mb-2 text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                  Sent Requests ({outgoing.length})
                </h4>
                <div className="space-y-2">
                  {outgoing.map((req: any) => (
                    <div
                      key={req.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                          {req.toName.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="font-semibold text-primary">{req.toName}</div>
                          <div className="text-xs text-muted-foreground">
                            Sent on {new Date(req.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                      </div>
                      <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 shrink-0">
                        Pending
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {incoming.length === 0 && outgoing.length === 0 && (
              <div className="rounded-2xl border border-border bg-card p-10 text-center shadow-[var(--shadow-soft)]">
                <Clock className="mx-auto h-10 w-10 text-muted-foreground/30" />
                <p className="mt-3 font-display text-lg font-semibold text-muted-foreground">
                  No pending requests
                </p>
                <p className="text-sm text-muted-foreground/70">
                  Click <UserPlus className="inline h-3 w-3" /> to find referees and send a request
                </p>
              </div>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={() => setView("conversations")}
              className="gap-2"
            >
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
          </div>
        ) : view === "admin" && isAdmin ? (
          <div className="space-y-5">
            <div
              className="rounded-3xl p-6 text-white shadow-[var(--shadow-soft)]"
              style={{ background: "var(--gradient-hero)" }}
            >
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-white/15 p-2.5">
                  <Shield className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-xl font-bold">Admin Panel</h3>
                  <p className="text-sm text-white/70">لوحة التحكم — إدارة المجموعات والمراسلة</p>
                </div>
              </div>
            </div>

            {/* Create New Group */}
            <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
              <div className="flex items-center gap-2 mb-3">
                <Plus className="h-5 w-5 text-primary" />
                <h4 className="font-display text-lg font-semibold text-primary">
                  Create New Group
                </h4>
              </div>
              <p className="text-sm text-muted-foreground mb-4 leading-relaxed">
                Create a group chat with a custom name. You can select specific members or leave it
                empty to add them later.
              </p>
              <div className="space-y-3">
                <Input
                  placeholder="Group name (e.g., 'Kata Referees')"
                  value={groupNameInput}
                  onChange={(e) => setGroupNameInput(e.target.value)}
                  className="rounded-xl"
                />
                <div>
                  <div className="relative mb-2">
                    <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      placeholder="Search users to add..."
                      value={groupSearchQuery}
                      onChange={(e) => setGroupSearchQuery(e.target.value)}
                      className="pl-10 h-10 rounded-xl"
                    />
                  </div>
                  <div className="max-h-40 overflow-y-auto space-y-1 rounded-xl border border-border p-2">
                    {filteredUsers.map((u: any) => {
                      if (u.role === "admin") return null;
                      const isSelected = selectedGroupMembers.includes(u.id);
                      return (
                        <button
                          key={u.id}
                          onClick={() => {
                            setSelectedGroupMembers((prev) =>
                              isSelected ? prev.filter((id) => id !== u.id) : [...prev, u.id],
                            );
                          }}
                          className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition ${
                            isSelected
                              ? "bg-[var(--gold)]/10 text-[var(--gold)]"
                              : "hover:bg-muted text-muted-foreground"
                          }`}
                        >
                          <div
                            className={`h-5 w-5 shrink-0 rounded border-2 flex items-center justify-center ${
                              isSelected
                                ? "border-[var(--gold)] bg-[var(--gold)]"
                                : "border-muted-foreground/30"
                            }`}
                          >
                            {isSelected && <CheckCircle className="h-3 w-3 text-white" />}
                          </div>
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-medium truncate">{u.fullName}</span>
                            <span className="text-xs text-muted-foreground/60 shrink-0">
                              {u.refereeGrade}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                    {filteredUsers.filter((u: any) => u.role !== "admin").length === 0 && (
                      <p className="text-xs text-muted-foreground/60 text-center py-4">
                        No users found
                      </p>
                    )}
                  </div>
                  {selectedGroupMembers.length > 0 && (
                    <p className="text-xs text-muted-foreground/70 mt-1.5">
                      {selectedGroupMembers.length} user
                      {selectedGroupMembers.length !== 1 ? "s" : ""} selected
                    </p>
                  )}
                </div>
                <Button
                  size="sm"
                  onClick={handleCreateGroup}
                  disabled={!groupNameInput.trim()}
                  className="gap-1.5 w-full"
                  style={{ backgroundColor: "var(--gold)", color: "var(--gold-foreground)" }}
                >
                  <Plus className="h-4 w-4" /> Create "{groupNameInput.trim() || "Group"}"
                </Button>
              </div>
            </div>

            {/* Existing Groups */}
            {groups.length > 0 && (
              <div className="space-y-2">
                <h4 className="font-semibold text-primary text-sm flex items-center gap-2">
                  <Users className="h-4 w-4" /> Your Groups ({groups.length})
                </h4>
                {groups.map((group: any) => (
                  <div
                    key={group.id}
                    className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="font-semibold text-primary flex items-center gap-2">
                        <Users className="h-4 w-4 text-blue-400" />
                        {group.displayName}
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openGroupMembers(group)}
                          className="h-8 w-8 p-0 text-muted-foreground hover:text-blue-500"
                          title="Manage Members"
                        >
                          <UserCheck className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleToggleMute(group.id)}
                          className="h-8 w-8 p-0 text-muted-foreground hover:text-[var(--gold)]"
                          title={group.settings?.isMuted ? "Unmute" : "Mute (read-only)"}
                        >
                          {group.settings?.isMuted ? (
                            <Volume2 className="h-4 w-4" />
                          ) : (
                            <VolumeX className="h-4 w-4" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setActiveChatId(group.id);
                            setView("messages");
                          }}
                          className="h-8 w-8 p-0 text-muted-foreground hover:text-[var(--gold)]"
                          title="Open Chat"
                        >
                          <MessageSquare className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteChat(group.id)}
                          className="h-8 w-8 p-0 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20"
                          title="Delete Group"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    {group.settings?.isMuted && (
                      <div className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-950/20 dark:text-amber-400">
                        <VolumeX className="inline h-3 w-3 mr-1" />
                        Read-only mode — only admins can send messages
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setShowAdminPanel(false);
                setView("conversations");
              }}
              className="gap-2"
            >
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
          </div>
        ) : view === "group-members" && selectedGroup ? (
          <div className="space-y-5">
            <div
              className="rounded-3xl p-6 text-white shadow-[var(--shadow-soft)]"
              style={{ background: "var(--gradient-hero)" }}
            >
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-white/15 p-2.5">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-xl font-bold">Manage Members</h3>
                  <p className="text-sm text-white/70">
                    إدارة أعضاء المجموعة — {selectedGroup.displayName}
                  </p>
                </div>
              </div>
            </div>

            {/* Current Members */}
            {selectedGroup.participantIds && selectedGroup.participantIds.length > 0 && (
              <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
                <h4 className="font-semibold text-primary text-sm mb-3 flex items-center gap-2">
                  <Users className="h-4 w-4" /> Current Members (
                  {selectedGroup.participantIds.length})
                </h4>
                <div className="space-y-1 max-h-48 overflow-y-auto">
                  {allUsers
                    .filter((u: any) => selectedGroup.participantIds.includes(u.id))
                    .map((u: any) => (
                      <div
                        key={u.id}
                        className="flex items-center justify-between rounded-lg px-3 py-2 hover:bg-muted transition"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                            {u.fullName.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <span className="text-sm font-medium truncate">{u.fullName}</span>
                            <span className="text-xs text-muted-foreground/60 ml-1">
                              {u.refereeGrade}
                            </span>
                          </div>
                        </div>
                        {u.role !== "admin" && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleRemoveMember(u.id)}
                            className="h-7 text-xs shrink-0 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20"
                          >
                            <UserMinus className="h-3 w-3 mr-1" /> Remove
                          </Button>
                        )}
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* Add Member */}
            <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
              <h4 className="font-semibold text-primary text-sm mb-3 flex items-center gap-2">
                <UserPlus className="h-4 w-4" /> Add Member
              </h4>
              <div className="relative mb-2">
                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search users..."
                  value={addMemberSearch}
                  onChange={(e) => setAddMemberSearch(e.target.value)}
                  className="pl-10 h-10 rounded-xl"
                />
              </div>
              <div className="max-h-40 overflow-y-auto space-y-1 rounded-xl border border-border p-2">
                {filteredAddMember.map((u: any) => {
                  if (u.role === "admin") return null;
                  return (
                    <div
                      key={u.id}
                      className="flex items-center justify-between rounded-lg px-3 py-2 hover:bg-muted transition"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-sm font-medium truncate">{u.fullName}</span>
                        <span className="text-xs text-muted-foreground/60 shrink-0">
                          {u.refereeGrade}
                        </span>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleAddMember(u.id)}
                        className="h-7 text-xs shrink-0 text-blue-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/20"
                      >
                        <UserPlus className="h-3 w-3 mr-1" /> Add
                      </Button>
                    </div>
                  );
                })}
                {filteredAddMember.filter((u: any) => u.role !== "admin").length === 0 && (
                  <p className="text-xs text-muted-foreground/60 text-center py-4">
                    No more users to add
                  </p>
                )}
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setView("admin");
                setSelectedGroup(null);
              }}
              className="gap-2"
            >
              <ArrowLeft className="h-4 w-4" /> Back to Admin
            </Button>
          </div>
        ) : (
          <div className="flex h-full items-center justify-center">
            <div className="text-center">
              <div className="mx-auto mb-5 rounded-2xl bg-muted p-6 inline-flex">
                <MessageCircle className="h-14 w-14 text-muted-foreground/25" />
              </div>
              <p className="font-display text-xl font-semibold text-muted-foreground">
                Select a conversation
              </p>
              <p className="text-sm text-muted-foreground/70 mt-1">
                Choose a chat from the list or find new referees
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
