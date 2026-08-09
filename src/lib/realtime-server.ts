/**
 * Backend utility to publish events to the external Realtime Server.
 * The external server is expected to be a simple Socket.IO server that receives POST webhooks
 * and broadcasts them to connected clients.
 */

export type RealtimeEvent = 
  | { type: "new_message"; chatId: string; message: any }
  | { type: "message_read"; chatId: string; userId: string }
  | { type: "typing_start"; chatId: string; userId: string; userName: string }
  | { type: "typing_stop"; chatId: string; userId: string }
  | { type: "chat_request_accepted"; userId: string }
  | { type: "chat_request_received"; userId: string };

export async function publishRealtimeEvent(event: RealtimeEvent) {
  const webhookUrl = process.env.REALTIME_WEBHOOK_URL;
  const secret = process.env.REALTIME_WEBHOOK_SECRET;

  if (!webhookUrl) {
    // Silently ignore if not configured — gracefully fallback to polling
    return;
  }

  try {
    await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(secret && { "Authorization": `Bearer ${secret}` }),
      },
      body: JSON.stringify(event),
    });
  } catch (error) {
    console.error("Failed to publish realtime event:", error);
  }
}
