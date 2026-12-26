import { readFile, writeFile } from 'node:fs/promises';
const assets={};
for(const [path,file,type] of [['/','index.html','text/html; charset=utf-8'],['/index.html','index.html','text/html; charset=utf-8'],['/app.js','app.js','text/javascript; charset=utf-8'],['/style.css','style.css','text/css; charset=utf-8'],['/catalog.json','catalog.json','application/json; charset=utf-8']]){
 assets[path]={type,body:await readFile(new URL('./public/'+file,import.meta.url),'utf8')};
}
await writeFile(new URL('./src/assets.generated.mjs',import.meta.url),'export default '+JSON.stringify(assets)+';\n');
