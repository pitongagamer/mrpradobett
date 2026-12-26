import {SOURCE,INTERVAL_MS,localDay,normalizeFixtures} from "./sports.mjs";
const KEY="football:snapshot";
function previousDay(date){ return localDay(new Date(date.valueOf()-86400000));}
function localHour(date){return Number(new Intl.DateTimeFormat("en-US",{timeZone:"America/Sao_Paulo",hour:"2-digit",hourCycle:"h23"}).format(date));}
function archive(old,updates,now){
 const index=new Map();
 for(const g of [...(old.results||[]),...(old.games||[]),...updates]) if(g?.status==="finished"||g?.status==="cancelled"){
  const t=Date.parse(g.kickoff);if(Number.isFinite(t)&&now-t<=14*86400000)index.set(g.id,g);
 }
 return [...index.values()].sort((a,b)=>Date.parse(b.kickoff)-Date.parse(a.kickoff)).slice(0,4000);
}
export async function refreshSnapshot(env,scheduledTime=Date.now(),fetcher=fetch){
 if(!env.SPORTS_KV||!env.API_FOOTBALL_KEY) return {configured:false};
 const before=await env.SPORTS_KV.get(KEY,{type:"json"})||{};
 const slot=Math.floor(scheduledTime/INTERVAL_MS);
 if(Number.isInteger(before.lastSlot)&&before.lastSlot>=slot)return {skipped:true};
 const now=new Date(scheduledTime),today=localDay(now);
 // Reconcile matches from yesterday once per hour in the early morning.
 // One provider request per slot (72/day nominal), not one per visitor.
 const forYesterday=now.getUTCMinutes()===0&&localHour(now)<4&&before.date===today;
 const queryDate=forYesterday?previousDay(now):today;
 const base={mode:"live-data",source:SOURCE,date:before.date||today,updatedAt:before.updatedAt||null,intervalMinutes:20,games:before.games||[],results:before.results||[],lastSlot:slot,lastAttempt:new Date().toISOString(),error:false,limited:!!before.limited};
 try{
  const url=new URL("https://v3.football.api-sports.io/fixtures");url.searchParams.set("date",queryDate);url.searchParams.set("timezone","America/Sao_Paulo");
  const response=await fetcher(url,{headers:{"x-apisports-key":env.API_FOOTBALL_KEY,accept:"application/json"},signal:AbortSignal.timeout(15000),redirect:"error"});
  if(!response.ok)throw Error("Fonte indisponível");
  const normalized=normalizeFixtures(await response.json());
  const finished=archive(base,normalized.games,scheduledTime);
  const result={...base,results:finished};
  if(!forYesterday)Object.assign(result,{date:today,games:normalized.games,updatedAt:new Date().toISOString(),limited:normalized.limited});
  // Yesterday refresh doesn't falsely update the current day's timestamp.
  await env.SPORTS_KV.put(KEY,JSON.stringify(result));return {ok:true,count:normalized.games.length,scope:forYesterday?"yesterday":"today"};
 }catch{
  const result={...base,error:true};
  if(!result.updatedAt)result.mode="unavailable";
  await env.SPORTS_KV.put(KEY,JSON.stringify(result));return {ok:false,error:"Fonte indisponível; último snapshot preservado"};
 }
}
export default {async scheduled(controller,env,ctx){ctx.waitUntil(refreshSnapshot(env,controller.scheduledTime));},async fetch(){return new Response("Scheduled data collector. No public refresh endpoint.",{status:404});}};
