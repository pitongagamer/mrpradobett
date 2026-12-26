import {FD_SOURCE,REFRESH_MS,fetchDay} from "../../football-data.mjs";
import {displayFixtures} from "../../sports.mjs";
const KEY="football-data", response=(body,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
const notReady=()=>({mode:"unavailable",source:FD_SOURCE,updatedAt:null,error:true,games:[],results:[]});
const missing=()=>({mode:"demo",source:"Fonte ainda não configurada",games:[],results:[]});
function parse(raw){try{return raw?JSON.parse(raw):null}catch{return null}}
function publicSnapshot(snapshot){if(!snapshot)return notReady();const {mode,source,date,updatedAt,intervalMinutes,games,results,error,limited}=snapshot;return {mode,source,date,updatedAt,intervalMinutes,games:displayFixtures(games||[]),results,error,limited};}
export async function refreshIfDue(db,token,now=Date.now(),fetcher=fetch){
 const row=await db.prepare("SELECT value,next_refresh FROM sports_cache WHERE key=?").bind(KEY).first();
 if(!row)throw Error("Cache não inicializado");
 const previous=parse(row.value);
 if(row.next_refresh>now)return previous;
 const lease=crypto.randomUUID();
 // Atomic shared D1 lease across all regions and visitors. Failed requests cannot retry immediately.
 const won=await db.prepare("UPDATE sports_cache SET next_refresh=?,lease_token=? WHERE key=? AND next_refresh<=?").bind(now+REFRESH_MS,lease,KEY,now).run();
 if(!won.meta?.changes)return previous;
 let result;
 try{result=await fetchDay({token,previous:previous||{},now,fetcher});}
 catch{result={...(previous||notReady()),error:true};}
 await db.prepare("UPDATE sports_cache SET value=?,lease_token=NULL WHERE key=? AND lease_token=?").bind(JSON.stringify(result),KEY,lease).run();
 return result;
}
export async function onRequestGet(context){
 const {env}=context;
 if(!env.SPORTS_DB||!env.FOOTBALL_DATA_TOKEN)return response(missing());
 try{
  const row=await env.SPORTS_DB.prepare("SELECT value,next_refresh FROM sports_cache WHERE key=?").bind(KEY).first();
  if(!row)return response(notReady(),503);
  const cached=parse(row.value);
  if(row.next_refresh<=Date.now()){
   // No visitors means no provider requests; automatic refresh on entry or periodic browser poll.
   // For cached data, return immediately; after activation first refresh can be inspected on the next poll.
   context.waitUntil(refreshIfDue(env.SPORTS_DB,env.FOOTBALL_DATA_TOKEN).catch(()=>{}));
  }
  return response(publicSnapshot(cached));
 }catch{return response(notReady(),503);}
}
