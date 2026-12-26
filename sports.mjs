// Normalized public football snapshots; no betting, payment or odds data.
export const SOURCE="API-Football (API-Sports)";
export const INTERVAL_MS=20*60*1000;
export const MAX_AGE_MS=60*60*1000;
const labels={NS:["scheduled","Agendada"],TBD:["unknown","Horário a confirmar"],"1H":["playing","1º tempo"],HT:["playing","Intervalo"],"2H":["playing","2º tempo"],ET:["playing","Prorrogação"],BT:["playing","Intervalo"],P:["playing","Pênaltis"],LIVE:["playing","Em andamento"],FT:["finished","Encerrada"],AET:["finished","Após prorrogação"],PEN:["finished","Após pênaltis"],PST:["cancelled","Adiada"],CANC:["cancelled","Cancelada"],ABD:["cancelled","Abandonada"],AWD:["cancelled","Resultado administrativo"],WO:["cancelled","W.O."],SUSP:["unknown","Suspensa"],INT:["unknown","Interrompida"]};
const clean=(value,max=120)=>typeof value==="string"?value.trim().slice(0,max):"";
const int=(v)=>Number.isInteger(v)&&v>=0&&v<=100?v:null;
export function normalizeFixture(item){
 const id=item?.fixture?.id,goals=item?.goals,date=item?.fixture?.date;
 if(!Number.isSafeInteger(id)||id<=0||!Number.isFinite(Date.parse(date)))return null;
 const home=clean(item.teams?.home?.name),away=clean(item.teams?.away?.name),league=clean(item.league?.name),country=clean(item.league?.country);
 if(!home||!away||!league)return null;
 const code=clean(item.fixture.status?.short,12),[status,label]=labels[code]||["unknown","Status indisponível"];
 return {id:"api-"+id,home,away,league,country,kickoff:new Date(date).toISOString(),status,statusLabel:label,elapsed:status==="playing"?int(item.fixture.status?.elapsed):null,homeScore:status==="scheduled"?null:int(goals?.home),awayScore:status==="scheduled"?null:int(goals?.away)};
}
export function normalizeFixtures(payload){
 if(!payload||!Array.isArray(payload.response)||Object.keys(payload.errors||{}).length)throw Error("Resposta do provedor indisponível");
 const map=new Map();
 for(const item of payload.response){const g=normalizeFixture(item);if(g&&!map.has(g.id))map.set(g.id,g);}
 return {games:[...map.values()].sort((a,b)=>Date.parse(a.kickoff)-Date.parse(b.kickoff)).slice(0,1000),limited:map.size>1000};
}
export function scorePrediction(prediction,game){
 if(!game||game.status!=="finished"||!Number.isInteger(game.homeScore)||!Number.isInteger(game.awayScore))return null;
 if(prediction.home===game.homeScore&&prediction.away===game.awayScore)return 3;
 return Math.sign(prediction.home-prediction.away)===Math.sign(game.homeScore-game.awayScore)?1:0;
}
export function visibleFixture(game,now=Date.now()){
 return !!game&&(game.status==="playing"||(game.status==="scheduled"&&Date.parse(game.kickoff)>now));
}
export function displayFixtures(games,now=Date.now()){
 return games.filter(g=>visibleFixture(g,now)).sort((a,b)=>Number(b.status==="playing")-Number(a.status==="playing")||Date.parse(a.kickoff)-Date.parse(b.kickoff));
}
export function teamBadge(name){
 const words=String(name).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase().match(/[A-Z0-9]+/g)||[];
 const useful=words.filter(x=>!["FC","CF","SC","AC","CA","CD","EC","AS","RC","AFC","CLUBE","CLUB","DE","DA","DO","E","FK"].includes(x));
 const list=useful.length?useful:words;const letters=(list.length===1?list[0].slice(0,3):list.map(x=>x[0]).slice(0,3).join(""))||"FC";
 let hash=0;for(const x of words.join(" "))hash=(Math.imul(hash,31)+x.charCodeAt(0))>>>0;
 return {letters,color:hash%8,shape:Math.floor(hash/8)%3};
}
export function eligible(game,state,now=Date.now()){
 if(!game||game.status!=="scheduled"||Date.parse(game.kickoff)<=now)return false;
 if(state.mode==="demo")return true;
 return state.mode==="live-data"&&!state.error&&Number.isFinite(Date.parse(state.updatedAt))&&now-Date.parse(state.updatedAt)<=MAX_AGE_MS;
}
export function localDay(date){
 const p=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(date);
 const get=t=>p.find(x=>x.type===t).value;
 return get("year")+"-"+get("month")+"-"+get("day");
}
export function demo(now=Date.now()){
 const future=h=>new Date(now+h*3600000).toISOString();
 const day=localDay(new Date(now)), base={league:"Liga Demonstrativa",country:"Fictícia",demo:true,elapsed:null};
 return {mode:"demo",source:"Exemplos fictícios — não são jogos reais",date:day,updatedAt:null,error:false,games:[
 {...base,id:"demo-1",home:"Atlético Aurora",away:"União Horizonte",kickoff:future(3),status:"scheduled",statusLabel:"Exemplo agendado",homeScore:null,awayScore:null},
 {...base,id:"demo-2",home:"Real Estelar",away:"Esportivo Vale",kickoff:future(6),status:"scheduled",statusLabel:"Exemplo agendado",homeScore:null,awayScore:null},
 {...base,id:"demo-3",home:"Clube Oceano",away:"Ferroviário Solar",kickoff:future(9),status:"scheduled",statusLabel:"Exemplo agendado",homeScore:null,awayScore:null},
 {...base,id:"demo-4",home:"Norte FC",away:"Monte Verde",kickoff:future(-3),status:"finished",statusLabel:"Exemplo encerrado",homeScore:2,awayScore:1}
 ],results:[]};
}
export function validSnapshot(raw){
 if(!raw||!["live-data","unavailable","demo"].includes(raw.mode)||!Array.isArray(raw.games)||!Array.isArray(raw.results||[]))return false;
 if(raw.games.length>1000||(raw.results||[]).length>4000)return false;
 if(raw.mode==="demo")return true;
 const valid=g=>g&&typeof g.id==="string"&&/^(?:api|fd)-[1-9][0-9]*$/.test(g.id)&&typeof g.home==="string"&&typeof g.away==="string"&&typeof g.league==="string"&&typeof g.statusLabel==="string"&&["scheduled","playing","finished","cancelled","unknown"].includes(g.status)&&Number.isFinite(Date.parse(g.kickoff))&&(g.homeScore==null||int(g.homeScore)!==null)&&(g.awayScore==null||int(g.awayScore)!==null)&&(!g.odds||([g.odds.home,g.odds.draw,g.odds.away].every(x=>Number.isFinite(x)&&x>=1&&x<=100)&&["classificacao","estimativa-neutra"].includes(g.odds.basis)));
 return [...raw.games,...(raw.results||[])].every(valid)&&(raw.updatedAt==null||Number.isFinite(Date.parse(raw.updatedAt)));
}
