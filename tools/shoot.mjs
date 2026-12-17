// Usage: node tools/shoot.mjs page.html out-prefix [--w=1440,390] [--full] [--click=css] [--reduced] [--y=px] [--hash=id]
import {chromium} from 'playwright-core';import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';
const [file,out,...r]=process.argv.slice(2);const o=Object.fromEntries(r.map(a=>{const m=a.replace(/^--/,'').split(/=(.*)/s);return [m[0],m[1]??true]}));
const root=process.env.LOCALAPPDATA+'/ms-playwright/chromium-1255/';const d=fs.readdirSync(root).find(x=>x.startsWith('chrome-win'));
const b=await chromium.launch({executablePath:root+d+'/chrome.exe'});fs.mkdirSync(path.dirname(path.resolve(out)),{recursive:true});
for(const w of String(o.w||'1440,390').split(',').map(Number)){
 const c=await b.newContext({viewport:{width:w,height:w<700?844:900},reducedMotion:o.reduced?'reduce':'no-preference'});const p=await c.newPage();
 p.on('console',m=>m.type()==='error'&&console.log(`[${w}] console error:`,m.text()));p.on('pageerror',e=>console.log(`[${w}] page error:`,e.message));p.on('requestfailed',q=>console.log(`[${w}] failed:`,q.url()));
 await p.goto(pathToFileURL(path.resolve(file)).href+(o.hash?'#'+o.hash:''),{waitUntil:'load'});await p.waitForTimeout(900);
 if(o.full){const H=await p.evaluate(()=>document.documentElement.scrollHeight);for(let y=0;y<H;y+=500){await p.evaluate(y=>scrollTo({top:y,behavior:'instant'}),y);await p.waitForTimeout(90)}await p.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await p.waitForTimeout(300)}
 if(o.y){await p.evaluate(y=>scrollTo({top:y,behavior:'instant'}),+o.y);await p.waitForTimeout(500)}
 if(o.click){await p.click(o.click,{timeout:4000}).catch(e=>console.log('click failed:',e.message.split('\n')[0]));await p.waitForTimeout(700)}
 const m=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,h:document.documentElement.scrollHeight}));
 const f=`${out}-${w}.png`;await p.screenshot({path:f,fullPage:!!o.full});console.log(f,`page height ${m.h}px`,m.sw>m.cw?`HORIZONTAL OVERFLOW ${m.sw}>${m.cw}`:'no overflow');await c.close();
}
await b.close();
