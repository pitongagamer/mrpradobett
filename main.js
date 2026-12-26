import {demo,eligible,scorePrediction,validSnapshot,MAX_AGE_MS,localDay} from "./sports.mjs";
const $=id=>document.getElementById(id),KEY="mrprado-demo-predictions-v2";
let state={mode:"unavailable",games:[],results:[],error:false},view="games",filter="all",dayFilter="today",loading=false,initial=true,selected=null,lastRefresh=0,noticeTimer;
const fmt=new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Sao_Paulo"});
function load(){
 try{const arr=JSON.parse(localStorage.getItem(KEY)||"[]");return Array.isArray(arr)?arr.filter(p=>typeof p?.id==="string"&&Number.isInteger(p.home)&&Number.isInteger(p.away)&&p.home>=0&&p.home<=20&&p.away>=0&&p.away<=20).slice(-500):[];}catch{return []}
}
let predictions=load();
function save(){try{localStorage.setItem(KEY,JSON.stringify(predictions));return true;}catch{return false;}}
function node(tag,text,className){const e=document.createElement(tag);if(text!=null)e.textContent=String(text);if(className)e.className=className;return e;}
function notify(msg){$("notice").textContent=msg;$("notice").classList.add("show");clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$("notice").classList.remove("show"),3500);}
const resultMap=()=>new Map([...(state.results||[]),...(state.games||[])].map(g=>[g.id,g]));
function initials(name){return name.split(/\s+/).filter(Boolean).map(s=>s[0]).slice(0,3).join("").toLocaleUpperCase("pt-BR");}
function settle(){
 const map=resultMap();let changed=false;
 for(const p of predictions){const game=map.get(p.id);if(!game)continue;if(game.status==="cancelled"){if(!p.cancelled||p.points!=null){p.cancelled=true;p.points=null;p.result=null;changed=true;}continue;}
 const points=scorePrediction(p,game);if(points!==null&&(p.points!==points||p.result?.[0]!==game.homeScore||p.result?.[1]!==game.awayScore||p.cancelled)){p.points=points;p.cancelled=false;p.result=[game.homeScore,game.awayScore];changed=true;}}
 if(changed)save();
}
function status(){
 const e=$("data-status");e.replaceChildren();e.className="data-status";
 if(state.mode==="demo"){e.classList.add("demo");e.append(node("strong","MODO DEMONSTRAÇÃO • CLUBES FICTÍCIOS"),node("span","A fonte real ainda não está configurada. Não há partidas ao vivo ou placares reais nesta demonstração."));}
 else if(state.mode==="unavailable"){e.classList.add("error");e.append(node("strong","DADOS REAIS INDISPONÍVEIS"),node("span","Fonte: "+(state.source||"Football-Data.org")+". Nenhuma partida fictícia será apresentada como real."));}
 else{const stale=state.error||!state.updatedAt||Date.now()-Date.parse(state.updatedAt)>MAX_AGE_MS;
 if(stale)e.classList.add("error");e.append(node("strong",stale?"FONTE COM ATRASO • PALPITES BLOQUEADOS":"JOGOS REAIS • PLACARES COM ATRASO (PLANO GRÁTIS)"),node("span","Fonte: "+state.source+" · Última atualização: "+(state.updatedAt?fmt.format(new Date(state.updatedAt))+" (Brasília)":"indisponível")+". Consulta automática a cada 15 min enquanto a arena é utilizada; o provedor pode ter atraso. Cobertura: 12 competições."));if(state.limited)e.append(node("span","Exibição limitada às primeiras 1.000 partidas do snapshot."));}
}
function card(game){
 const el=node("article",null,"game-card"),head=node("header");head.append(node("span",game.league+(game.country?" · "+game.country:""),"league"),node("span",game.statusLabel,"badge "+(state.mode==="demo"?"demo":game.status)));
 const teams=node("div",null,"teams");for(const [key,name] of [["home",game.home],["away",game.away]]){
 const team=node("div",null,"team "+key);team.append(node("span",initials(name),"crest"),node("strong",name));if(key==="away"){const has=game.homeScore!=null&&game.awayScore!=null;teams.append(node("span",has?game.homeScore+" × "+game.awayScore:"VS","versus"));}teams.append(team);}
 const kickoff=node("span",fmt.format(new Date(game.kickoff))+" · Brasília"+(game.elapsed!=null?" · "+game.elapsed+" min no último registro":""),"kickoff");
 const p=predictions.find(x=>x.id===game.id),btn=node("button",eligible(game,state)?(p?"Editar palpite "+p.home+" × "+p.away:"Dar palpite gratuito"):(p?"Meu palpite: "+p.home+" × "+p.away:"Palpite indisponível"),"primary");btn.type="button";btn.disabled=!eligible(game,state);btn.addEventListener("click",()=>open(game.id));
 el.append(head,teams,kickoff);
 if(game.odds){const odds=node("div",null,"sim-odds");odds.append(node("small","ODDS SIMULADAS • SEM VALOR MONETÁRIO","odds-caption"));const values=node("div",null,"odds-values");for(const [name,val] of [["Casa",game.odds.home],["Empate",game.odds.draw],["Fora",game.odds.away]]){const b=node("div",null,"odd");b.append(node("small",name),node("b",val.toFixed(2).replace(".",",")));values.append(b);}odds.append(values,node("small",game.odds.basis==="classificacao"?"Estimativa simples pela classificação":"Estimativa neutra (classificação indisponível)","odds-caption"));el.append(odds);}
 el.append(btn,node("small",state.mode==="demo"?"Partida fictícia. Não representa jogo real.":game.status==="scheduled"?"Palpite encerra no início da partida.":"Status da fonte, sujeito a atraso.","card-note"));return el;
}
function showGames(){
 $("simulate-demo").hidden=state.mode!=="demo";$("day-tabs").hidden=state.mode==="demo";
 const q=$("search").value.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g,""),list=$("games-list");list.replaceChildren();
 const current=Date.now(),wanted=localDay(new Date(current+(dayFilter==="tomorrow"?86400000:0)));
 const games=state.games.filter(g=>(state.mode==="demo"||localDay(new Date(g.kickoff))===wanted)&&(filter==="all"||g.status===filter)&&(!q||[g.home,g.away,g.league,g.country].join(" ").toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g,"").includes(q)));
 if(!games.length){list.append(node("p",initial?"Carregando partidas…":state.mode==="unavailable"?"Aguarde uma atualização da fonte.":"Nenhuma partida neste filtro.","empty"));return;}
 games.forEach(g=>list.append(card(g)));
}
function showPredictions(){
 settle();const all=predictions.filter(p=>!p.demo),demos=predictions.filter(p=>p.demo);
 $("score-total").textContent=all.reduce((n,p)=>n+(p.points||0),0);$("total-predictions").textContent=all.length;$("exact-predictions").textContent=all.filter(p=>p.points===3).length;$("outcome-predictions").textContent=all.filter(p=>p.points===1).length;
 const list=$("predictions-list");list.replaceChildren();
 if(!predictions.length){list.append(node("p","Você ainda não salvou palpites neste aparelho.","empty"));return;}
 for(const [group,items] of [["Partidas reais",all],["Demonstração — "+demos.reduce((n,p)=>n+(p.points||0),0)+" pontos de teste (separados)",demos]])if(items.length){list.append(node("h3",group));for(const p of [...items].reverse()){
 const row=node("div",null,"prediction-row"),label=node("div");label.append(node("strong",p.homeName+" × "+p.awayName),node("small","Seu palpite "+p.home+" × "+p.away+(Array.isArray(p.result)?" · Final "+p.result.join(" × "):"")));row.append(label,node("b",p.cancelled?"Cancelada / adiada":p.points!=null?p.points+" pontos":"Aguardando resultado"));list.append(row);}}
}
function render(){status();showGames();showPredictions();}
function switchView(name){if(!["games","predictions","rules"].includes(name))return;view=name;for(const id of ["games","predictions","rules"])$(id+"-view").hidden=id!==name;document.querySelectorAll(".nav-btn").forEach(b=>{b.classList.toggle("active",b.dataset.view===name);if(b.dataset.view===name)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");});window.scrollTo({top:0,behavior:"auto"});}
function open(id){
 const game=state.games.find(g=>g.id===id);if(!eligible(game,state)){notify("Esta partida não está disponível para novos palpites.");return;}
 const p=predictions.find(x=>x.id===id);selected=id;$("modal-title").textContent="Seu palpite";$("modal-info").textContent=game.home+" × "+game.away+(state.mode==="demo"?" • Exemplo fictício":"");$("home-label").textContent=game.home;$("away-label").textContent=game.away;$("home-score").value=p?.home??0;$("away-score").value=p?.away??0;$("modal-message").textContent="";$("prediction-modal").showModal();
}
$("prediction-form").addEventListener("submit",e=>{
 e.preventDefault();const game=state.games.find(x=>x.id===selected),home=Number($("home-score").value),away=Number($("away-score").value);if(!eligible(game,state)){$("modal-message").textContent="A partida iniciou ou os dados ficaram indisponíveis.";return;}
 if(!Number.isInteger(home)||!Number.isInteger(away)||home<0||away<0||home>20||away>20){$("modal-message").textContent="Informe placares inteiros de 0 a 20.";return;}
 const p={id:game.id,home,away,homeName:game.home,awayName:game.away,kickoff:game.kickoff,demo:state.mode==="demo",points:null};
 predictions=[...predictions.filter(x=>x.id!==game.id),p].slice(-500);if(!save())notify("Palpite salvo só nesta sessão (armazenamento indisponível).");else notify("Palpite gratuito salvo!");$("prediction-modal").close();render();
});
document.querySelector(".modal-close").addEventListener("click",()=>$("prediction-modal").close());document.querySelectorAll("[data-view]").forEach(e=>e.addEventListener("click",()=>switchView(e.dataset.view)));
document.querySelectorAll("[data-day]").forEach(b=>b.addEventListener("click",()=>{dayFilter=b.dataset.day;document.querySelectorAll("[data-day]").forEach(el=>el.setAttribute("aria-pressed",String(el===b)));showGames();}));
 document.querySelectorAll("[data-filter]").forEach(b=>b.addEventListener("click",()=>{filter=b.dataset.filter;document.querySelectorAll("[data-filter]").forEach(el=>el.setAttribute("aria-pressed",String(el===b)));showGames();}));
$("search").addEventListener("input",showGames);
$("reset-points").addEventListener("click",()=>{if(!confirm("Apagar todos os seus palpites e pontos salvos neste aparelho?"))return;predictions=[];save();render();notify("Dados locais removidos.");});
async function refresh(manual=false){
 if(loading)return;if(manual&&Date.now()-lastRefresh<30000){notify("Aguarde 30 segundos antes de atualizar novamente.");return;}lastRefresh=Date.now();loading=true;$("refresh").disabled=true;
 try{
 const res=await fetch("./api/football",{cache:"no-store",headers:{accept:"application/json"},signal:AbortSignal.timeout(10000)});
 if(!res.headers.get("content-type")?.includes("application/json"))throw Error("no connector");
 const result=await res.json();if(!validSnapshot(result))throw Error("invalid snapshot");
 if(result.mode==="demo"){if(state.mode!=="demo")state=demo();}
 else if(result.mode==="unavailable"&&state.mode==="live-data"){state={...state,error:true};}
 else state=result;
 }catch{if(state.mode==="live-data")state={...state,error:true};else if(state.mode!=="unavailable"||initial)state=demo();}
 finally{loading=false;initial=false;$("refresh").disabled=false;render();}
}
$("simulate-demo").addEventListener("click",()=>{if(state.mode!=="demo")return;const results=[[2,1],[1,1],[0,2]];state.games=state.games.map((g,i)=>g.status==="scheduled"?{...g,status:"finished",statusLabel:"Resultado simulado",homeScore:results[i%3][0],awayScore:results[i%3][1]}:g);render();notify("Resultados fictícios simulados. Pontos separados.");});
$("refresh").addEventListener("click",()=>refresh(true));render();refresh();setInterval(()=>{if(!document.hidden&&(state.mode==="unavailable"||Date.now()-lastRefresh>=120000))refresh()},30000);setInterval(()=>{if(!document.hidden){status();showGames()}},30000);
