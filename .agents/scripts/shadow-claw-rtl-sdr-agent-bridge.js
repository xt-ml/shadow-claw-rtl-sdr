/**
 * @fileoverview `BroadcastChannel` RPC bridge connecting declarative WebMCP /
 * agent tools with the live `<shadow-claw-rtl-sdr-workbench>` instance.
 * Enforces the operator's "Read-only for Agent" lock and degrades gracefully
 * when `BroadcastChannel` is unavailable or no workbench tab responds.
 */

export const AGENT_BRIDGE_CHANNEL = "shadow-claw-rtl-sdr";

export const CONSEQUENTIAL_ACTIONS = Object.freeze(
  new Set([
    "tune",
    "set_mode",
    "set_gain",
    "stop",
    "vfo",
    "bookmarks",
    "record",
    "demo",
    "undo",
  ]),
);

/**
 * Attach a workbench-side listener on the `BroadcastChannel`.
 *
 * @param {{
 *   channelName?: string,
 *   handlers?: Record<string, (payload: any) => any>,
 *   isLocked?: () => boolean,
 *   onAction?: (entry: { action: string, payload: any, timestamp: number }) => void,
 *   ChannelCtor?: typeof BroadcastChannel | null,
 * }} [options]
 */
export function createAgentBridge(options = {}) {
  const channelName = options.channelName || AGENT_BRIDGE_CHANNEL;
  const ChannelCtor =
    options.ChannelCtor !== undefined
      ? options.ChannelCtor
      : typeof globalThis.BroadcastChannel === "function"
        ? globalThis.BroadcastChannel
        : null;
  const handlers = options.handlers || {};
  const isLocked =
    typeof options.isLocked === "function" ? options.isLocked : () => false;

  if (typeof ChannelCtor !== "function") {
    return {
      active: false,
      isClosed: () => true,
      close() {},
    };
  }

  let closed = false;
  const channel = new ChannelCtor(channelName);

  const onMessage = async (event) => {
    const msg = event?.data;
    if (!msg || msg.kind !== "rtl-sdr-rpc-request" || !msg.id) return;
    const action = String(msg.action || "");
    const payload = msg.payload ?? {};

    if (CONSEQUENTIAL_ACTIONS.has(action) && isLocked()) {
      channel.postMessage({
        kind: "rtl-sdr-rpc-response",
        id: msg.id,
        result: {
          ok: false,
          locked: true,
          error:
            "Agent control is locked to read-only by the operator. Unlock in the Agent Control strip to apply changes.",
        },
      });
      return;
    }

    const handler = handlers[action];
    if (typeof handler !== "function") {
      channel.postMessage({
        kind: "rtl-sdr-rpc-response",
        id: msg.id,
        result: {
          ok: false,
          error: `Unsupported agent action: ${action}`,
        },
      });
      return;
    }

    try {
      const result = await handler(payload);
      if (CONSEQUENTIAL_ACTIONS.has(action)) {
        options.onAction?.({ action, payload, timestamp: Date.now() });
      }
      if (!closed) {
        channel.postMessage({
          kind: "rtl-sdr-rpc-response",
          id: msg.id,
          result,
        });
      }
    } catch (error) {
      if (!closed) {
        channel.postMessage({
          kind: "rtl-sdr-rpc-response",
          id: msg.id,
          result: {
            ok: false,
            error: error?.message || String(error),
          },
        });
      }
    }
  };

  channel.addEventListener("message", onMessage);

  return {
    active: true,
    isClosed: () => closed,
    close() {
      if (closed) return;
      closed = true;
      channel.removeEventListener("message", onMessage);
      channel.close();
    },
  };
}

/**
 * Send one RPC request to the live workbench over `BroadcastChannel` with a
 * bounded timeout and graceful offline fallback.
 *
 * @param {string} action
 * @param {Record<string, any>} [payload]
 * @param {{ channelName?: string, timeoutMs?: number, ChannelCtor?: typeof BroadcastChannel | null }} [options]
 */
export function sendAgentBridgeCommand(action, payload = {}, options = {}) {
  const channelName = options.channelName || AGENT_BRIDGE_CHANNEL;
  const timeoutMs =
    Number.isFinite(Number(options.timeoutMs)) && Number(options.timeoutMs) > 0
      ? Number(options.timeoutMs)
      : 500;
  const ChannelCtor =
    options.ChannelCtor !== undefined
      ? options.ChannelCtor
      : typeof globalThis.BroadcastChannel === "function"
        ? globalThis.BroadcastChannel
        : null;

  if (typeof ChannelCtor !== "function") {
    return Promise.resolve({
      ok: false,
      error: "BroadcastChannel is unavailable in this environment.",
    });
  }

  const id = `rtl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const channel = new ChannelCtor(channelName);

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      channel.removeEventListener("message", onMessage);
      channel.close();
      resolve(result);
    };
    const onMessage = (event) => {
      const msg = event?.data;
      if (!msg || msg.kind !== "rtl-sdr-rpc-response" || msg.id !== id) return;
      finish(msg.result);
    };
    const timer = setTimeout(() => {
      finish({
        ok: false,
        error: "No active RTL-SDR workbench tab responded (timed out).",
      });
    }, timeoutMs);

    channel.addEventListener("message", onMessage);
    channel.postMessage({
      kind: "rtl-sdr-rpc-request",
      id,
      action,
      payload,
    });
  });
}
