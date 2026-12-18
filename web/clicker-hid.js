// Talks to the EVS100 clicker base station straight from the browser over
// WebHID, in place of EasyTestSDK_x64.dll. Works with both the EasyTest set
// (EVS100 base) and the SmartClick set (B100 base); both report the same USB
// ids. Chrome and Edge only, and the page must be served from https or localhost.
//
// Wire format, worked out from the DLL and checked against the hardware:
//   - every command is one 64-byte report: F5 AA AA 1F <cmd> <baseId> <type> ...
//   - the reply echoes the header with cmd | 0x80
//   - keypad answers are never pushed; they sit in the base until asked for
//     with 60/05 and must then be acknowledged with 60/06, or they come again
(function () {
  // Inside the Electron app the DLL drives the base station.
  if (window.electronAPI) return;

  const VENDOR_ID = 0x2f70;
  const PRODUCT_ID = 0xea10;
  const HEADER = [0xf5, 0xaa, 0xaa, 0x1f];
  const CMD = 0x60;

  const TYPE_BEACON = 0x01;
  const TYPE_STOP = 0x02;
  const TYPE_START = 0x04;
  const TYPE_FETCH = 0x05;
  const TYPE_ACK = 0x06;
  // Stop and beacon both answer with type 01, start answers with 03.
  const REPLY_TYPE = { [TYPE_BEACON]: 0x01, [TYPE_STOP]: 0x01, [TYPE_START]: 0x03, [TYPE_FETCH]: 0x05, [TYPE_ACK]: 0x06 };

  const VOTE_TYPE_CHOICE = 0x0a;
  const KEY_TO_ANSWER = { 1: 'A', 2: 'B', 4: 'C', 8: 'D' };
  const DIGIT_TO_ANSWER = { 1: 'A', 2: 'B', 3: 'C', 4: 'D' };
  const ANSWER_TO_NUMBER = { A: '1', B: '2', C: '3', D: '4' };

  const POLL_MS = 200;
  const REPLY_TIMEOUT_MS = 1000;
  const CONNECT_TIMEOUT_MS = 8000;
  // The question number keypads use to tell one question from the next. It has
  // to change every time or a keypad that answered the last one stays quiet,
  // and it has to survive page loads, since each page starts a fresh SDK.
  const QUESTION_SEQ_KEY = 'clickerQuestionSeq';

  let device = null;
  let baseId = -1;
  let pollTimer = null;
  let pending = null;          // { type, resolve, timer } for the command in flight
  let acks = [];               // answer frame numbers still to acknowledge
  let seen = new Set();        // keypad:time pairs already reported this question
  let draining = false;        // true while old answers are thrown away before a question
  let lastFetchHadData = false;
  const listeners = { connect: [], key: [], vote: [] };

  function emit(name, data) {
    listeners[name].forEach((fn) => {
      try { fn(data); } catch (e) { console.error(`[clicker] ${name} listener failed:`, e); }
    });
  }

  function isSupported() {
    return typeof navigator !== 'undefined' && !!navigator.hid;
  }

  function packet(type, payload = []) {
    const bytes = new Uint8Array(64);
    bytes.set([...HEADER, CMD, Math.max(baseId, 0), type, ...payload]);
    return bytes;
  }

  // Sends one command and waits for its reply. Only one is ever in flight: the
  // base answers in order, and the poll loop holds off while a command waits.
  function send(type, payload) {
    if (!device || !device.opened) return Promise.reject(new Error('Base station not connected'));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (pending && pending.timer === timer) pending = null;
        reject(new Error(`Base station did not answer command ${type}`));
      }, REPLY_TIMEOUT_MS);
      pending = { type, resolve, timer };
      device.sendReport(0, packet(type, payload)).catch((err) => {
        clearTimeout(timer);
        pending = null;
        reject(err);
      });
    });
  }

  function onReport(event) {
    const b = new Uint8Array(event.data.buffer, event.data.byteOffset, event.data.byteLength);
    if (b[0] !== 0xf5 || b[1] !== 0xaa || b[4] !== (CMD | 0x80)) return;
    const type = b[6];

    if (type === 0x05) readAnswers(b);

    if (pending && REPLY_TYPE[pending.type] === type) {
      const { resolve, timer } = pending;
      clearTimeout(timer);
      pending = null;
      resolve(b);
    }
  }

  // One answer frame: E0 <base> 05 <frame#> <format>, then records until FF.
  // Frame# FF on its own means nothing is waiting. The format byte tells the
  // two keypad families apart:
  //   02  EasyTest keypads (EVS100 base), six-byte records
  //         <keypad hi> <keypad lo> <key lo> <key hi> <time hi> <time lo>
  //       with the key as a bit: 1=A 2=B 4=C 8=D
  //   1B  SmartClick keypads (B100 base), 26-byte records
  //         07 <serial x4> <keypad hi> <keypad lo> <time hi> <time lo>
  //         00 <entry x8> <retry/sequence/check x8>
  //       with the entry as the keys' printed digits, one per nibble, ended
  //       by F: 1F=A, 2F=B, 1234FF=ABCD typed together, D is "."
  // Anything else (a keypad joining the base, for one) is acknowledged and
  // ignored. Times count in 20 ms steps from the start of the question.
  function readAnswers(b) {
    const frame = b[7];
    lastFetchHadData = frame !== 0xff;
    if (frame === 0xff) return;
    acks.push(frame);
    if (draining) return;

    if (b[8] === 0x02) {
      for (let i = 9; i + 6 <= b.length && b[i] !== 0xff; i += 6) {
        report({
          keyId: (b[i] << 8) | b[i + 1],
          keySN: '',
          time: (b[i + 4] << 8) | b[i + 5],
          answer: KEY_TO_ANSWER[b[i + 2] | (b[i + 3] << 8)],
        });
      }
    } else if (b[8] === 0x1b) {
      for (let i = 9; i + 26 <= b.length && b[i] === 0x07; i += 26) {
        report({
          keyId: (b[i + 5] << 8) | b[i + 6],
          keySN: [...b.slice(i + 1, i + 5)].map((x) => x.toString(16).padStart(2, '0')).join('').toUpperCase(),
          time: (b[i + 7] << 8) | b[i + 8],
          answer: DIGIT_TO_ANSWER[readEntry(b.slice(i + 10, i + 18))],
        });
      }
    }
  }

  // SmartClick entry bytes to the digits typed, stopping at the F.
  function readEntry(bytes) {
    let entry = '';
    for (const x of bytes) {
      for (const nibble of [x >> 4, x & 0x0f]) {
        if (nibble === 0x0f) return entry;
        entry += nibble === 0x0d ? '.' : String(nibble);
      }
    }
    return entry;
  }

  function report({ keyId, keySN, time, answer }) {
    // The base sometimes hands the same press over twice.
    const id = `${keySN || keyId}:${time}`;
    if (seen.has(id)) return;
    seen.add(id);

    if (!answer) {
      console.log('[clicker] ignoring key (only A-D allowed); keyId:', keyId);
      return;
    }
    console.log('[clicker] answer', answer, 'from keypad', keyId, keySN ? `(serial ${keySN})` : '');
    emit('key', {
      baseId,
      clicker_id: keyId,
      keySN,
      mode: VOTE_TYPE_CHOICE,
      time: time / 50,
      answer,
      raw_info: ANSWER_TO_NUMBER[answer],
      timestamp: Date.now(),
    });
  }

  // Acknowledge what came in, otherwise ask for more.
  async function pollOnce() {
    if (pending || !device || !device.opened) return;
    try {
      if (acks.length) {
        const frames = acks.splice(0, 10);
        while (frames.length < 10) frames.push(0xff);
        await send(TYPE_ACK, frames);
      } else {
        await send(TYPE_FETCH);
      }
    } catch (e) {
      // A missed reply is retried on the next tick.
    }
  }

  function startPolling() {
    stopPolling();
    pollTimer = setInterval(pollOnce, POLL_MS);
  }

  function stopPolling() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = null;
  }

  // Throws away every answer the base is still holding, so presses from a
  // previous question (or from before the page loaded) are not counted
  // against the next one.
  async function drain() {
    draining = true;
    try {
      for (let i = 0; i < 30; i++) {
        lastFetchHadData = false;
        if (acks.length) {
          const frames = acks.splice(0, 10);
          while (frames.length < 10) frames.push(0xff);
          await send(TYPE_ACK, frames);
          continue;
        }
        await send(TYPE_FETCH);
        // Frames arrive just after the fetch reply; give them a moment.
        await new Promise((r) => setTimeout(r, 60));
        if (!lastFetchHadData && !acks.length) break;
      }
    } finally {
      draining = false;
    }
  }

  async function waitForIdle() {
    for (let i = 0; i < 50 && pending; i++) await new Promise((r) => setTimeout(r, 20));
  }

  async function open(dev) {
    if (!dev.opened) await dev.open();
    device = dev;
    device.addEventListener('inputreport', onReport);

    // Ask for the device id; the reply carries the base id used in every command.
    const reply = await send(TYPE_ACK, new Array(10).fill(0xff));
    baseId = reply[5];
    startPolling();
    emit('connect', { baseId, mode: 1, info: 'connected' });
    return baseId;
  }

  // A connect already under way (the silent one on page load, typically), so a
  // second caller waits for it instead of opening the device twice.
  let connecting = null;

  function connect(options) {
    if (!connecting) connecting = doConnect(options).finally(() => { connecting = null; });
    return connecting;
  }

  async function doConnect({ prompt = true } = {}) {
    if (!isSupported()) {
      return { success: false, error: 'This browser cannot talk to USB devices. Use Chrome or Edge.' };
    }
    if (device && device.opened && baseId >= 0) {
      return { success: true, result: baseId, message: 'Already connected' };
    }
    try {
      let [dev] = (await navigator.hid.getDevices()).filter((d) => d.vendorId === VENDOR_ID && d.productId === PRODUCT_ID);
      if (!dev && prompt) {
        [dev] = await navigator.hid.requestDevice({ filters: [{ vendorId: VENDOR_ID, productId: PRODUCT_ID }] });
      }
      if (!dev) {
        // The silent reconnect on page load has nothing to report.
        if (prompt) emit('connect', { baseId: -1, mode: 0, info: 'no base station selected' });
        return { success: false, error: 'No base station selected' };
      }
      const id = await Promise.race([
        open(dev),
        new Promise((_, reject) => setTimeout(() => reject(new Error('no base station answered')), CONNECT_TIMEOUT_MS)),
      ]);
      return { success: true, result: id, message: 'Connection initiated' };
    } catch (error) {
      console.error('[clicker] connect failed:', error);
      await disconnect();
      emit('connect', { baseId: -1, mode: 0, info: error.message });
      return { success: false, error: error.message };
    }
  }

  async function disconnect() {
    stopPolling();
    if (pending) { clearTimeout(pending.timer); pending = null; }
    acks = [];
    if (device) {
      device.removeEventListener('inputreport', onReport);
      try { if (device.opened) await device.close(); } catch (e) {}
    }
    const wasConnected = baseId >= 0;
    device = null;
    baseId = -1;
    if (wasConnected) emit('connect', { baseId: -1, mode: 0, info: 'disconnected' });
    return { success: true, result: 0 };
  }

  function nextQuestionSeq() {
    let seq = 1;
    try { seq = (parseInt(localStorage.getItem(QUESTION_SEQ_KEY), 10) || 0) + 1; } catch (e) {}
    if (seq > 255) seq = 1;
    try { localStorage.setItem(QUESTION_SEQ_KEY, String(seq)); } catch (e) {}
    return seq;
  }

  // Same settings the desktop app passed to VoteStart2:
  // "minSelect,maxSelect,submitMode,displayMode,timeout,optionCount".
  async function startVote(settings = {}) {
    // The page can open a question (attendance, say) before the reconnect it
    // kicked off on load has finished, and it does not look at the result, so
    // pick the base station up here rather than fail quietly. The browser only
    // allows the device prompt straight after a click.
    if (!device || baseId < 0) await connect({ prompt: !!navigator.userActivation?.isActive });
    if (!device || baseId < 0) {
      console.error('[clicker] cannot start question: base station not connected. Click Connect and pick the base station.');
      return { success: false, error: 'Base station not connected' };
    }
    const optionCount = settings.optionCount || 4;
    const timeout = settings.timeout || 30;
    const minSelect = settings.minSelect || 1;
    const maxSelect = settings.maxSelect || 1;
    const submitMode = settings.submitMode || 0;
    const displayMode = settings.displayMode || 0;

    stopPolling();
    try {
      await waitForIdle();
      await send(TYPE_STOP);
      await drain();
      seen = new Set();
      await send(TYPE_BEACON);
      const seq = nextQuestionSeq();
      await send(TYPE_START, [seq, VOTE_TYPE_CHOICE, minSelect, maxSelect, submitMode, displayMode, timeout, optionCount]);
      emit('vote', { baseId, mode: 1, info: `question ${seq} started` });
      return { success: true, result: 0, message: 'Session started' };
    } catch (error) {
      console.error('[clicker] start vote failed:', error);
      return { success: false, error: error.message };
    } finally {
      startPolling();
    }
  }

  async function stopVote() {
    if (!device || baseId < 0) return { success: false, error: 'Base station not connected' };
    try {
      await waitForIdle();
      await send(TYPE_STOP);
      emit('vote', { baseId, mode: 0, info: 'stopped' });
      return { success: true, result: 0 };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  function status() {
    return { loaded: isSupported(), connected: !!device && baseId >= 0, baseId };
  }

  if (isSupported()) {
    // Unplugging the base station.
    navigator.hid.addEventListener('disconnect', (event) => {
      if (event.device === device) disconnect();
    });
    // Every page is a fresh load, so pick the base station back up without a
    // prompt if the teacher already allowed it on an earlier page.
    window.addEventListener('DOMContentLoaded', () => { connect({ prompt: false }); });
    window.addEventListener('pagehide', () => { stopPolling(); if (device && device.opened) device.close(); });
  }

  window.clickerHID = {
    isSupported,
    connect,
    disconnect,
    startVote,
    stopVote,
    status,
    on(name, fn) { listeners[name].push(fn); },
    off(name) { listeners[name] = []; },
  };
})();
