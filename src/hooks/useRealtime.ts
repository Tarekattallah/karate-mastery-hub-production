import { useEffect, useState, useRef } from "react";
import { io, Socket } from "socket.io-client";
import { useQueryClient } from "@tanstack/react-query";

export function useRealtime(userId?: string, activeChatId?: string | null) {
  const [isConnected, setIsConnected] = useState(false);
  const [typingUsers, setTypingUsers] = useState<Record<string, string[]>>({}); // chatId -> userName[]
  const socketRef = useRef<Socket | null>(null);
  const qc = useQueryClient();

  useEffect(() => {
    // Graceful degradation: if VITE_REALTIME_URL is not provided, rely on polling
    const url = import.meta.env.VITE_REALTIME_URL;
    if (!url || !userId) return;

    // Connect to the external Realtime Server
    const socket = io(url, {
      query: { userId },
      transports: ["websocket", "polling"], // try ws first, fallback to polling
      reconnectionAttempts: 5,
    });
    
    socketRef.current = socket;

    socket.on("connect", () => {
      setIsConnected(true);
      // Re-fetch active data when reconnecting to ensure no missed messages
      if (activeChatId) {
        qc.invalidateQueries({ queryKey: ["messages", activeChatId] });
      }
      qc.invalidateQueries({ queryKey: ["chats", userId] });
    });

    socket.on("disconnect", () => {
      setIsConnected(false);
    });

    socket.on("new_message", (data: { chatId: string; message: any }) => {
      // 1. If we are currently looking at this chat, append the message to the query cache
      if (data.chatId === activeChatId) {
        qc.setQueryData(["messages", activeChatId], (oldData: any) => {
          if (!oldData) return { messages: [data.message], hasMore: false, oldestId: data.message.id };
          // Check if message already exists (e.g. from our own optimistic update)
          if (oldData.messages.some((m: any) => m.id === data.message.id)) {
            return oldData;
          }
          return {
            ...oldData,
            messages: [...oldData.messages, data.message]
          };
        });
      }
      // 2. Always invalidate chats to bump the conversation to the top
      qc.invalidateQueries({ queryKey: ["chats", userId] });
    });

    socket.on("chat_request_accepted", () => {
      qc.invalidateQueries({ queryKey: ["chats", userId] });
      qc.invalidateQueries({ queryKey: ["outgoingRequests", userId] });
    });

    socket.on("chat_request_received", () => {
      qc.invalidateQueries({ queryKey: ["incomingRequests", userId] });
    });

    socket.on("typing_start", (data: { chatId: string; userName: string }) => {
      setTypingUsers((prev) => {
        const current = prev[data.chatId] || [];
        if (current.includes(data.userName)) return prev;
        return { ...prev, [data.chatId]: [...current, data.userName] };
      });
    });

    socket.on("typing_stop", (data: { chatId: string; userName: string }) => {
      setTypingUsers((prev) => {
        const current = prev[data.chatId] || [];
        return { ...prev, [data.chatId]: current.filter((name) => name !== data.userName) };
      });
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [userId, activeChatId, qc]);

  // Expose a method to publish typing events (since frontend -> realtime -> frontend)
  const emitTypingStart = (chatId: string, userName: string) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit("typing_start", { chatId, userName });
    }
  };

  const emitTypingStop = (chatId: string) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit("typing_stop", { chatId });
    }
  };

  return {
    isConnected,
    socket: socketRef.current,
    emitTypingStart,
    emitTypingStop,
    typingUsers,
  };
}
