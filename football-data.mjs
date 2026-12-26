// Football-Data.org integration. No provider odds, crests, raw data or keys leave the server.
import {localDay,visibleFixture} from "./sports.mjs";
export const FD_SOURCE="Football-Data.org";
export const REFRESH_MS=15*60*1000;
export const COMPETITIONS=Object.freeze(["BSA","CL","PL","PD","BL1","FL1","SA","PPL","DED","ELC","WC","EC"]);
const labels={SCHEDULED:["scheduled","Agendada"],TIMED:["scheduled","Agendada"],IN_PLAY:["playing","Em andamento"],PAUSED:["playing","Intervalo"],FINISHED:["finished","Encerrada"],POSTPONED:["cancelled","Adiada"],CANCELLED:["cancelled","Cancelada"],SUSPENDED:["unknown","Suspensa"],AWARDED:["cancelled","Resultado administrativo"]};
const int=v=>Number.isSafeInteger(v)&&v>=0&&v<=100?v:null;
const clean=(v,n=120)=>typeof v==="string"?v.trim().slice(0,n):"";
const clamp=(v,l,h)=>Math.min(h,Math.max(l,v));
const validId=v=>Number.isSafeInteger(v)&&v>0;
export function normalizeFD(item){
 const id=item?.id,dt=item?.utcDate,code=clean(item?.competition?.code,12);
 if(!validId(id)||!COMPETITIONS.includes(code)||!Number.isFinite(Date.parse(dt)))return null;
 const home=clean(item.homeTeam?.name),away=clean(item.awayTeam?.name),league=clean(item.competition?.name),country=clean(item.area?.name);
 if(!home||!away||!league)return null;
 const [status,statusLabel]=labels[item.status]||["unknown","Status indisponível"];
 // Full-time on Football-Data is the game score, with penalties stored separately.
 const score=item.score?.fullTime||{}, noScore=status==="scheduled"||status==="cancelled";
 return {id:"fd-"+id,home,away,league,country,kickoff:new Date(dt).toISOString(),status,statusLabel,
 elapsed:status==="playing"?int(item.minute):null,homeScore:noScore?null:int(score.home),awayScore:noScore?null:int(score.away),
 code,homeId:validId(item.homeTeam?.id)?item.homeTeam.id:null,awayId:validId(item.awayTeam?.id)?item.awayTeam.id:null};
}
export function normalizeStandings(body){
 if(!Array.isArray(body?.standings))return {};
 // Only use overall league standings; never compare teams across independent tournament groups.
 const total=body.standings.filter(s=>s?.type==="TOTAL"&&(!s.group||s.group==="Matchday")&&Array.isArray(s.table));
 if(total.length!==1)return {};
 const rows={};
 for(const t of total[0].table){if(validId(t?.team?.id)&&Number.isSafeInteger(t.playedGames)&&t.playedGames>=3&&Number.isFinite(t.points)&&Number.isFinite(t.goalDifference)){
  const p=clamp(t.points/t.playedGames,0,3),gd=clamp(t.goalDifference/t.playedGames,-3,3);
  rows[t.team.id]=Math.round((p+gd*.24)*1000)/1000;
 }}
 return rows;
}
// Educational, illustrative multipliers only; no wager, stake, payout, arbitrage or money.
// This intentionally simple model is not a calibrated prediction or a bookmaker quote.
export function illustrativeOdds(game,table){
 const h=table?.[game.homeId],a=table?.[game.awayId],has=Number.isFinite(h)&&Number.isFinite(a);
 const delta=has?clamp((h-a)*.50,-1.3,1.3):0;
 const home=Math.exp(.22+delta),draw=.81,away=Math.exp(-delta);
 const total=home+draw+away;
 const odds=n=>Math.round(total/n*100)/100;
 return {home:odds(home),draw:odds(draw),away:odds(away),basis:has?"classificacao":"estimativa-neutra"};
}
export function shiftDay(date,days){return localDay(new Date(date.valueOf()+days*86400000));}
const publicGame=g=>{const {code,homeId,awayId,...safe}=g;return safe;};
export async function fetchDay({token,previous={},now=Date.now(),fetcher=fetch}){
 const date=new Date(now),today=localDay(date);
 const headers={"X-Auth-Token":token,Accept:"application/json"};
 const read=async(path,params={})=>{const u=new URL("https://api.football-data.org/v4/"+path);for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);
  const res=await fetcher(u,{headers,signal:AbortSignal.timeout(7500),redirect:"error"});if(!res.ok)throw Error("Fonte de dados indisponível ("+res.status+")");return res.json();};
 // UTC inclusive dateFrom, exclusive dateTo. Include nearby UTC days for São Paulo midnight and previous-day results.
 const body=await read("matches",{dateFrom:shiftDay(date,-1),dateTo:shiftDay(date,8),competitions:COMPETITIONS.join(",")});
 if(!Array.isArray(body?.matches))throw Error("Resposta inválida do provedor");
 const map=new Map();for(const item of body.matches){const g=normalizeFD(item);if(g&&!map.has(g.id))map.set(g.id,g);}
 const end=shiftDay(date,6);
 const games=[...map.values()].filter(g=>g.status==="playing"||(visibleFixture(g,now)&&localDay(new Date(g.kickoff))>=today&&localDay(new Date(g.kickoff))<=end)).sort((a,b)=>Date.parse(a.kickoff)-Date.parse(b.kickoff));
 const tables={};for(const [code,t] of Object.entries(previous.ratingVersion===2?(previous.tables||{}):{}))if(COMPETITIONS.includes(code)&&t&&now-t.updatedAt<(Object.keys(t.rows||{}).length?12*3600000:REFRESH_MS))tables[code]=t;
 // Maximum five requests in one cycle: one matches list plus four stale standings.
 const codes=[...new Set(games.filter(x=>x.status==="scheduled"&&Date.parse(x.kickoff)>now).map(x=>x.code))].filter(c=>!tables[c]).slice(0,4);
 await Promise.all(codes.map(async c=>{try{const s=await read("competitions/"+c+"/standings");tables[c]={updatedAt:now,rows:normalizeStandings(s)}}catch{tables[c]={updatedAt:now,rows:{}}}}));
 const oldOdds=new Map((previous.games||[]).filter(g=>g.odds).map(g=>[g.id,g.odds]));
 const normalized=games.map(g=>{
  const safe=publicGame(g);
  if(g.status==="scheduled"&&Date.parse(g.kickoff)>now)safe.odds=illustrativeOdds(g,tables[g.code]?.rows);
  else if(oldOdds.has(g.id))safe.odds=oldOdds.get(g.id);
  return safe;
 });
 const archive=new Map();
 for(const g of [...(previous.results||[]),...(previous.games||[]),...[...map.values()].map(publicGame)])if(["finished","cancelled"].includes(g.status)&&now-Date.parse(g.kickoff)<14*86400000)archive.set(g.id,g);
 return {mode:"live-data",source:FD_SOURCE,date:today,updatedAt:new Date(now).toISOString(),intervalMinutes:15,error:false,limited:normalized.length>1000,games:normalized.slice(0,1000),results:[...archive.values()].sort((a,b)=>Date.parse(b.kickoff)-Date.parse(a.kickoff)).slice(0,4000),ratingVersion:2,tables};
}
export function demoOdds(game){return illustrativeOdds(game,{});}
