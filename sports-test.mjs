import {test} from "node:test";
import assert from "node:assert/strict";
import {normalizeFixture,normalizeFixtures,eligible,scorePrediction,demo,localDay} from "./sports.mjs";
import {refreshSnapshot} from "./worker.mjs";
const fixture={fixture:{id:100,date:"2026-12-28T20:00:00-03:00",status:{short:"NS"}},teams:{home:{name:"Home"},away:{name:"Away"}},league:{name:"League",country:"Brasil"},goals:{home:null,away:null}};
test("status, invalid rows, normalized only",()=>{const g=normalizeFixture(fixture);assert.equal(g.status,"scheduled");assert.equal(g.homeScore,null);assert.equal(g.id,"api-100");assert(!("odds" in g));assert.equal(normalizeFixture({}),null);assert.equal(normalizeFixtures({response:[fixture,fixture,{}]}).games.length,1);assert.throws(()=>normalizeFixtures({response:[],errors:{token:"secret"}}));});
test("prediction and free points",()=>{const g=normalizeFixture(fixture),now=Date.parse("2026-12-28T18:00:00-03:00");assert(eligible(g,{mode:"live-data",updatedAt:new Date(now).toISOString()},now));assert(!eligible(g,{mode:"live-data",updatedAt:new Date(now-7200000).toISOString()},now));assert(!eligible(g,{mode:"live-data",updatedAt:new Date(now).toISOString(),error:true},now));assert(!eligible(g,{mode:"live-data",updatedAt:new Date(now).toISOString()},Date.parse(g.kickoff)));const end={...g,status:"finished",homeScore:2,awayScore:1};assert.equal(scorePrediction({home:2,away:1},end),3);assert.equal(scorePrediction({home:1,away:0},end),1);assert.equal(scorePrediction({home:1,away:1},end),0);assert.equal(scorePrediction({home:2,away:1},g),null);const d=demo(now);assert.equal(d.mode,"demo");assert(d.games.every(g=>g.demo&&g.id.startsWith("demo-")));});
test("kinds and timezones",()=>{assert.equal(localDay(new Date("2026-12-29T01:00:00Z")),"2026-12-28");const playing=normalizeFixture({...fixture,fixture:{...fixture.fixture,status:{short:"1H",elapsed:20}},goals:{home:1,away:0}});assert.equal(playing.status,"playing");assert.equal(playing.elapsed,20);assert.equal(scorePrediction({home:1,away:0},playing),null);assert.equal(normalizeFixture({...fixture,fixture:{...fixture.fixture,status:{short:"PST"}}}).status,"cancelled");});
test("collector single request per scheduled slot and errors preserved",async()=>{let value=null,calls=0;const env={API_FOOTBALL_KEY:"mock-only",SPORTS_KV:{get:async()=>value,put:async(_,str)=>{value=JSON.parse(str);}}};
const now=Date.parse("2026-12-28T20:00:00-03:00"),fetcher=async(url,opt)=>{calls++;assert.equal(url.host,"v3.football.api-sports.io");assert.equal(url.pathname,"/fixtures");assert.equal(opt.headers["x-apisports-key"],"mock-only");return new Response(JSON.stringify({response:[fixture],errors:[]}));};
assert.equal((await refreshSnapshot(env,now,fetcher)).ok,true);assert.equal(calls,1);assert.equal(value.games.length,1);assert(!JSON.stringify(value).includes("mock-only"));let updated=value.updatedAt;
assert.equal((await refreshSnapshot(env,now+5000,fetcher)).skipped,true);assert.equal(calls,1);
assert.equal((await refreshSnapshot(env,now+1200000,async()=>new Response("bad",{status:503}))).ok,false);assert.equal(value.updatedAt,updated);assert.equal(value.error,true);assert.equal(value.games.length,1);
assert.equal((await refreshSnapshot({},now,()=>{throw Error("must not call")})).configured,false);
});

test('display filter and illustrated club badges',async()=>{
 const {displayFixtures,teamBadge}=await import('./sports.mjs');
 const time=Date.parse('2026-12-27T03:00:00Z');
 const mk=(id,status,offset)=>({id,status,kickoff:new Date(time+offset).toISOString()});
 const games=[mk('finished','finished',-60000),mk('future2','scheduled',120000),mk('overdue','scheduled',-1000),mk('live','playing',-3600000),mk('future1','scheduled',60000),mk('cancelled','cancelled',120000)];
 assert.deepEqual(displayFixtures(games,time).map(g=>g.id),['live','future1','future2']);
 assert.equal(teamBadge('Manchester United FC').letters,'MU');assert.equal(teamBadge('São Paulo FC').letters,'SP');assert.deepEqual(teamBadge('Chelsea FC'),teamBadge('Chelsea FC'));assert.notDeepEqual(teamBadge('Chelsea FC'),teamBadge('Nottingham Forest FC'));
});
