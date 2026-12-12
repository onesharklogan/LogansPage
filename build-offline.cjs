'use strict';
// Produces a single file with all solo/AI code and artwork embedded. Server
// play still requires the normal application and same-origin WebSocket route.
const fs=require('node:fs');const path=require('node:path');const assert=require('node:assert/strict');
const root=path.join(__dirname,'public');
const read=(x)=>fs.readFileSync(path.join(root,x),'utf8');
const data=(x,mime)=>'data:'+mime+';base64,'+fs.readFileSync(path.join(root,x)).toString('base64');
const output=process.argv[2]||path.join(__dirname,'Emberwatch-Hunts-Solo.html');
let h=read('index.html'),css=read('hunt.css');
for(const font of ['fell-english.woff2','fell-english-sc.woff2'])css=css.replace('fonts/'+font,data('fonts/'+font,'font/woff2'));
h=h.replace('<link rel="stylesheet" href="./hunt.css">','<style>'+css+'</style>').replace(/<script src="\.\/[^"]+" defer><\/script>/g,'');
const images={town:data('art/town.webp','image/webp'),briar:data('art/briar.webp','image/webp'),bell:data('art/bell.webp','image/webp')};
const core=['hunt-engine.js','profile.js','beasts.js','hunters.js','pit-engine.js','hunt.js'].map(x=>read(x).replace(/<\/script/gi,'<\\/script')).join('\n;\n');
const notices=['imfellenglish','imfellenglishsc'].map(n=>read('fonts/OFL-'+n+'.txt')).join('\n\n').replaceAll('--','—');
h=h.replace('</body>','<!--\n'+notices+'\n-->\n<script>window.__HUNT_STANDALONE__=true;window.__HUNT_ART__='+JSON.stringify(images)+';\n</script><script>\n'+core+'\n</script></body>');
assert.ok(h.includes('window.__HUNT_STANDALONE__'));fs.writeFileSync(output,h);
