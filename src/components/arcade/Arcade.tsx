import { CartesGame, ChessGame, LoupsGame, PokerGame } from './Table'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import * as api from '../../lib/api'
import { hue, nameOf, useArcade, type GameProps } from '../../lib/arcade'
import { subscribe } from '../../lib/events'
import { AlignGame, BatailleGame, DamesGame, OthelloGame } from './Boards'
import { ChaineGame, FrappeGame, MastermindGame, MemoryGame, NombreGame, PenduGame, PfcGame, QuizGame } from './Rounds'
import { BlackjackGame, DessinGame, UndercoverGame } from './Party'
import SoloPlay from './SoloPlay'
import { SOLO_ALL } from './solo'
import { DailyBanner } from '../Social'

type Card = { id: string; name: string; desc: string; cat: string; min: number; max: number; variants?: { id: string; name: string }[]; solo?: boolean; kind?: '2d' | '3d' }

const initials = (n: string) => n.replace(/[^\p{L}\p{N} ]/gu, '').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?'

export default function Arcade({ channelId, channelName, meId, onClose }: { channelId: string; channelName?: string; meId: string; onClose: () => void }) {
  const channel = { id: channelId, name: channelName ?? '' }
  const me = { id: meId }
  const { session, skew } = useArcade(channel.id)
  const [games, setGames] = useState<api.ArcadeGame[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const listeners = useRef(new Set<(d: Record<string, unknown>) => void>())

  useEffect(() => { void api.arcadeGames().then((r) => setGames(r.games)).catch(() => setErr('Impossible de charger la liste des jeux.')) }, [])
  useEffect(() => subscribe((t, d) => { if (t === 'arcade_fx' && d.channelId === channel.id) listeners.current.forEach((fn) => fn(d)) }), [channel.id])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !(e.target as HTMLElement)?.closest?.('input,textarea')) onClose() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  const flash = useCallback((m: string) => { setErr(m); window.setTimeout(() => setErr((c) => (c === m ? null : c)), 4000) }, [])
  const guard = useCallback(async (f: () => Promise<unknown>) => { setBusy(true); try { await f() } catch (e) { flash(e instanceof Error ? e.message : 'Erreur') } finally { setBusy(false) } }, [flash])

  const act = useCallback(async (a: Record<string, unknown>) => {
    if (!session) return
    try { await api.arcadeAct(session.id, a) } catch (e) { flash(e instanceof Error ? e.message : 'Erreur') }
  }, [session, flash])
  const fx = useCallback((fn: (d: Record<string, unknown>) => void) => { listeners.current.add(fn); return () => { listeners.current.delete(fn) } }, [])

  const body = (
    <div className="overlay ar-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="ar-modal" role="dialog" aria-label="Salle de jeux">
        <header className="ar-top">
          <h2>Salle de jeux {channel.name && <small>#{channel.name}</small>}</h2>
          <button className="ghost" onClick={onClose}>Fermer</button>
        </header>
        {err && <div className="banner ar-err" onClick={() => setErr(null)}>{err}</div>}
        {session
          ? <SessionView s={session} me={me.id} act={act} skew={skew} fx={fx} busy={busy} run={(w) => guard(() => api.arcadeDo(session.id, w))} />
          : <Hub games={games} busy={busy} onCreate={(game, variant, diff) => guard(() => api.arcadeCreate(channel.id, game, variant, diff))} />}
      </div>
    </div>
  )
  return createPortal(body, document.body)
}

// ---------------------------------------------------------------- menu des jeux
function Hub({ games, onCreate, busy }: { games: api.ArcadeGame[]; onCreate: (game: string, variant?: string, diff?: string) => void; busy: boolean }) {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('Tous')
  const [sel, setSel] = useState<Card | null>(null)
  const [variant, setVariant] = useState('')
  const [diff, setDiff] = useState('normal')
  const [lb, setLb] = useState<api.ArcadeRank[] | null>(null)
  const [showLb, setShowLb] = useState(false)
  useEffect(() => { if (showLb) void api.arcadeLeaderboard().then(setLb).catch(() => setLb([])) }, [showLb])

  const cards: Card[] = useMemo(() => [
    ...games.map((g) => ({ id: g.id, name: g.name, desc: g.desc, cat: g.cat, min: g.min, max: g.max, variants: g.variants })),
    ...SOLO_ALL.map((g) => ({ id: 'solo:' + g.id, name: g.name, desc: g.desc, cat: g.kind === '3d' ? 'Jeux 3D' : 'Arcade', min: 1, max: 20, solo: true, kind: g.kind })),
  ], [games])
  const cats = useMemo(() => ['Tous', ...Array.from(new Set(cards.map((c) => c.cat)))], [cards])
  const shown = cards.filter((c) => (cat === 'Tous' || c.cat === cat) && (!q.trim() || (c.name + ' ' + c.desc).toLowerCase().includes(q.trim().toLowerCase())))
  const variantsTotal = games.reduce((n, g) => n + (g.variants?.length ?? 1), 0) + SOLO_ALL.length * 3
  const open = (c: Card) => { setSel(c); setVariant(c.variants?.[0]?.id ?? '') }

  return (
    <div className="ar-hub">
      <div className="ar-hub-bar">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher un jeu" aria-label="Chercher un jeu" />
        <div className="ar-cats">{cats.map((c) => <button key={c} className={'ar-cat' + (c === cat ? ' on' : '')} onClick={() => setCat(c)}>{c}</button>)}<button className={'ar-cat' + (showLb ? ' on' : '')} onClick={() => setShowLb((v) => !v)}>🏆 Classement général</button></div>
      </div>
      {showLb && (
        <div className="ar-glb">
          {!lb && <p className="muted" style={{ margin: 0 }}>Chargement…</p>}
          {lb && !lb.length && <p className="muted" style={{ margin: 0 }}>Aucune partie à plusieurs terminée pour l&apos;instant : joue pour apparaître ici.</p>}
          {lb && lb.length > 0 && (
            <table>
              <thead><tr><th>#</th><th>Joueur</th><th>Victoires</th><th>Parties</th><th>Meilleur jeu</th></tr></thead>
              <tbody>{lb.map((r, i) => {
                const best = Object.entries(r.byGame).sort((a, b) => b[1].w - a[1].w)[0]
                const nm = best ? games.find((g) => g.id === best[0])?.name ?? best[0] : '–'
                return <tr key={r.userId}><td>{i + 1}</td><td>{r.name}</td><td>{r.wins}</td><td>{r.played}</td><td>{best && best[1].w ? `${nm} (${best[1].w})` : '–'}</td></tr>
              })}</tbody>
            </table>
          )}
        </div>
      )}
      <DailyBanner busy={busy} onPlay={(g) => onCreate(g, g.slice(5), 'normal')} />
      <p className="ar-count">{cards.length} jeux, plus de {variantsTotal} variantes (thèmes, tailles et niveaux). Les parties se lancent pour tout le salon.</p>
      <div className="ar-grid">
        {shown.map((c) => (
          <button key={c.id} className={'ar-card-game' + (sel?.id === c.id ? ' on' : '')} onClick={() => open(c)}>
            <span className="ar-tile" style={{ background: `linear-gradient(135deg, hsl(${hue(c.id)} 70% 48%), hsl(${(hue(c.id) + 50) % 360} 70% 36%))` }}>{initials(c.name)}</span>
            <b>{c.name}</b>
            <small>{c.cat} · {c.solo ? 'défi à plusieurs' : c.min === c.max ? `${c.min} joueurs` : `${c.min} à ${c.max} joueurs`}</small>
          </button>
        ))}
        {!shown.length && <div className="ar-note">Aucun jeu ne correspond.</div>}
      </div>
      {sel && (
        <div className="ar-sheet">
          <div>
            <h3>{sel.name}</h3>
            <p>{sel.desc}</p>
            {sel.variants && (
              <label>Variante
                <select value={variant} onChange={(e) => setVariant(e.target.value)}>{sel.variants.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>
              </label>
            )}
            {sel.solo && (
              <label>Difficulté
                <select value={diff} onChange={(e) => setDiff(e.target.value)}><option value="facile">Facile</option><option value="normal">Normal</option><option value="difficile">Difficile</option></select>
              </label>
            )}
          </div>
          <div className="ar-row">
            <button className="ghost" onClick={() => setSel(null)}>Annuler</button>
            <button disabled={busy} onClick={() => onCreate(sel.id, variant || undefined, sel.solo ? diff : undefined)}>Créer la partie</button>
          </div>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- partie en cours
export function SessionView({ s, me, act, skew, fx, run, busy }: GameProps & { run: (w: 'join' | 'leave' | 'start' | 'close') => void; busy: boolean }) {
  const inGame = s.players.some((p) => p.id === me && !p.left)
  const isHost = s.host === me
  const live = s.players.filter((p) => !p.left).length
  const gp: GameProps = { s, me, act, skew, fx }
  const ranking = useMemo(() => [...s.players].sort((a, b) => b.score - a.score), [s.players])
  const solo = s.game.startsWith('solo:')

  let game: JSX.Element | null = null
  if (s.phase !== 'lobby') {
    if (solo) game = <SoloPlay {...gp} />
    else {
      switch (s.game) {
        case 'align': game = <AlignGame {...gp} />; break
        case 'othello': game = <OthelloGame {...gp} />; break
        case 'dames': game = <DamesGame {...gp} />; break
        case 'bataille': game = <BatailleGame {...gp} />; break
        case 'quiz': game = <QuizGame {...gp} />; break
        case 'pendu': game = <PenduGame {...gp} />; break
        case 'memory': game = <MemoryGame {...gp} />; break
        case 'pfc': game = <PfcGame {...gp} />; break
        case 'nombre': game = <NombreGame {...gp} />; break
        case 'chaine': game = <ChaineGame {...gp} />; break
        case 'frappe': game = <FrappeGame {...gp} />; break
        case 'mastermind': game = <MastermindGame {...gp} />; break
        case 'dessin': game = <DessinGame {...gp} />; break
        case 'undercover': game = <UndercoverGame {...gp} />; break
        case 'blackjack': game = <BlackjackGame {...gp} />; break
        case 'chess': game = <ChessGame {...gp} />; break
        case 'cartes': game = <CartesGame {...gp} />; break
        case 'poker': game = <PokerGame {...gp} />; break
        case 'loups': game = <LoupsGame {...gp} />; break
        default: game = <div className="ar-note warn">Ce jeu n’existe pas dans cette version de l’application.</div>
      }
    }
  }

  return (
    <div className="ar-session">
      <div className="ar-sbar">
        <div><h3>{s.name}</h3><span className={'ar-chip ' + (s.phase === 'play' ? 'ok' : '')}>{s.phase === 'lobby' ? 'En attente' : s.phase === 'play' ? 'En cours' : 'Terminée'}</span></div>
        <div className="ar-row">
          {s.phase === 'lobby' && (inGame ? <button className="ghost" disabled={busy} onClick={() => run('leave')}>Quitter</button> : <button disabled={busy || live >= s.max} onClick={() => run('join')}>Rejoindre</button>)}
          {s.phase === 'lobby' && isHost && <button disabled={busy || live < s.min} onClick={() => run('start')}>{solo ? 'Lancer le défi' : 'Démarrer'}</button>}
          {s.phase === 'play' && !inGame && s.lateJoin && <button disabled={busy} onClick={() => run('join')}>Rejoindre le défi</button>}
          {s.phase === 'play' && inGame && !solo && <button className="ghost" disabled={busy} onClick={() => run('leave')}>Abandonner</button>}
          {s.phase === 'over' && isHost && <button disabled={busy} onClick={() => run('start')}>Rejouer</button>}
          {(isHost || s.phase === 'over') && <button className="ghost" disabled={busy} onClick={() => run('close')}>{s.phase === 'over' ? 'Retour aux jeux' : 'Terminer'}</button>}
        </div>
      </div>

      <div className="ar-players">
        {s.players.map((p) => (
          <span key={p.id} className={'ar-player' + (p.left ? ' left' : '') + (p.id === me ? ' me' : '')}>{p.name}{p.id === s.host ? ' (lanceur)' : ''}{s.phase !== 'lobby' && !solo ? ` · ${p.score}` : ''}</span>
        ))}
      </div>

      {s.phase === 'lobby' && (
        <div className="ar-lobby">
          <p>{live} joueur{live > 1 ? 's' : ''} dans la partie ({s.min === s.max ? s.min : `${s.min} à ${s.max}`} possibles). {live < s.min ? `Il en faut au moins ${s.min} pour démarrer.` : isHost ? 'Tu peux démarrer quand tout le monde est prêt.' : 'Le lanceur démarre quand tout le monde est prêt.'}</p>
          <p className="ar-note">Les autres membres du salon voient la partie et peuvent la rejoindre depuis le bouton « Jeux » du salon.</p>
        </div>
      )}

      {s.phase === 'over' && (
        <div className="ar-over">
          <h3>{s.winners.length === 0 ? 'Pas de vainqueur' : s.winners.length === 1 ? `${nameOf(s, s.winners[0])} gagne` : `Victoire de ${s.winners.map((w) => nameOf(s, w)).join(', ')}`}</h3>
          {s.msg && <p>{s.msg}</p>}
          {ranking.length > 1 && <div className="ar-rank">{ranking.map((p, i) => <div key={p.id}><span>{i + 1}</span><b>{p.name}</b><em>{p.score}</em></div>)}</div>}
        </div>
      )}
      {s.phase !== 'lobby' && s.msg && s.phase === 'play' && <div className="ar-note">{s.msg}</div>}
      {game}
    </div>
  )
}
