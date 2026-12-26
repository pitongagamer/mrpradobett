import {localDay,eligible} from './sports.mjs';
export const START=1000, REWARD=200, MAX_STAKE=500, MAX_LEGS=8,MAX_MULT=1000;
const DAY=86400000, COOKIE='__Host-mrp_session';
const goodChoice=new Set(['home','draw','away']);
const enc=new TextEncoder();
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const random=()=>hex(crypto.getRandomValues(new Uint8Array(16)));
const hash=async v=>hex(await crypto.subtle.digest('SHA-256',enc.encode(v)));
// A private per-deployment pepper and unique account ID protect weak human-chosen secrets.
const PASSWORD_ROUNDS=20000; // bounded for Workers Free CPU; per-account and per-IP throttling also enforced
const validPassword=v=>typeof v==='string'&&/^[!-~]{6,8}$/.test(v)&&/[a-z]/i.test(v)&&/[0-9]/.test(v);
const commonPassword=v=>/^(?:abc123|abc12345|123abc|1234abcd|abcd1234|senha123|senha1|qwerty1|qwerty12|password1|admin123|prado123|123456a|a1234567)$/i.test(v);
async function passwordHash(secret,id,password){
 const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const peppered=await crypto.subtle.sign('HMAC',key,enc.encode('password-v1|'+id+'|'+password));
 const material=await crypto.subtle.importKey('raw',peppered,'PBKDF2',false,['deriveBits']);
 const derived=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode('mrp-pw1|'+id),iterations:PASSWORD_ROUNDS},material,256);
 return 'p1:'+hex(derived);
}
const safeJSON=v=>{try{return JSON.parse(v)}catch{return null}};
const eq=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let x=0;for(let i=0;i<a.length;i++)x|=a.charCodeAt(i)^b.charCodeAt(i);return x===0};
const playerFields='id,nickname,balance,net_score,wins,settled,created_at,last_reward_day';
const gameFields=['id','home','away','league','kickoff','status','homeScore','awayScore','odds'];
const err=(message,status=400)=>Object.assign(Error(message),{status});
const query=(db,s,...args)=>db.prepare(s).bind(...args);
export function roundedMultiplier(legs){return Math.round(legs.reduce((a,b)=>a*b.odd,1)*100)/100}
export function resolveTicket(legs,snapshot,now,due){
 const map=new Map([...(snapshot?.results||[]),...(snapshot?.games||[])].map(g=>[g.id,g]));
 const next=[];let lost=false,unresolved=false,won=0;
 for(const leg of legs){const g=map.get(leg.gameId);let result=leg.result;
  if(!['won','lost','void'].includes(result)){
   if(g?.status==='cancelled')result='void';
   else if(g?.status==='finished'&&Number.isInteger(g.homeScore)&&Number.isInteger(g.awayScore)){
    const actual=g.homeScore>g.awayScore?'home':g.homeScore<g.awayScore?'away':'draw';result=actual===leg.choice?'won':'lost';
   }else if(now-due>14*DAY)result='void';else result='pending';
  }
  if(result==='lost')lost=true;else if(result==='pending')unresolved=true;else if(result==='won')won++;
  next.push({...leg,result});
 }
 if(lost)return {status:'lost',legs:next,multiplier:0};
 if(unresolved)return {status:'pending',legs:next,multiplier:0};
 if(!won)return {status:'void',legs:next,multiplier:1};
 return {status:'won',legs:next,multiplier:roundedMultiplier(next.filter(x=>x.result==='won'))};
}
export function buildTicket(snapshot,selections,stake,now){
 if(!snapshot||snapshot.mode!=='live-data'||snapshot.error||!snapshot.updatedAt||now-Date.parse(snapshot.updatedAt)>45*60000)throw err('Aguarde a atualização das partidas.');
 if(!Number.isInteger(stake)||stake<1||stake>MAX_STAKE)throw err('Use de P$ 1 a P$ 500 fictícios.');
 if(!Array.isArray(selections)||!selections.length||selections.length>MAX_LEGS)throw err('Selecione de 1 a 8 jogos diferentes.');
 const seen=new Set(),games=new Map(snapshot.games.map(g=>[g.id,g]));
 const legs=selections.map(s=>{
  if(!s||!goodChoice.has(s.choice)||typeof s.gameId!=='string'||seen.has(s.gameId))throw err('Uma escolha por partida.');
  seen.add(s.gameId);const g=games.get(s.gameId);if(!eligible(g,snapshot,now)||!g.odds)throw err('Uma das partidas não está mais disponível.');
  const odd=g.odds[s.choice];if(!Number.isFinite(odd)||odd<1||odd>100||s.odd!==odd)throw err('As estimativas mudaram. Atualize e confirme novamente.',409);
  return {gameId:g.id,home:g.home,away:g.away,league:g.league,kickoff:g.kickoff,choice:s.choice,odd,result:'pending'};
 });
 const multiplier=roundedMultiplier(legs);if(!Number.isFinite(multiplier)||multiplier>MAX_MULT)throw err('Multiplicador máximo de simulação: 1.000.');
 return {legs,multiplier,due:Math.max(...legs.map(x=>Date.parse(x.kickoff)))};
}
async function currentSnapshot(db){const row=await query(db,'SELECT value FROM sports_cache WHERE key=?','football-data').first();return safeJSON(row?.value);}
async function expireAndLimit(db,request,type,now,secret,nickname){
 const ip=request.headers.get('CF-Connecting-IP')||'local';
 // Store a keyed pseudonymous bucket, never the IP address itself.
 const bucket=await hash(secret+'|'+type+'|'+ip+'|'+Math.floor(now/900000));
 const row=await query(db,'INSERT INTO arena_auth_limits(bucket,attempts,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts',bucket,now+1800000).first();
 if((row?.attempts||0)>(type==='register'?4:12))throw err('Muitas tentativas. Aguarde 15 minutos.',429);
 if(type==='login'){
  const key=await hash(secret+'|login-account|'+nickname.toLowerCase()+'|'+Math.floor(now/900000));
  const accountLimit=await query(db,'INSERT INTO arena_auth_limits(bucket,attempts,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts',key,now+1800000).first();
  if((accountLimit?.attempts||0)>8)throw err('Muitas tentativas. Aguarde 15 minutos.',429);
 }
}
async function getPlayer(db,request,now){
 const cookie=(request.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='));
 const token=cookie?.slice(COOKIE.length+1);if(!token||!/^([a-f0-9]{32})$/.test(token))return null;
 const row=await query(db,'SELECT '+playerFields.split(',').map(x=>'p.'+x).join(',')+' FROM arena_sessions s JOIN arena_players p ON p.id=s.player_id WHERE s.token_hash=? AND s.expires_at>?',await hash(token),now).first();
 return row||null;
}
async function session(db,id,now){
 const token=random();await query(db,'INSERT INTO arena_sessions(token_hash,player_id,expires_at) VALUES(?,?,?)',await hash(token),id,now+7*DAY).run();
 return COOKIE+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=604800';
}
const clearCookie=COOKIE+'=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0';
function publicPlayer(p,now){return p?{nickname:p.nickname,balance:p.balance,netScore:p.net_score,wins:p.wins,settled:p.settled,rewardAvailable:p.balance===0&&p.last_reward_day!==localDay(new Date(now))}:null;}
function publicTicket(t){return {id:t.id,selections:safeJSON(t.selections)||[],stake:t.stake,multiplier:t.multiplier,status:t.status,payout:t.payout,createdAt:t.created_at,settledAt:t.settled_at};}
async function settle(db,snapshot,now,playerId=null){
 if(!snapshot||snapshot.mode!=='live-data'||snapshot.error||!snapshot.updatedAt||now-Date.parse(snapshot.updatedAt)>60*60000)return;
 // Only settle from server results; never from claims supplied by a visitor.
 const rows=await query(db,'SELECT id,player_id,selections,stake,due_at FROM arena_tickets WHERE status=\'pending\' AND next_check<=? AND due_at<=? '+(playerId?'AND player_id=? ':'')+'ORDER BY next_check LIMIT 8',now,now,...(playerId?[playerId]:[])).all();
 for(const t of rows.results||[]){const legs=safeJSON(t.selections);if(!Array.isArray(legs))continue;const result=resolveTicket(legs,snapshot,now,t.due_at);
  if(result.status==='pending'){await query(db,'UPDATE arena_tickets SET selections=?,next_check=? WHERE id=? AND status=\'pending\'',JSON.stringify(result.legs),now+15*60000,t.id).run();continue;}
  const payout=result.status==='lost'?0:result.status==='void'?t.stake:Math.min(100000,Math.floor(t.stake*result.multiplier));
  const token=random();
  await db.batch([
   query(db,'UPDATE arena_tickets SET status=?,selections=?,payout=?,settled_at=?,settle_token=? WHERE id=? AND status=\'pending\'',result.status,JSON.stringify(result.legs),payout,now,token,t.id),
   query(db,'UPDATE arena_players SET balance=MIN(1000000000,balance+?),net_score=net_score+?,wins=wins+?,settled=settled+1 WHERE id=? AND EXISTS(SELECT 1 FROM arena_tickets WHERE id=? AND settle_token=?)',payout,payout-t.stake,result.status==='won'?1:0,t.player_id,t.id,token)
  ]);
 }
}
const reply=(body,status=200,cookie)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...(cookie?{'Set-Cookie':cookie}:{})}});
async function loadDashboard(db,player,now){
 const ranking=await query(db,'SELECT nickname,net_score,wins,settled FROM arena_players WHERE settled>0 ORDER BY net_score DESC,wins DESC,created_at ASC LIMIT 50').all();
 const tickets=player?await query(db,'SELECT id,selections,stake,multiplier,status,payout,created_at,settled_at FROM arena_tickets WHERE player_id=? ORDER BY created_at DESC LIMIT 100',player.id).all():{results:[]};
 return {player:publicPlayer(player,now),ranking:(ranking.results||[]).map((p,i)=>({rank:i+1,nickname:p.nickname,netScore:p.net_score,wins:p.wins,settled:p.settled})),tickets:(tickets.results||[]).map(publicTicket)};
}
export async function handlePlay(context,now=Date.now()){
 const {request,env}=context, db=env.SPORTS_DB;
 if(!db||!env.ARENA_AUTH_SECRET)return reply({error:'Área de contas sendo configurada.'},503);
 try{
  if(request.method==='GET'){
   let p=await getPlayer(db,request,now);const snapshot=await currentSnapshot(db);
   await settle(db,snapshot,now,p?.id||null);if(p)p=await query(db,'SELECT '+playerFields+' FROM arena_players WHERE id=?',p.id).first();
   return reply(await loadDashboard(db,p,now));
  }
  if(request.method!=='POST')return reply({error:'Método indisponível.'},405);
  if(request.headers.get('Origin')!==new URL(request.url).origin)throw err('Origem inválida.',403);
  if(!request.headers.get('Content-Type')?.includes('application/json'))throw err('Formato inválido.',415);
  const raw=await request.text();if(raw.length>16000)throw err('Solicitação muito grande.',413);
  const data=safeJSON(raw);if(!data||typeof data.action!=='string')throw err('Solicitação inválida.');
  if(['register','login'].includes(data.action)){
   const nickname=String(data.nickname||'').trim();if(!/^[A-Za-z0-9_.-]{3,24}$/.test(nickname))throw err('Apelido: 3 a 24 letras, números, ponto, hífen ou sublinhado.');
   await expireAndLimit(db,request,data.action,now,env.ARENA_AUTH_SECRET,nickname);
   if(data.action==='register'){
    if(data.accept!==true)throw err('Confirme que os Pradocoins são gratuitos e sem valor real.');
    const password=data.accessCode;if(!validPassword(password))throw err('Escolha uma senha de 6 a 8 caracteres, com letra e número, sem espaços.');if(commonPassword(password)||password.toLowerCase()===nickname.toLowerCase())throw err('Escolha uma senha menos previsível, diferente do apelido.');const id=random(),access=await passwordHash(env.ARENA_AUTH_SECRET,id,password);
    try{await query(db,'INSERT INTO arena_players(id,nickname,access_hash,balance,created_at) VALUES(?,?,?,?,?)',id,nickname,access,START,now).run()}catch{throw err('Apelido indisponível.',409)}
    return reply({player:{nickname,balance:START,netScore:0,wins:0,settled:0,rewardAvailable:false}},201,await session(db,id,now));
   }
   const code=typeof data.accessCode==='string'?data.accessCode:'',p=await query(db,'SELECT id,access_hash FROM arena_players WHERE nickname=? COLLATE NOCASE',nickname).first();
   let verified=false;
   if(validPassword(code)){
    // Derive even for nonexistent/legacy accounts to limit username timing leaks.
    const expected=await passwordHash(env.ARENA_AUTH_SECRET,p?.id||'00000000000000000000000000000000',code);
    verified=!!p&&eq(p.access_hash,expected);
   }else if(/^[a-f0-9]{32}$/i.test(code)){
    // Preserve earlier 128-bit generated access codes without rewriting users.
    verified=!!p&&eq(p.access_hash,await hash(env.ARENA_AUTH_SECRET+'|'+p.id+'|'+code.toLowerCase()));
   }
   if(!verified)throw err('Apelido ou senha incorreta.',401);
   return reply({ok:true},200,await session(db,p.id,now));
  }
  const player=await getPlayer(db,request,now);if(!player)throw err('Entre em sua conta para continuar.',401);
  if(data.action==='logout'){
   const token=(request.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);
   if(token)await query(db,'DELETE FROM arena_sessions WHERE token_hash=?',await hash(token)).run();
   return reply({ok:true},200,clearCookie);
  }
  if(data.action==='ticket'){
   const nonce=String(data.nonce||'');if(!/^[a-zA-Z0-9-]{16,64}$/.test(nonce))throw err('Identificador inválido.');
   const prior=await query(db,'SELECT id FROM arena_tickets WHERE player_id=? AND nonce=?',player.id,nonce).first();
   if(prior)return reply({ok:true,id:prior.id,duplicate:true});
   const snap=await currentSnapshot(db),{legs,multiplier,due}=buildTicket(snap,data.selections,data.stake,now);
   const id=random(),stake=data.stake;
   try{const r=await db.batch([
    query(db,'INSERT INTO arena_tickets(id,player_id,nonce,selections,stake,multiplier,created_at,due_at,next_check) SELECT ?,?,?,?,?,?,?,?,? FROM arena_players WHERE id=? AND balance>=?',id,player.id,nonce,JSON.stringify(legs),stake,multiplier,now,due,due,player.id,stake),
    query(db,'UPDATE arena_players SET balance=balance-? WHERE id=? AND EXISTS(SELECT 1 FROM arena_tickets WHERE id=?)',stake,player.id,id)
   ]);if(!r[0]?.meta?.changes)throw err('Saldo fictício insuficiente.',409);}
   catch(e){if(e.status)throw e;const duplicate=await query(db,'SELECT id FROM arena_tickets WHERE player_id=? AND nonce=?',player.id,nonce).first();if(duplicate)return reply({ok:true,id:duplicate.id,duplicate:true});throw e;}
   return reply({ok:true,id},201);
  }
  const day=localDay(new Date(now));
  if(data.action==='ad-start'){
   if(player.balance!==0||player.last_reward_day===day)throw err('Recuperação disponível uma vez por dia, apenas com saldo zerado.',409);
   const id=random(),ready=now+15000,expires=now+5*60000;
   await query(db,'INSERT INTO arena_rewards(id,player_id,reward_day,ready_at,expires_at) VALUES(?,?,?,?,?) ON CONFLICT(player_id,reward_day) DO UPDATE SET id=excluded.id,ready_at=excluded.ready_at,expires_at=excluded.expires_at WHERE arena_rewards.claimed=0',id,player.id,day,ready,expires).run();
   return reply({id,readyAt:ready,credits:REWARD});
  }
  if(data.action==='ad-claim'){
   if(typeof data.id!=='string'||!(/^[a-f0-9]{32}$/.test(data.id)))throw err('Anúncio inválido.');
   const token=random();const r=await db.batch([
    query(db,'UPDATE arena_rewards SET claimed=1,claim_token=? WHERE id=? AND player_id=? AND reward_day=? AND claimed=0 AND ready_at<=? AND expires_at>? AND EXISTS(SELECT 1 FROM arena_players WHERE id=? AND balance=0 AND (last_reward_day IS NULL OR last_reward_day<>?))',token,data.id,player.id,day,now,now,player.id,day),
    query(db,'UPDATE arena_players SET balance=balance+?,last_reward_day=? WHERE id=? AND EXISTS(SELECT 1 FROM arena_rewards WHERE id=? AND claim_token=?)',REWARD,day,player.id,data.id,token)
   ]);if(!r[0]?.meta?.changes)throw err('Aguarde o anúncio terminar ou volte amanhã.',409);return reply({ok:true,credits:REWARD});
  }
  throw err('Ação não reconhecida.');
 }catch(e){return reply({error:e.status?e.message:'Não foi possível concluir. Tente novamente.'},e.status||500)}
}
