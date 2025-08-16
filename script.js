// Minimal WebRTC DataChannel with manual copy/paste signaling (no server)
// This attempts NAT hole punching using public STUN servers.
// Many symmetric NATs will fail without TURN. This demo is for experimentation only.

(() => {
  /** @type {RTCPeerConnection | null} */
  let pc = null;
  /** @type {RTCDataChannel | null} */
  let dc = null;

  const els = {
    roleRadios: /** @type {NodeListOf<HTMLInputElement>} */ (document.querySelectorAll('input[name="role"]')),
    btnCreateOffer: /** @type {HTMLButtonElement} */ (document.getElementById('btnCreateOffer')),
    btnCreateAnswer: /** @type {HTMLButtonElement} */ (document.getElementById('btnCreateAnswer')),
    btnSetRemote: /** @type {HTMLButtonElement} */ (document.getElementById('btnSetRemote')),
    btnReset: /** @type {HTMLButtonElement} */ (document.getElementById('btnReset')),
    btnCopyLocal: /** @type {HTMLButtonElement} */ (document.getElementById('btnCopyLocal')),
    localBlob: /** @type {HTMLTextAreaElement} */ (document.getElementById('localBlob')),
    remoteBlob: /** @type {HTMLTextAreaElement} */ (document.getElementById('remoteBlob')),
    iceStatus: /** @type {HTMLSpanElement} */ (document.getElementById('iceStatus')),
    connStatus: /** @type {HTMLSpanElement} */ (document.getElementById('connStatus')),
    dcStatus: /** @type {HTMLSpanElement} */ (document.getElementById('dcStatus')),
    candPair: /** @type {HTMLSpanElement} */ (document.getElementById('candPair')),
    messages: /** @type {HTMLDivElement} */ (document.getElementById('messages')),
    chatInput: /** @type {HTMLInputElement} */ (document.getElementById('chatInput')),
    btnSend: /** @type {HTMLButtonElement} */ (document.getElementById('btnSend')),
  };

  function logStatus(target, text) {
    target.textContent = text;
  }

  function appendMessage(source, text) {
    const div = document.createElement('div');
    div.className = 'message';
    const who = document.createElement('strong');
    who.className = source === 'me' ? 'me' : 'peer';
    who.textContent = source === 'me' ? 'Me: ' : 'Peer: ';
    div.appendChild(who);
    div.appendChild(document.createTextNode(text));
    els.messages.appendChild(div);
    els.messages.scrollTop = els.messages.scrollHeight;
  }

  function getSelectedRole() {
    const r = Array.from(els.roleRadios).find(r => r.checked);
    return r ? r.value : 'initiator';
  }

  function createPeerConnection() {
    if (pc) return pc;
    pc = new RTCPeerConnection({
      iceServers: [
        { urls: [
          'stun:stun.l.google.com:19302',
          'stun:stun1.l.google.com:19302',
          'stun:stun2.l.google.com:19302'
        ] }
      ],
      // Unified-Plan is default; bundle and DTLS-SRTP are implicit.
    });

    pc.addEventListener('icegatheringstatechange', () => {
      logStatus(els.iceStatus, pc.iceGatheringState);
    });
    logStatus(els.iceStatus, pc.iceGatheringState);

    pc.addEventListener('connectionstatechange', () => {
      logStatus(els.connStatus, pc.connectionState);
    });
    logStatus(els.connStatus, pc.connectionState ?? '-');

    pc.addEventListener('icecandidate', () => {
      // We do non-trickle: wait for gathering to complete before sharing SDP.
      updateSelectedCandidatePair();
    });

    pc.addEventListener('iceconnectionstatechange', () => {
      updateSelectedCandidatePair();
    });

    pc.addEventListener('signalingstatechange', () => {
      updateSelectedCandidatePair();
    });

    pc.addEventListener('datachannel', (ev) => {
      dc = ev.channel;
      attachDataChannelHandlers();
    });

    return pc;
  }

  function updateSelectedCandidatePair() {
    try {
      if (!pc) return;
      const statsPromise = pc.getStats(null);
      statsPromise.then(stats => {
        let selected = null;
        stats.forEach(report => {
          if (report.type === 'transport') {
            if (report.selectedCandidatePairId && stats.get(report.selectedCandidatePairId)) {
              selected = stats.get(report.selectedCandidatePairId);
            }
          }
        });
        if (!selected) {
          stats.forEach(report => {
            if (report.type === 'candidate-pair' && report.nominated && report.state === 'succeeded') {
              selected = report;
            }
          });
        }
        if (selected) {
          const local = stats.get(selected.localCandidateId);
          const remote = stats.get(selected.remoteCandidateId);
          const desc = `${local ? `${local.candidateType}@${local.ip || local.address}:${local.port}` : '?'} ⇄ ${remote ? `${remote.candidateType}@${remote.ip || remote.address}:${remote.port}` : '?'}`;
          els.candPair.textContent = desc;
        } else {
          els.candPair.textContent = '-';
        }
      });
    } catch {}
  }

  async function waitForIceGatheringComplete(peer) {
    if (peer.iceGatheringState === 'complete') return;
    await new Promise(resolve => {
      function check() {
        if (peer.iceGatheringState === 'complete') {
          peer.removeEventListener('icegatheringstatechange', check);
          resolve();
        }
      }
      peer.addEventListener('icegatheringstatechange', check);
    });
  }

  function attachDataChannelHandlers() {
    if (!dc) return;
    dc.addEventListener('open', () => {
      els.dcStatus.textContent = 'open';
      els.btnSend.disabled = false;
    });
    dc.addEventListener('close', () => {
      els.dcStatus.textContent = 'closed';
      els.btnSend.disabled = true;
    });
    dc.addEventListener('message', (ev) => {
      appendMessage('peer', String(ev.data));
    });
  }

  function enableButtonsForRole() {
    const role = getSelectedRole();
    els.btnCreateOffer.disabled = role !== 'initiator';
    els.btnCreateAnswer.disabled = role !== 'responder';
  }

  els.roleRadios.forEach(r => r.addEventListener('change', enableButtonsForRole));
  enableButtonsForRole();

  els.btnCreateOffer.addEventListener('click', async () => {
    const role = getSelectedRole();
    if (role !== 'initiator') return;

    const peer = createPeerConnection();
    dc = peer.createDataChannel('chat', { ordered: true });
    attachDataChannelHandlers();

    const offer = await peer.createOffer({ offerToReceiveAudio: false, offerToReceiveVideo: false });
    await peer.setLocalDescription(offer);
    await waitForIceGatheringComplete(peer);
    const sdp = peer.localDescription;
    els.localBlob.value = btoa(unescape(encodeURIComponent(JSON.stringify(sdp))));
  });

  els.btnCreateAnswer.addEventListener('click', async () => {
    const role = getSelectedRole();
    if (role !== 'responder') return;
    const peer = createPeerConnection();

    const remoteStr = els.remoteBlob.value.trim();
    if (!remoteStr) {
      alert('Paste the initiator\'s offer into the Peer blob field first.');
      return;
    }
    let offer;
    try {
      offer = JSON.parse(decodeURIComponent(escape(atob(remoteStr))));
    } catch (e) {
      alert('Invalid offer blob.');
      return;
    }
    await peer.setRemoteDescription(offer);

    const answer = await peer.createAnswer();
    await peer.setLocalDescription(answer);
    await waitForIceGatheringComplete(peer);
    els.localBlob.value = btoa(unescape(encodeURIComponent(JSON.stringify(peer.localDescription))));
  });

  els.btnSetRemote.addEventListener('click', async () => {
    const peer = createPeerConnection();
    const remoteStr = els.remoteBlob.value.trim();
    if (!remoteStr) { alert('Paste a blob into the Peer blob field.'); return; }
    let remoteDesc;
    try {
      remoteDesc = JSON.parse(decodeURIComponent(escape(atob(remoteStr))));
    } catch (e) {
      alert('Invalid blob.');
      return;
    }
    await peer.setRemoteDescription(remoteDesc);
  });

  els.btnCopyLocal.addEventListener('click', async () => {
    if (!els.localBlob.value) return;
    try {
      await navigator.clipboard.writeText(els.localBlob.value);
      els.btnCopyLocal.textContent = 'Copied!';
      setTimeout(() => { els.btnCopyLocal.textContent = 'Copy'; }, 1200);
    } catch {}
  });

  els.btnSend.addEventListener('click', () => {
    if (!dc || dc.readyState !== 'open') return;
    const text = els.chatInput.value;
    if (!text) return;
    dc.send(text);
    appendMessage('me', text);
    els.chatInput.value = '';
  });

  els.btnReset.addEventListener('click', () => {
    if (dc) { try { dc.close(); } catch {} }
    if (pc) { try { pc.close(); } catch {} }
    pc = null; dc = null;
    els.localBlob.value = '';
    els.remoteBlob.value = '';
    els.btnSend.disabled = true;
    els.messages.textContent = '';
    logStatus(els.iceStatus, '-');
    logStatus(els.connStatus, '-');
    logStatus(els.dcStatus, '-');
    logStatus(els.candPair, '-');
  });
})();


