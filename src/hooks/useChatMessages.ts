import { useState, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getMessages, sendMessage as apiSendMessage } from "@/lib/api/chat";

export function useChatMessages(activeChatId: string | null) {
  const qc = useQueryClient();
  const [isSending, setIsSending] = useState(false);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);

  const { data, isLoading, error } = useQuery({
    enabled: !!activeChatId,
    queryKey: ["messages", activeChatId],
    queryFn: async () => {
      if (!activeChatId) return { messages: [], hasMore: false, oldestId: null };
      return await getMessages({ data: { chatId: activeChatId } });
    },
    refetchInterval: 3000,
  });

  const messages = data?.messages || [];
  const hasMore = data?.hasMore || false;
  const oldestId = data?.oldestId || null;

  const loadOlder = useCallback(async () => {
    if (!activeChatId || !oldestId || isLoadingOlder) return;
    setIsLoadingOlder(true);
    try {
      const result = await getMessages({ data: { chatId: activeChatId, beforeId: oldestId } });
      
      // Update cache manually to prepend older messages
      qc.setQueryData(["messages", activeChatId], (oldData: any) => {
        if (!oldData) return result;
        return {
          messages: [...result.messages, ...oldData.messages],
          hasMore: result.hasMore,
          oldestId: result.oldestId,
        };
      });
    } finally {
      setIsLoadingOlder(false);
    }
  }, [activeChatId, oldestId, isLoadingOlder, qc]);

  const sendMessage = useCallback(async (text: string, messageType = "text", attachments: any[] = []) => {
    if (!activeChatId || (!text.trim() && attachments.length === 0)) return;
    setIsSending(true);
    try {
      await apiSendMessage({ data: { chatId: activeChatId, text, messageType, attachments } });
      qc.invalidateQueries({ queryKey: ["messages", activeChatId] });
      qc.invalidateQueries({ queryKey: ["chats"] }); // Invalidate chats to update lastMessage
    } finally {
      setIsSending(false);
    }
  }, [activeChatId, qc]);

  return {
    messages,
    isLoading,
    error,
    hasMore,
    loadOlder,
    isLoadingOlder,
    sendMessage,
    isSending,
  };
}
