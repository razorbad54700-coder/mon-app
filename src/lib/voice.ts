// Client vocal : WebRTC en maillage (chacun envoie sa voix directement aux autres).
// Le serveur ne sert que d'intermédiaire pour la mise en relation ("signalisation").
import { useEffect, useState } from 'react'
import * as api from './api'
import { startLatencyProbe } from './latency'
import { createNoiseGate, type Gate } from './noiseGate'
import { subscribe } from './events'
import { SCREEN_PRESETS, getPrefs, setPrefs } from './prefs'
import { playBuiltin, playUi, playUrl } from './sounds'
import { setCallActive, setCallHandlers } from './background'

export type VoiceState = {
  channelId: string | null
  connecting: boolean
  participants: api.VoiceParticipant[]
  streams: Record<string, MediaStream>
  localStream: MediaStream | null
  speaking: string[]
  muted: boolean
  deafened: boolean
  camera: boolean
  screen: boolean
  localScreen: MediaStream | null
  screens: Record<string, MediaStream>
  recording: boolean
  clip: { blob: Blob; url: string } | null
  error: string | null
  streamName: string | null // nom de la fenêtre / de l'écran partagé
  screenAudio: boolean // le son du partage est-il envoyé ?
  ping: number | null // latence vers le serveur (ms)
  loss: number | null // paquets perdus (%)
  latSource: 'ws' | 'http' | null
  replay: boolean // le tampon « 30 dernières secondes » tourne
}

const initial: VoiceState = {
  channelId: null,
  connecting: false,
  participants: [],
  streams: {},
  localStream: null,
  speaking: [],
  muted: false,
  deafened: false,
  camera: false,
  screen: false,
  localScreen: null,
  screens: {},
  recording: false,
  clip: null,
  error: null,
  streamName: null,
  screenAudio: false,
  ping: null,
  loss: null,
  latSource: null,
  replay: false,
}

let state: VoiceState = initial
const listeners = new Set<() => void>()
function set(patch: Partial<VoiceState>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}
export const getVoiceState = () => state
export function subscribeVoice(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
export function useVoice(): VoiceState {
  const [s, setS] = useState(getVoiceState())
  useEffect(() => subscribeVoice(() => setS(getVoiceState())), [])
  return s
}

const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Erreur')

type Peer = {
  pc: RTCPeerConnection
  polite: boolean
  makingOffer: boolean
  ignoreOffer: boolean
  videoSender: RTCRtpSender | null
  screenSenders: RTCRtpSender[]
  pending: RTCIceCandidateInit[]
}

const peers = new Map<string, Peer>()
const audios = new Map<string, HTMLAudioElement>()
const monitors = new Map<string, () => void>()
const remote = new Map<string, Map<string, MediaStream>>() // flux reçus, par personne puis par id de flux
const screenIds = new Map<string, Set<string>>() // ids de flux qui sont des partages d'écran
let screenStream: MediaStream | null = null
let recorder: MediaRecorder | null = null
let recCtx: AudioContext | null = null
let recTimer: ReturnType<typeof setTimeout> | null = null
let recKeep = true
let local: MediaStream | null = null
let myId = ''
let joinedAt = 0
let mutedBeforeDeafen = false
let iceServers: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }]
let audioCtx: AudioContext | null = null
let pingTimer: ReturnType<typeof setInterval> | null = null
let stopProbe: (() => void) | null = null
let micGate: Gate | null = null
let probeLoss = 0
let rtcLoss: number | null = null
const rtcPrev = new Map<string, { lost: number; recv: number }>()
let nextStreamName: string | null = null

const sendSignal = (to: string, data: unknown) => {
  api.sendSignal(to, data).catch(() => {})
}
const pushState = () => {
  api
    .setVoiceState({
      muted: state.muted,
      deafened: state.deafened,
      camera: state.camera,
      screen: state.screen,
      screenStreamId: screenStream?.id ?? null,
      recording: state.recording,
    })
    .catch(() => {})
}

// ----- Détection "qui parle" -----
function stopMonitor(id: string) {
  monitors.get(id)?.()
  monitors.delete(id)
  if (state.speaking.includes(id)) set({ speaking: state.speaking.filter((x) => x !== id) })
}
function monitor(id: string, stream: MediaStream) {
  stopMonitor(id)
  if (!stream.getAudioTracks().length) return
  try {
    audioCtx = audioCtx ?? new AudioContext()
    void audioCtx.resume()
    const src = audioCtx.createMediaStreamSource(stream)
    const analyser = audioCtx.createAnalyser()
    analyser.fftSize = 512
    src.connect(analyser)
    const buf = new Uint8Array(analyser.fftSize)
    const timer = setInterval(() => {
      analyser.getByteTimeDomainData(buf)
      let max = 0
      for (const v of buf) max = Math.max(max, Math.abs(v - 128))
      const on = max > 12
      const has = state.speaking.includes(id)
      if (on && !has) set({ speaking: [...state.speaking, id] })
      else if (!on && has) set({ speaking: state.speaking.filter((x) => x !== id) })
    }, 150)
    monitors.set(id, () => {
      clearInterval(timer)
      src.disconnect()
    })
  } catch {
    /* la détection est un bonus, on ignore */
  }
}

// ----- Connexions entre joueurs -----
function playRemote(id: string, stream: MediaStream) {
  let a = audios.get(id)
  if (!a) {
    a = new Audio()
    a.autoplay = true
    audios.set(id, a)
  }
  if (a.srcObject !== stream) a.srcObject = stream
  a.muted = state.deafened
  a.volume = volFor(id)
  void a.play().catch(() => setTimeout(unlockAudio, 800))
  replayAdd(stream)
}
// Volume réel d'une personne = volume général × réglage perso (la clé peut être « id » ou « id:quelquechose »)
const volFor = (key: string) => Math.max(0, Math.min(1, (getPrefs().outputVolume / 100) * ((getPrefs().userVolumes[key.split(':')[0]] ?? 100) / 100)))
export function setUserVolume(userId: string, percent: number) {
  const v = { ...getPrefs().userVolumes }
  if (percent === 100) delete v[userId]
  else v[userId] = Math.max(0, Math.min(100, Math.round(percent)))
  setPrefs({ userVolumes: v })
  applyVolume()
}
function stopAudio(key: string) {
  const a = audios.get(key)
  if (a) {
    a.pause()
    a.srcObject = null
    audios.delete(key)
  }
}
export function applyVolume() {
  audios.forEach((a, k) => {
    a.volume = volFor(k)
  })
}

// Si le système a bloqué la lecture automatique, le premier clic / la première touche relance le son des autres.
function unlockAudio() {
  audios.forEach((a) => { if (a.srcObject && a.paused) void a.play().catch(() => undefined) })
  if (audioCtx && audioCtx.state === 'suspended') void audioCtx.resume().catch(() => undefined)
}
if (typeof window !== 'undefined') for (const g of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(g, unlockAudio, true)

// Range les flux reçus d'une personne : voix/caméra d'un côté, partage d'écran de l'autre
function reclassify(id: string) {
  const known = new Set(screenIds.get(id) ?? [])
  const live = [...(remote.get(id)?.values() ?? [])].filter((st) => st.getTracks().length > 0)
  // Le flux d'écran est annoncé par le serveur (screenStreamId), mais il peut arriver AVANT cette annonce.
  // Dans ce cas : le premier flux reçu est la voix/caméra, le suivant qui porte de la vidéo est forcément le partage.
  const unknown = live.filter((st) => !known.has(st.id))
  if (unknown.length > 1) for (const st of unknown.slice(1)) if (st.getVideoTracks().length) known.add(st.id)
  const main = live.find((st) => !known.has(st.id))
  const screen = live.find((st) => known.has(st.id))
  const streams = { ...state.streams }
  const screens = { ...state.screens }
  if (main) streams[id] = main
  else delete streams[id]
  if (screen) screens[id] = screen
  else delete screens[id]
  set({ streams, screens })
  if (main) {
    playRemote(id, main)
    if (!monitors.has(id)) monitor(id, main)
  } else stopAudio(id)
  if (screen && screen.getAudioTracks().length) playRemote(id + ':screen', screen)
  else stopAudio(id + ':screen')
}

function createPeer(id: string): Peer {
  const pc = new RTCPeerConnection({ iceServers })
  const peer: Peer = { pc, polite: myId > id, makingOffer: false, ignoreOffer: false, videoSender: null, screenSenders: [], pending: [] }
  peers.set(id, peer)

  const mic = local?.getAudioTracks()[0]
  if (mic && local) pc.addTrack(mic, local)
  else pc.addTransceiver('audio', { direction: 'recvonly' })
  const cam = local?.getVideoTracks()[0]
  if (cam && local) peer.videoSender = pc.addTrack(cam, local)
  if (screenStream) addScreenToPeer(peer)

  pc.ontrack = (e) => {
    const stream = e.streams[0] ?? new MediaStream([e.track])
    const map = remote.get(id) ?? new Map<string, MediaStream>()
    remote.set(id, map)
    if (!map.has(stream.id)) {
      map.set(stream.id, stream)
      stream.onremovetrack = () => reclassify(id)
    }
    reclassify(id)
  }
  pc.onicecandidate = (e) => {
    if (e.candidate) sendSignal(id, { candidate: e.candidate.toJSON() })
  }
  pc.onnegotiationneeded = async () => {
    try {
      peer.makingOffer = true
      await pc.setLocalDescription()
      sendSignal(id, { description: pc.localDescription })
    } catch {
      /* on réessaiera à la prochaine négociation */
    } finally {
      peer.makingOffer = false
    }
  }
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'failed') pc.restartIce()
  }
  return peer
}

function dropPeer(id: string) {
  peers.get(id)?.pc.close()
  peers.delete(id)
  const a = audios.get(id)
  if (a) {
    a.pause()
    a.srcObject = null
    audios.delete(id)
  }
  stopAudio(id + ':screen')
  stopMonitor(id)
  remote.delete(id)
  screenIds.delete(id)
  if (id in state.streams || id in state.screens) {
    const streams = { ...state.streams }
    const screens = { ...state.screens }
    delete streams[id]
    delete screens[id]
    set({ streams, screens })
  }
}

async function handleSignal(from: string, data: { description?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit }) {
  if (!state.channelId || !data) return
  const peer = peers.get(from) ?? createPeer(from)
  const pc = peer.pc
  try {
    if (data.description) {
      const d = data.description
      const collision = d.type === 'offer' && (peer.makingOffer || pc.signalingState !== 'stable')
      peer.ignoreOffer = !peer.polite && collision
      if (peer.ignoreOffer) return
      await pc.setRemoteDescription(d)
      for (const c of peer.pending.splice(0)) await pc.addIceCandidate(c).catch(() => {})
      if (d.type === 'offer') {
        await pc.setLocalDescription()
        sendSignal(from, { description: pc.localDescription })
      }
    } else if (data.candidate) {
      if (pc.remoteDescription) await pc.addIceCandidate(data.candidate).catch(() => {})
      else peer.pending.push(data.candidate)
    }
  } catch {
    /* signal obsolète : ignoré */
  }
}

// Pertes de paquets audio réellement constatées sur les liaisons WebRTC (différence entre deux relevés)
async function sampleRtcLoss() {
  let dl = 0
  let dr = 0
  let any = false
  for (const [id, p] of peers) {
    try {
      const stats = await p.pc.getStats()
      stats.forEach((r: { type: string; kind?: string; id: string; packetsLost?: number; packetsReceived?: number }) => {
        if (r.type !== 'inbound-rtp' || r.kind !== 'audio') return
        any = true
        const key = id + ':' + r.id
        const lost = r.packetsLost ?? 0
        const recv = r.packetsReceived ?? 0
        const prev = rtcPrev.get(key)
        if (prev) { dl += Math.max(0, lost - prev.lost); dr += Math.max(0, recv - prev.recv) }
        rtcPrev.set(key, { lost, recv })
      })
    } catch { /* liaison en cours de fermeture */ }
  }
  rtcLoss = any && dl + dr > 0 ? Math.round((dl / (dl + dr)) * 1000) / 10 : any ? 0 : null
  if (state.channelId) set({ loss: Math.max(probeLoss, rtcLoss ?? 0) })
}

function cleanup() {
  void setCallActive(false)
  setCallHandlers(null)
  if (pingTimer) clearInterval(pingTimer)
  pingTimer = null
  stopProbe?.()
  stopProbe = null
  rtcPrev.clear()
  probeLoss = 0
  rtcLoss = null
  for (const id of [...peers.keys()]) dropPeer(id)
  monitors.forEach((stop) => stop())
  monitors.clear()
  stopClipRecorder(false)
  stopReplay()
  screenStream?.getTracks().forEach((t) => t.stop())
  screenStream = null
  local?.getTracks().forEach((t) => t.stop())
  micGate?.stop()
  micGate = null
  local = null
  void audioCtx?.close().catch(() => {})
  audioCtx = null
}

function onParticipants(list: api.VoiceParticipant[]) {
  const prev = state.participants
  for (const p of list) {
    if (p.userId === myId) continue
    const old = prev.find((x) => x.userId === p.userId)
    if (!old && Date.now() - joinedAt > 1500) playUi('userJoin')
    else if (old && p.screen !== old.screen) playUi(p.screen ? 'streamStart' : 'streamStop')
  }
  for (const p of prev) if (p.userId !== myId && !list.some((x) => x.userId === p.userId)) playUi('userLeave')
  set({ participants: list })
  for (const p of list) {
    if (p.userId === myId || !p.screenStreamId) continue
    const known = screenIds.get(p.userId) ?? new Set<string>()
    if (!known.has(p.screenStreamId)) {
      known.add(p.screenStreamId)
      screenIds.set(p.userId, known)
    }
  }
  for (const id of peers.keys()) reclassify(id)
  if (!list.some((p) => p.userId === myId)) {
    // On n'est plus dans la liste (déconnexion côté serveur). Petite marge pour éviter un faux départ.
    if (Date.now() - joinedAt > 3000) {
      cleanup()
      set({ ...initial, error: 'Tu as été déconnecté du vocal.' })
    }
    return
  }
  for (const id of [...peers.keys()]) if (!list.some((p) => p.userId === id)) dropPeer(id)
}

subscribe((type, data) => {
  if (type === 'signal') void handleSignal(data.from, data.data)
  else if (type === 'voice' && data.channelId === state.channelId) onParticipants(data.participants)
  else if (type === 'dm_call_end' && data.dmId === state.channelId) void leaveVoice() // l'autre a raccroché / refusé : on coupe aussi chez nous
  else if (type === 'sound' && data.channelId === state.channelId && !state.deafened) {
    if (data.url) playUrl(api.absUrl(data.url) as string)
    else playBuiltin(data.soundId)
  }
})

// ----- Actions -----
export async function joinVoice(channelId: string, userId: string, joiner: (id: string) => Promise<api.VoiceParticipant[]> = api.joinVoiceChannel) {
  if (state.channelId === channelId || state.connecting) return
  if (state.channelId) await leaveVoice()
  set({ connecting: true, error: null })
  myId = userId
  local = new MediaStream()
  let micError: string | null = null
  if (!navigator.mediaDevices?.getUserMedia) {
    micError = "Le micro n'est pas disponible ici : tu peux écouter mais pas parler."
  } else {
    try {
      const pr = getPrefs()
      const audio: MediaTrackConstraints = {
        echoCancellation: pr.echoCancellation,
        noiseSuppression: pr.noiseSuppression,
        autoGainControl: pr.autoGainControl,
      }
      if (pr.micId) audio.deviceId = { ideal: pr.micId }
      const mic = await navigator.mediaDevices.getUserMedia({ audio })
      const rawTrack = mic.getAudioTracks()[0]
      let gate = pr.noiseGate ? createNoiseGate(rawTrack, () => { const q = getPrefs(); return { threshold: q.gateThreshold, auto: q.gateAuto, strong: q.noiseStrong } }) : null
      // Sécurité : si le moteur audio de la porte ne démarre pas, elle enverrait du silence → on prend le micro brut.
      if (gate && !(await gate.ready)) {
        gate.stop(true)
        gate = null
      }
      micGate = gate
      local.addTrack(gate ? gate.track : rawTrack)
    } catch {
      micError = 'Micro refusé ou introuvable : tu peux écouter mais pas parler.'
    }
  }
  try {
    iceServers = await api.getIce()
  } catch {
    /* on garde les serveurs par défaut */
  }
  try {
    const participants = await joiner(channelId)
    joinedAt = Date.now()
    mutedBeforeDeafen = false
    remote.clear()
    screenIds.clear()
    set({
      channelId, participants, connecting: false, localStream: local,
      muted: false, deafened: false, camera: false, screen: false, localScreen: null, screens: {}, recording: false, streams: {}, speaking: [], error: micError,
    })
    installKeys()
    void setCallActive(true, { withMic: local.getAudioTracks().length > 0 })
    setCallHandlers({ hangup: () => { void leaveVoice() }, mic: toggleMute })
    pttHeld = false
    applyMute()
    if (local.getAudioTracks().length) monitor(userId, local)
    for (const p of participants) if (p.userId !== userId) createPeer(p.userId)
    playUi('join')
    // Qualité de la connexion : sondes WebSocket vers le serveur + statistiques WebRTC des appels en cours
    probeLoss = 0
    rtcLoss = null
    stopProbe = startLatencyProbe((s) => {
      probeLoss = s.loss
      set({ ping: s.ms, loss: Math.max(probeLoss, rtcLoss ?? 0), latSource: s.source })
    })
    pingTimer = setInterval(() => void sampleRtcLoss(), 4000)
  } catch (e) {
    cleanup()
    set({ ...initial, error: errMsg(e) })
  }
}

export async function leaveVoice() {
  const had = state.channelId
  cleanup()
  set({ ...initial })
  if (had) playUi('leave')
  if (had) await api.leaveVoiceChannel().catch(() => {})
}

let pttHeld = false
function applyMute() {
  const ptt = getPrefs().pushToTalk
  local?.getAudioTracks().forEach((t) => {
    t.enabled = !state.muted && (!ptt || pttHeld)
  })
  audios.forEach((a) => {
    a.muted = state.deafened
  })
}

export const refreshMute = () => applyMute()

// Appuyer pour parler : la touche choisie ouvre le micro tant qu'elle est enfoncée (appli au premier plan)
let keysInstalled = false
function installKeys() {
  if (keysInstalled) return
  keysInstalled = true
  const typing = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement | null
    return Boolean(el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable)) && /^(Key|Digit|Space|Enter|Numpad)/.test(e.code)
  }
  const set1 = (down: boolean) => {
    if (pttHeld === down) return
    pttHeld = down
    if (state.channelId && getPrefs().pushToTalk) { applyMute(); pushState() }
  }
  window.addEventListener('keydown', (e) => { if (getPrefs().pushToTalk && e.code === getPrefs().pttKey && !e.repeat && !typing(e)) set1(true) })
  window.addEventListener('keyup', (e) => { if (e.code === getPrefs().pttKey) set1(false) })
  window.addEventListener('blur', () => set1(false))
}

export function toggleMute() {
  if (!state.channelId) return
  if (state.deafened) { set({ deafened: false, muted: false }); playUi('undeafen') }
  else { set({ muted: !state.muted }); playUi(state.muted ? 'mute' : 'unmute') }
  applyMute()
  pushState()
}

export function toggleDeafen() {
  if (!state.channelId) return
  if (state.deafened) {
    set({ deafened: false, muted: mutedBeforeDeafen })
    playUi('undeafen')
  } else {
    mutedBeforeDeafen = state.muted
    set({ deafened: true, muted: true })
    playUi('deafen')
  }
  applyMute()
  pushState()
}

function stopCamera() {
  const track = local?.getVideoTracks()[0]
  if (track && local) {
    track.stop()
    local.removeTrack(track)
  }
  for (const p of peers.values()) {
    if (p.videoSender) {
      try {
        p.pc.removeTrack(p.videoSender)
      } catch {
        /* déjà retirée */
      }
      p.videoSender = null
    }
  }
  set({ camera: false })
}

export async function toggleCamera() {
  if (!state.channelId || !local) return
  if (state.camera) {
    stopCamera()
    pushState()
    return
  }
  if (!navigator.mediaDevices?.getUserMedia) return set({ error: "La caméra n'est pas disponible ici." })
  try {
    const s = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 },
        ...(getPrefs().camId ? { deviceId: { ideal: getPrefs().camId } } : {}),
      },
    })
    const track = s.getVideoTracks()[0]
    track.onended = () => {
      if (state.camera) {
        stopCamera()
        pushState()
      }
    }
    local.addTrack(track)
    for (const p of peers.values()) p.videoSender = p.pc.addTrack(track, local)
    set({ camera: true, error: null })
    pushState()
  } catch {
    set({ error: 'Caméra refusée ou introuvable.' })
  }
}

// ----- Partage d'écran (ordinateur uniquement) -----
function addScreenToPeer(p: Peer) {
  if (!screenStream) return
  for (const track of screenStream.getTracks()) {
    const sender = p.pc.addTrack(track, screenStream)
    p.screenSenders.push(sender)
    if (track.kind === 'video') {
      setTimeout(() => void tuneSender(sender), 400)
      setTimeout(() => void tuneSender(sender), 3000)
    }
  }
}

// Demande au navigateur de privilégier la fluidité et d'autoriser un gros débit
async function tuneSender(sender: RTCRtpSender) {
  const preset = SCREEN_PRESETS[getPrefs().screenPreset] ?? SCREEN_PRESETS['1080p60']
  try {
    const params = sender.getParameters() as RTCRtpSendParameters & { degradationPreference?: string }
    if (!params.encodings || !params.encodings.length) params.encodings = [{}]
    params.encodings[0].maxBitrate = preset.bitrate
    params.encodings[0].maxFramerate = preset.fps
    params.degradationPreference = 'maintain-framerate'
    await sender.setParameters(params)
  } catch {
    /* pas supporté : on garde les réglages par défaut */
  }
}

export const canShareScreen = () => Boolean(navigator.mediaDevices?.getDisplayMedia)
const isDesktopApp = () => Boolean((window as unknown as { monappDesktop?: unknown }).monappDesktop)

const explain = (e: unknown) => {
  const name = e instanceof DOMException || e instanceof Error ? e.name : 'Erreur'
  const msg = e instanceof Error ? e.message : ''
  if (name === 'NotReadableError') return "Windows ou le système empêche la capture de cet écran/fenêtre. Essaie de partager l'écran entier."
  if (name === 'NotFoundError') return "Aucun écran à partager n'a été trouvé."
  if (name === 'SecurityError' || name === 'NotAllowedError') return "Le partage d'écran a été refusé par le système (autorisation d'enregistrement d'écran ?)."
  return `Partage d'écran impossible (${name}${msg ? ' : ' + msg : ''}).`
}

// Plan A : getDisplayMedia (standard). Plan B (appli Windows) : capture directe de la source choisie.
async function captureScreen(preset: (typeof SCREEN_PRESETS)[string], withAudio: boolean): Promise<MediaStream> {
  const video: MediaTrackConstraints = { width: { ideal: preset.width }, height: { ideal: preset.height }, frameRate: { ideal: preset.fps, max: preset.fps } }
  try {
    return await navigator.mediaDevices.getDisplayMedia({ video, audio: withAudio })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    const d = (window as unknown as { monappDesktop?: { lastSource: () => Promise<string | null> } }).monappDesktop
    const id = d ? await d.lastSource() : null
    if (!id) throw e
    const legacy = {
      video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: id, maxWidth: preset.width, maxHeight: preset.height, maxFrameRate: preset.fps } },
      audio: withAudio ? { mandatory: { chromeMediaSource: 'desktop' } } : false,
    }
    try {
      return await navigator.mediaDevices.getUserMedia(legacy as unknown as MediaStreamConstraints)
    } catch {
      // Dernier essai : sans le son
      return await navigator.mediaDevices.getUserMedia({ ...legacy, audio: false } as unknown as MediaStreamConstraints)
    }
  }
}

export async function startScreen() {
  if (!state.channelId || !local) return set({ error: "Rejoins d'abord le salon vocal pour partager ton écran." })
  if (state.screen) return
  if (!canShareScreen() && !isDesktopApp())
    return set({ error: "Le partage d'écran n'est pas possible depuis un téléphone (Android ne le permet pas dans une appli web). Utilise l'appli Windows ou un navigateur sur ordinateur — le téléphone peut regarder." })
  const pr = getPrefs()
  const preset = SCREEN_PRESETS[pr.screenPreset] ?? SCREEN_PRESETS['1080p60']
  try {
    const s = await captureScreen(preset, true)
    const vt = s.getVideoTracks()[0]
    if (!vt) {
      s.getTracks().forEach((t) => t.stop())
      return set({ error: "Aucune image reçue de l'écran." })
    }
    vt.contentHint = 'motion'
    vt.onended = () => stopScreen()
    screenStream = s
    const at = s.getAudioTracks()
    at.forEach((t) => { t.enabled = pr.screenAudio })
    for (const p of peers.values()) addScreenToPeer(p)
    set({ screen: true, localScreen: s, error: null, streamName: nextStreamName || (vt.label && !/^(screen|web-contents)/i.test(vt.label) ? vt.label : 'Ton écran'), screenAudio: at.length > 0 && pr.screenAudio })
    nextStreamName = null
    playUi('streamStart')
    if (pr.clipBuffer) startReplay()
    pushState()
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return
    set({ error: explain(e) })
  }
}

export function stopScreen() {
  if (!screenStream) return
  screenStream.getTracks().forEach((t) => t.stop())
  for (const p of peers.values()) {
    for (const sender of p.screenSenders) {
      try {
        p.pc.removeTrack(sender)
      } catch {
        /* déjà retiré */
      }
    }
    p.screenSenders = []
  }
  screenStream = null
  stopReplay()
  set({ screen: false, localScreen: null, streamName: null, screenAudio: false })
  playUi('streamStop')
  pushState()
}

// ----- Clips (enregistrement manuel, 60 s max) -----
export const MAX_CLIP_SECONDS = 60

function stopClipRecorder(keep: boolean) {
  if (recTimer) clearTimeout(recTimer)
  recTimer = null
  recKeep = keep
  if (recorder && recorder.state !== 'inactive') recorder.stop()
  else {
    void recCtx?.close().catch(() => {})
    recCtx = null
  }
  recorder = null
}

export function startClip() {
  if (!state.channelId || state.recording) return
  const video = screenStream?.getVideoTracks()[0] ?? local?.getVideoTracks()[0]
  if (!video) return set({ error: 'Pour faire un clip, partage ton écran ou active ta caméra.' })
  if (typeof MediaRecorder === 'undefined') return set({ error: "L'enregistrement n'est pas disponible sur cet appareil." })
  discardClip()
  try {
    recCtx = new AudioContext()
    const dest = recCtx.createMediaStreamDestination()
    const add = (s: MediaStream | null | undefined) => {
      if (s && s.getAudioTracks().length) recCtx!.createMediaStreamSource(s).connect(dest)
    }
    add(local)
    add(screenStream)
    Object.values(state.streams).forEach(add)
    const out = new MediaStream([video, ...dest.stream.getAudioTracks()])
    const mime = ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m))
    const rec = new MediaRecorder(out, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 2_500_000 })
    const chunks: Blob[] = []
    rec.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data)
    }
    rec.onstop = () => {
      void recCtx?.close().catch(() => {})
      recCtx = null
      if (recKeep && chunks.length) {
        const blob = new Blob(chunks, { type: 'video/webm' })
        set({ recording: false, clip: { blob, url: URL.createObjectURL(blob) } })
      } else set({ recording: false })
      pushState()
    }
    recKeep = true
    recorder = rec
    rec.start(1000)
    recTimer = setTimeout(() => stopClipRecorder(true), MAX_CLIP_SECONDS * 1000)
    set({ recording: true, error: null })
    pushState()
  } catch {
    stopClipRecorder(false)
    set({ error: "Impossible de démarrer l'enregistrement." })
  }
}

export const stopClip = () => stopClipRecorder(true)

export function discardClip() {
  if (state.clip) URL.revokeObjectURL(state.clip.url)
  if (state.clip) set({ clip: null })
}

// ----- Tampon de clip : les ~30 à 60 dernières secondes, sauvegardables d'un clic (ou Ctrl+Maj+K) -----
// Deux enregistreurs décalés de 30 s, chacun redémarré toutes les 60 s : à tout moment l'un des deux a entre 30 et 60 s de vidéo complète.
type ReplaySlot = { rec: MediaRecorder; chunks: Blob[]; started: number }
let replayCtx: AudioContext | null = null
let replayDest: MediaStreamAudioDestinationNode | null = null
let replayStream: MediaStream | null = null
let replayTimer: ReturnType<typeof setInterval> | null = null
let replayN = 0
const replaySlots: (ReplaySlot | null)[] = [null, null]
const replayConnected = new Set<string>()
function replayAdd(s: MediaStream | null | undefined) {
  if (!replayCtx || !replayDest || !s || !s.getAudioTracks().length || replayConnected.has(s.id)) return
  replayConnected.add(s.id)
  try { replayCtx.createMediaStreamSource(s).connect(replayDest) } catch { /* flux déjà fermé */ }
}
function replayDrop(i: number) {
  const s = replaySlots[i]
  replaySlots[i] = null
  if (!s) return
  s.rec.ondataavailable = null
  s.rec.onstop = null
  try { if (s.rec.state !== 'inactive') s.rec.stop() } catch { /* déjà arrêté */ }
}
function replayNewSlot(): ReplaySlot | null {
  if (!replayStream) return null
  try {
    const mime = ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m))
    const rec = new MediaRecorder(replayStream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 2_500_000 })
    const chunks: Blob[] = []
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }
    rec.start(1000)
    return { rec, chunks, started: Date.now() }
  } catch { return null }
}
export function startReplay() {
  if (replayTimer || typeof MediaRecorder === 'undefined') return
  const video = screenStream?.getVideoTracks()[0] ?? local?.getVideoTracks()[0]
  if (!video) return
  try {
    replayCtx = new AudioContext()
    replayDest = replayCtx.createMediaStreamDestination()
    replayAdd(local)
    replayAdd(screenStream)
    Object.values(state.streams).forEach(replayAdd)
    replayStream = new MediaStream([video, ...replayDest.stream.getAudioTracks()])
    replayN = 0
    const tick = () => { const i = replayN % 2; replayDrop(i); replaySlots[i] = replayNewSlot(); replayN++ }
    tick()
    replayTimer = setInterval(tick, 30000)
    set({ replay: true })
  } catch { stopReplay() }
}
export function stopReplay() {
  if (replayTimer) clearInterval(replayTimer)
  replayTimer = null
  replayDrop(0)
  replayDrop(1)
  void replayCtx?.close().catch(() => {})
  replayCtx = null
  replayDest = null
  replayStream = null
  replayConnected.clear()
  if (state.replay) set({ replay: false })
}
export function saveReplay() {
  const live = replaySlots.map((s, i) => ({ s, i })).filter((x): x is { s: ReplaySlot; i: number } => x.s !== null).sort((a, b) => a.s.started - b.s.started)
  if (!live.length) return set({ error: "Active « Clip des 30 dernières secondes » dans Profil → Audio / Vidéo, puis partage ton écran." })
  const { s, i } = live[0]
  if (Date.now() - s.started < 8000) return set({ error: 'Attends quelques secondes : le tampon vient de démarrer.' })
  replaySlots[i] = null
  s.rec.onstop = () => {
    if (!s.chunks.length) return
    discardClip()
    const blob = new Blob(s.chunks, { type: 'video/webm' })
    set({ clip: { blob, url: URL.createObjectURL(blob) } })
  }
  try { s.rec.stop() } catch { /* déjà arrêté */ }
}

// ----- Réglages du partage d'écran en direct -----
export const setStreamName = (n: string | null) => { nextStreamName = n }

export async function setScreenQuality(presetId: string) {
  setPrefs({ screenPreset: presetId })
  const preset = SCREEN_PRESETS[presetId]
  if (!preset || !screenStream) return
  const vt = screenStream.getVideoTracks()[0]
  try {
    await vt?.applyConstraints({ width: { ideal: preset.width }, height: { ideal: preset.height }, frameRate: { ideal: preset.fps, max: preset.fps } })
  } catch { /* la source garde sa résolution */ }
  for (const p of peers.values()) for (const sender of p.screenSenders) if (sender.track?.kind === 'video') void tuneSender(sender)
}

export function toggleScreenAudio() {
  const tracks = screenStream?.getAudioTracks() ?? []
  if (!tracks.length) return set({ error: "Aucun son n'a pu être capturé avec ce partage (essaie de partager l'écran entier ou une autre fenêtre)." })
  const on = !tracks[0].enabled
  tracks.forEach((t) => { t.enabled = on })
  set({ screenAudio: on })
}
