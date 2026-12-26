
const {chromium}=require("playwright"),assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{}),args:["--no-sandbox","--disable-dev-shm-usage"]});
 const root=process.env.TEST_URL||"http://127.0.0.1:4195/";
 for(const [w,h,mobile] of [[390,844,true],[1280,800,false]]){
 const page=await browser.newPage({viewport:{width:w,height:h},hasTouch:mobile,isMobile:mobile});
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.goto(root);await page.getByText("MODO DEMONSTRAÇÃO • CLUBES FICTÍCIOS").waitFor();assert.equal(await page.locator(".game-card").count(),4);
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.getByRole("button",{name:"Dar palpite gratuito"}).first().click();
 await page.locator("#home-score").fill("2");await page.locator("#away-score").fill("1");
 await page.getByRole("button",{name:"Salvar palpite gratuito"}).click();
 await page.getByRole("button",{name:/Editar palpite/}).waitFor();
 await page.getByRole("button",{name:"Simular resultados de demonstração"}).click();
 const nav=mobile?page.locator(".mobile-nav"):page.locator(".sidebar");
 await nav.locator('[data-view="predictions"]').click();await page.getByText("Demonstração — 3 pontos de teste (separados)").waitFor();
 assert.equal(await page.locator("#score-total").textContent(),"0");
 await nav.locator('[data-view="games"]').click();
 if(process.env.SCREENSHOT_DIR)await page.screenshot({path:process.env.SCREENSHOT_DIR+"/mrprado-"+w+".png",fullPage:true});
 assert.deepEqual(errors,[]);await page.close();}
 // Real connector with fictitious test payload, never call an external provider.
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 let snapshot={mode:"live-data",source:"API-Football (API-Sports)",updatedAt:new Date().toISOString(),error:false,intervalMinutes:20,games:[{id:"api-123",home:"Clube Teste",away:"Time Teste",league:"Liga Mock",country:"Brasil",status:"scheduled",statusLabel:"Agendada",kickoff:new Date(Date.now()+3600000).toISOString(),homeScore:null,awayScore:null}],results:[]};
 await page.route("**/api/football",r=>r.fulfill({json:snapshot}));
 await page.goto(root);await page.getByText("PLACARES ATUALIZADOS A CADA 20 MIN (PLANO GRÁTIS)").waitFor();
 await page.getByRole("button",{name:"Dar palpite gratuito"}).click();await page.locator("#home-score").fill("3");await page.locator("#away-score").fill("2");await page.getByRole("button",{name:"Salvar palpite gratuito"}).click();await page.getByRole("button",{name:/Editar palpite/}).waitFor();
 snapshot.games[0]={...snapshot.games[0],status:"finished",statusLabel:"Encerrada",homeScore:3,awayScore:2};
 await page.reload();await page.waitForFunction(()=>document.querySelector("#score-total").textContent==="3");
 snapshot.games[0]={...snapshot.games[0],status:"scheduled",statusLabel:"Agendada",homeScore:null,awayScore:null};snapshot.updatedAt=new Date(Date.now()-7200000).toISOString();
 await page.reload();await page.getByText("FONTE COM ATRASO • PALPITES BLOQUEADOS").waitFor();assert(await page.locator(".game-card button").isDisabled());
 assert.equal(await page.locator("#score-total").textContent(),"3");
 console.log("PASS 390x844 and desktop demo, source labels, no overflow, free prediction scoring isolated, mock real connector result +3, stale blocked");
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});