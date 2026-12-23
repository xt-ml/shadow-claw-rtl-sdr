import test from "node:test";
import assert from "node:assert/strict";

import {
  AGENT_BRIDGE_CHANNEL,
  CONSEQUENTIAL_ACTIONS,
  createAgentBridge,
  sendAgentBridgeCommand,
} from "../.agents/scripts/shadow-claw-rtl-sdr-agent-bridge.js";

function makeFakeBroadcastChannelClass() {
  const buses = new Map();
  return class FakeBroadcastChannel {
    constructor(name) {
      this.name = name;
      this.closed = false;
      this.listeners = new Map();
      if (!buses.has(name)) buses.set(name, new Set());
      buses.get(name).add(this);
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(fn);
    }
    removeEventListener(type, fn) {
      this.listeners.get(type)?.delete(fn);
    }
    postMessage(data) {
      if (this.closed) return;
      for (const peer of buses.get(this.name) || []) {
        if (peer === this || peer.closed) continue;
        for (const fn of peer.listeners.get("message") || []) {
          queueMicrotask(() => fn({ data }));
        }
      }
    }
    close() {
      this.closed = true;
      buses.get(this.name)?.delete(this);
    }
  };
}

test("agent bridge dispatches read-only and consequential actions and enforces lock", async () => {
  const ChannelCtor = makeFakeBroadcastChannelClass();
  let locked = false;
  const actions = [];
  const bridge = createAgentBridge({
    channelName: AGENT_BRIDGE_CHANNEL,
    ChannelCtor,
    isLocked: () => locked,
    onAction: (info) => actions.push(info),
    handlers: {
      status: () => ({ ok: true, frequency: 100000000, mode: "WBFM" }),
      tune: (payload) => ({ ok: true, frequency: payload.frequency }),
    },
  });

  const statusRes = await sendAgentBridgeCommand("status", {}, { ChannelCtor });
  assert.deepEqual(statusRes, { ok: true, frequency: 100000000, mode: "WBFM" });

  const tuneRes = await sendAgentBridgeCommand(
    "tune",
    { frequency: 162550000 },
    { ChannelCtor },
  );
  assert.deepEqual(tuneRes, { ok: true, frequency: 162550000 });
  assert.equal(actions.length, 1);
  assert.equal(actions[0].action, "tune");

  // Enable read-only lock: read-only still allowed, consequential blocked.
  locked = true;
  assert.ok(CONSEQUENTIAL_ACTIONS.has("tune"));
  const statusWhileLocked = await sendAgentBridgeCommand(
    "status",
    {},
    { ChannelCtor },
  );
  assert.equal(statusWhileLocked.ok, true);

  const tuneWhileLocked = await sendAgentBridgeCommand(
    "tune",
    { frequency: 146520000 },
    { ChannelCtor },
  );
  assert.equal(tuneWhileLocked.ok, false);
  assert.equal(tuneWhileLocked.locked, true);
  assert.match(tuneWhileLocked.error, /read-only/i);

  bridge.close();
  assert.equal(bridge.isClosed(), true);
});

test("sendAgentBridgeCommand degrades gracefully when BroadcastChannel is missing or times out", async () => {
  const noBc = await sendAgentBridgeCommand(
    "status",
    {},
    { ChannelCtor: null },
  );
  assert.equal(noBc.ok, false);
  assert.match(noBc.error, /unavailable/i);

  const ChannelCtor = makeFakeBroadcastChannelClass();
  const timeoutRes = await sendAgentBridgeCommand(
    "status",
    {},
    { ChannelCtor, timeoutMs: 25 },
  );
  assert.equal(timeoutRes.ok, false);
  assert.match(timeoutRes.error, /no active|timed out/i);
});
