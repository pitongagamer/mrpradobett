const response=(body,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"public,max-age=30,s-maxage=60","X-Content-Type-Options":"nosniff"}});
export async function onRequestGet({env}){
 if(!env.SPORTS_KV)return response({mode:"demo",source:"Fonte ainda não configurada",games:[],results:[]});
 try{
  const snap=await env.SPORTS_KV.get("football:snapshot",{type:"json"});
  if(!snap)return response({mode:"unavailable",source:"API-Football (API-Sports)",updatedAt:null,error:true,games:[],results:[]});
  // Only public normalized fields. No credentials or raw upstream response.
  const {mode,source,date,updatedAt,intervalMinutes,games,results,error,limited}=snap;
  return response({mode,source,date,updatedAt,intervalMinutes,games,results,error,limited});
 }catch{return response({mode:"unavailable",source:"API-Football (API-Sports)",updatedAt:null,error:true,games:[],results:[]},503);}
}
