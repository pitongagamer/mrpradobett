import {test} from 'node:test';import assert from 'node:assert/strict';
import {normalizeFD,normalizeStandings,illustrativeOdds,fetchDay,COMPETITIONS} from './football-data.mjs';
import {validSnapshot,eligible} from './sports.mjs';
import {refreshIfDue,onRequestGet} from './functions/api/football.js';
import {DatabaseSync} from 'node:sqlite';import fs from 'node:fs';
const now=Date.parse("2026-12-26T21:00:00-03:00"),fixture=(id,date,status="TIMED",code="PL",score={home:null,away:null})=>({id,utcDate:date,status,area:{name:"England"},competition:{code,name:"Liga Teste"},homeTeam:{id:1,name:"Alpha"},awayTeam:{id:2,name:"Beta"},score:{fullTime:score,penalties:{home:5,away:4}},ignored:{secret:"not returned"}});
const scheduled=fixture(1,"2026-12-27T02:00:00Z"),yesterday=fixture(2,"2026-12-26T02:00:00Z","FINISHED","PL",{home:2,away:1}),tomorrow=fixture(3,"2026-12-27T09:00:00Z");
const standings={standings:[{type:"TOTAL",group:"Matchday",table:[{team:{id:1},playedGames:12,points:30,goalDifference:17},{team:{id:2},playedGames:12,points:11,goalDifference:-10}]}]};
test('validates competition, status, timezone and no protected logos',()=>{assert.equal(normalizeFD(scheduled).id,"fd-1");assert.equal(normalizeFD(scheduled).status,"scheduled");assert.equal(normalizeFD({...scheduled,competition:{code:"XXX",name:"Other"}}),null);assert.equal(normalizeFD(yesterday).homeScore,2);assert(!('ignored' in normalizeFD(scheduled)));});
test('illustrative odds only, standings and conservative fallback',()=>{const g=normalizeFD(scheduled),rated=illustrativeOdds(g,normalizeStandings(standings)),fallback=illustrativeOdds(g,{});assert.equal(rated.basis,"classificacao");assert(rated.home<rated.away);assert.equal(fallback.basis,"estimativa-neutra");assert([rated.home,rated.draw,rated.away].every(n=>n>1&&n<100));assert.deepEqual(normalizeStandings({...standings,standings:[{...standings.standings[0],group:"A"}]}),{});});
test('matches API request, São Paulo day boundary, archived score, no keys or ignored assets',async()=>{let calls=[];const f=async(u,o)=>{calls.push(u.pathname);assert.equal(u.hostname,"api.football-data.org");assert.equal(o.headers["X-Auth-Token"],"mock-only");assert(!u.href.includes("mock-only"));if(u.pathname.endsWith("/matches")){assert.equal(u.searchParams.get("competitions"),COMPETITIONS.join(","));return Response.json({matches:[scheduled,scheduled,yesterday,tomorrow]});}return Response.json(standings);};
const snap=await fetchDay({token:"mock-only",now,fetcher:f});assert.equal(snap.games.length,2);assert.equal(snap.games[0].id,"fd-1");assert.equal(snap.games[0].odds.basis,"classificacao");assert.equal(snap.results[0].id,"fd-2");assert.equal(calls.length,2);assert(validSnapshot(snap));assert(eligible(snap.games[0],snap,now));assert(!JSON.stringify(snap).includes("mock-only"));assert(!('homeId' in snap.games[0]));
calls=[];await fetchDay({token:"mock-only",now:now+15*60000,previous:snap,fetcher:f});assert.equal(calls.length,1);});
test('D1 atomic lease, one upstream request across concurrent visitors, failed snapshot preserved',async()=>{const sql=new DatabaseSync(':memory:');sql.exec(fs.readFileSync('migrations/0001_sports_cache.sql','utf8'));const db={prepare(query){let args=[];return{bind(...a){args=a;return this;},async first(){return sql.prepare(query).get(...args);},async run(){return {meta:{changes:Number(sql.prepare(query).run(...args).changes)}}}}}};let calls=0;
const f=async(u)=>{if(u.pathname.endsWith('/matches')){calls++;return Response.json({matches:[scheduled]});}return Response.json(standings);};await Promise.all([refreshIfDue(db,'test',now,f),refreshIfDue(db,'test',now,f)]);assert.equal(calls,1);
let row=sql.prepare("SELECT value FROM sports_cache").get();const before=JSON.parse(row.value);assert.equal(before.games.length,1);assert.equal(await refreshIfDue(db,'test',now+1000,f).then(x=>x.games.length),1);assert.equal(calls,1);
await refreshIfDue(db,'test',now+15*60000,async()=>new Response("upstream offline",{status:503}));row=sql.prepare("SELECT value FROM sports_cache").get();const after=JSON.parse(row.value);assert.equal(after.error,true);assert.equal(after.updatedAt,before.updatedAt);assert(!eligible(after.games[0],after,now+15*60000));const res=await onRequestGet({env:{SPORTS_DB:db,FOOTBALL_DATA_TOKEN:"test"},waitUntil:()=>{}});const out=await res.json();assert(!('tables' in out));assert(!JSON.stringify(out).includes('"test"'));sql.close();});

test('only current and upcoming seven-day fixtures; previous-day live crosses midnight; final results retained',async()=>{
 const t=Date.parse('2026-12-27T00:10:00-03:00');
 const f=(id,date,status,score)=>fixture(id,date,status,"PL",score);
 const raw=[
  f(21,'2026-12-27T02:00:00Z','IN_PLAY',{home:1,away:0}),
  f(22,'2026-12-27T02:05:00Z','PAUSED',{home:0,away:0}),
  f(23,'2026-12-27T02:00:00Z','FINISHED',{home:2,away:1}),
  f(24,'2026-12-27T02:00:00Z','TIMED'),
  f(25,'2026-12-27T23:00:00Z','TIMED'),
  f(26,'2027-01-02T23:00:00Z','TIMED'),
  f(27,'2027-01-03T23:00:00Z','TIMED'),
  f(28,'2026-12-28T23:00:00Z','CANCELLED'),
  f(29,'2026-12-28T23:00:00Z','SUSPENDED')
 ];
 raw[0].minute=61;
 const snap=await fetchDay({token:'mock-only',now:t,fetcher:async u=>u.pathname.endsWith('/matches')?Response.json({matches:raw}):Response.json(standings)});
 assert.deepEqual(snap.games.map(x=>x.id),['fd-21','fd-22','fd-25','fd-26']);
 assert.equal(snap.games[0].homeScore,1);assert.equal(snap.games[0].elapsed,61);
 assert.equal(snap.games[1].statusLabel,'Intervalo');assert(!eligible(snap.games[0],snap,t));
 assert(snap.results.some(x=>x.id==='fd-23'&&x.homeScore===2));assert(snap.results.some(x=>x.id==='fd-28'));
 assert(!snap.games.some(x=>['finished','cancelled','unknown'].includes(x.status)));
 assert(validSnapshot(snap));
});
