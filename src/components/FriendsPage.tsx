import { useCallback, useEffect, useState } from 'react'
import { askConfirm } from '../lib/dialog'
import * as api from '../lib/api'
import { subscribe } from '../lib/events'
import Avatar from './Avatar'
import Icon from './Icon'
import { fxClass, styleOf, statusLabel } from '../lib/nameStyle'

type Tab = 'all' | 'pending' | 'add' | 'blocked'
const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Erreur')

export default function FriendsPage({ onOpenDm }: { onOpenDm: (userId: string) => void }) {
  const [tab, setTab] = useState<Tab>('all')
  const [data, setData] = useState<api.Friends>({ friends: [], incoming: [], outgoing: [], blocked: [] })
  const [name, setName] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const load = useCallback(async () => {
    try { setData(await api.getFriends()) } catch (e) { setMsg({ ok: false, text: errMsg(e) }) }
  }, [])
  useEffect(() => {
    void load()
    const t = setInterval(() => void load(), 15000)
    const off = subscribe((type) => { if (type === 'social' || type === 'refresh') void load() })
    return () => { clearInterval(t); off() }
  }, [load])

  async function run(fn: () => Promise<unknown>, ok?: string) {
    try { await fn(); setMsg(ok ? { ok: true, text: ok } : null) } catch (e) { setMsg({ ok: false, text: errMsg(e) }) }
    await load()
  }

  const Row = ({ u, children }: { u: api.User; children: React.ReactNode }) => (
    <div className="friend-row">
      <Avatar url={u.avatar_url} name={u.username} status={u.status} size={36} frame={u.frame} />
      <div className="grow">
        <div className={'ellipsis ' + (fxClass(u.name_fx) ?? '')} style={styleOf(u)}>{api.displayName(u)}</div>
        <div className="muted ellipsis">{u.custom_status ? `${u.custom_status.emoji} ${u.custom_status.text}` : statusLabel(u.status)}</div>
      </div>
      <div className="acts">{children}</div>
    </div>
  )

  const online = data.friends.filter((f) => f.status !== 'offline')
  return (
    <div className="chat-wrap">
      <div className="chat-head">
        <Icon name="users" size={22} /><span>Amis</span>
        <div className="tabs" style={{ margin: '0 0 0 12px' }}>
          {([['all', 'Tous'], ['pending', `En attente${data.incoming.length ? ` (${data.incoming.length})` : ''}`], ['blocked', 'Bloqués'], ['add', 'Ajouter']] as [Tab, string][]).map(([id, l]) => (
            <button key={id} className={'small ' + (tab === id ? '' : 'ghost')} onClick={() => { setTab(id); setMsg(null) }}>{l}</button>
          ))}
        </div>
      </div>
      {msg && <div className={msg.ok ? 'toast' : 'banner'} style={{ position: 'static' }} onClick={() => setMsg(null)}>{msg.text}</div>}
      <div className="friends">
        {tab === 'add' && (
          <form onSubmit={(e) => { e.preventDefault(); const n = name.trim(); if (n) void run(async () => { await api.addFriend(n); setName('') }, `Demande envoyée à ${n}`) }}>
            <h2>Ajouter un ami</h2>
            <p className="muted">Tape son pseudo exact (les majuscules n&apos;ont pas d&apos;importance).</p>
            <div className="row"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Pseudo" maxLength={40} /><button disabled={!name.trim()}>Envoyer</button></div>
          </form>
        )}
        {tab === 'all' && (
          <>
            <div className="section-title" style={{ marginTop: 0 }}><span>Amis — {data.friends.length} (en ligne : {online.length})</span></div>
            {data.friends.length === 0 && <p className="muted">Pas encore d&apos;ami. Va dans « Ajouter » ou clique sur un membre d&apos;un serveur.</p>}
            {[...data.friends].sort((a, b) => Number(a.status === 'offline') - Number(b.status === 'offline') || a.username.localeCompare(b.username)).map((u) => (
              <Row key={u.id} u={u}>
                <button className="iconbtn" title="Envoyer un message" onClick={() => onOpenDm(u.id)}><Icon name="message" size={20} /></button>
                <button className="iconbtn" title="Retirer des amis" onClick={() => { void (async () => { if ((await askConfirm(`Retirer ${u.username} de tes amis ?`))) void run(() => api.removeFriend(u.id)) })()}}><Icon name="x" size={20} /></button>
                <button className="iconbtn" title="Bloquer" onClick={() => { void (async () => { if ((await askConfirm(`Bloquer ${u.username} ?`))) void run(() => api.blockUser(u.id)) })()}}><Icon name="block" size={20} /></button>
              </Row>
            ))}
          </>
        )}
        {tab === 'pending' && (
          <>
            <div className="section-title" style={{ marginTop: 0 }}><span>Reçues — {data.incoming.length}</span></div>
            {data.incoming.map((u) => (
              <Row key={u.id} u={u}>
                <button className="small" onClick={() => void run(() => api.acceptFriend(u.id))}>Accepter</button>
                <button className="small ghost" onClick={() => void run(() => api.removeFriend(u.id))}>Refuser</button>
              </Row>
            ))}
            <div className="section-title"><span>Envoyées — {data.outgoing.length}</span></div>
            {data.outgoing.map((u) => (
              <Row key={u.id} u={u}><button className="small ghost" onClick={() => void run(() => api.removeFriend(u.id))}>Annuler</button></Row>
            ))}
            {data.incoming.length + data.outgoing.length === 0 && <p className="muted">Aucune demande en attente.</p>}
          </>
        )}
        {tab === 'blocked' && (
          <>
            {data.blocked.length === 0 && <p className="muted">Tu n&apos;as bloqué personne.</p>}
            {data.blocked.map((u) => <Row key={u.id} u={u}><button className="small ghost" onClick={() => void run(() => api.unblockUser(u.id))}>Débloquer</button></Row>)}
          </>
        )}
      </div>
    </div>
  )
}
