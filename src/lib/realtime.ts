import type {
  DirectMessageItem,
  GroupMessageItem,
  MealCallAlert,
  NotificationItem,
} from '../types.ts';

export interface RealtimeHandlers {
  onNotification?: (notif: NotificationItem) => void;
  onDirectMessage?: (
    msg: DirectMessageItem,
    meta?: { senderName?: string; senderAvatar?: string | null }
  ) => void;
  onGroupMessage?: (payload: {
    groupId: number;
    groupName: string;
    message: GroupMessageItem;
  }) => void;
  onMealCall?: (mealCall: MealCallAlert) => void;
  onDecideUpdated?: (payload: { sessionId: number; groupId: number | null }) => void;
}

export function connectRealtimeSocket(
  resolveToken: () => Promise<string | null>,
  handlers: RealtimeHandlers
): () => void {
  if (typeof window === 'undefined' || typeof WebSocket === 'undefined') {
    return () => {};
  }

  let closed = false;
  let socket: WebSocket | null = null;
  let reconnectTimer: number | null = null;
  let pingTimer: number | null = null;
  let attempt = 0;

  const cleanupTimers = () => {
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (pingTimer !== null) {
      window.clearInterval(pingTimer);
      pingTimer = null;
    }
  };

  const connect = async () => {
    if (closed) return;
    const token = await resolveToken().catch(() => null);
    if (!token || closed) {
      reconnectTimer = window.setTimeout(connect, 4000);
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    try {
      socket = new WebSocket(wsUrl);
    } catch {
      reconnectTimer = window.setTimeout(connect, 4000);
      return;
    }

    socket.onopen = () => {
      attempt = 0;
      socket?.send(JSON.stringify({ type: 'auth', token }));
      pingTimer = window.setInterval(() => {
        if (socket?.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: 'ping' }));
        }
      }, 25000);
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(String(event.data));
        if (data?.type === 'notification:new' && data.notification) {
          handlers.onNotification?.(data.notification as NotificationItem);
        } else if (data?.type === 'dm:message' && data.message) {
          handlers.onDirectMessage?.(data.message as DirectMessageItem, {
            senderName: data.senderName,
            senderAvatar: data.senderAvatar,
          });
        } else if (data?.type === 'group:message' && data.message && data.groupId) {
          handlers.onGroupMessage?.({
            groupId: Number(data.groupId),
            groupName: String(data.groupName || 'Squad Chat'),
            message: data.message as GroupMessageItem,
          });
        } else if (data?.type === 'group:meal_call' && data.mealCall) {
          handlers.onMealCall?.(data.mealCall as MealCallAlert);
        } else if (data?.type === 'decide:updated' && data.sessionId) {
          handlers.onDecideUpdated?.({
            sessionId: Number(data.sessionId),
            groupId: data.groupId ? Number(data.groupId) : null,
          });
        }
      } catch {
        // Ignore non-JSON frames
      }
    };

    socket.onclose = () => {
      cleanupTimers();
      if (!closed) {
        const delay = Math.min(15000, 1200 * Math.pow(1.6, attempt));
        attempt += 1;
        reconnectTimer = window.setTimeout(connect, delay);
      }
    };

    socket.onerror = () => {
      // Browser will invoke onclose automatically; avoid triggering premature closure errors during handshake
    };
  };

  connect();

  return () => {
    closed = true;
    cleanupTimers();
    if (socket) {
      socket.onclose = null;
      socket.close();
      socket = null;
    }
  };
}
