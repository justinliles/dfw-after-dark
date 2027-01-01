#!/usr/bin/env node
"use strict";
// Isolated preview proof of concept only. Not called by the production build.
// Run: node scripts/siskel-analytics-preview.cjs --self-test
// For an isolated deploy preview ONLY, use an explicit disposable publish directory.
// Before applying, verify the extension is absent on that preview, enroll its exact
// hostname as a separate Simple Analytics property, and set the two confirmations.
// Never use a production hostname. Never disable the team-wide extension.
// Source: https://docs.simpleanalytics.com/script
function injectAnalytics(html,relativePath,hostname){
  if(!/^deploy-preview-\d+--[a-z0-9-]+\.netlify\.app$/i.test(hostname))throw new Error("Use an isolated Netlify deploy-preview hostname");
  if(/(^|\/)site-check(?:\/|\.html$)/i.test(relativePath))return {html,status:"excluded"};
  const tag=`<script async data-hostname="${hostname}" src="https://scripts.simpleanalyticscdn.com/latest.js"></script>`;
  if(html.includes(tag)){
    if((html.match(/simpleanalyticscdn\.com\/latest\.js/gi)||[]).length!==1)throw new Error("Multiple analytics script references");
    return {html,status:"already-present"};
  }
  if(/<script\b[^>]*\bsrc\s*=\s*["'][^"']*simpleanalytics(?:cdn)?\.com/i.test(html)||/\bsa_settings\b/i.test(html))throw new Error("Existing analytics configuration; refusing duplicate");
  const bodyEnds=html.match(/<\/body\s*>/gi)||[];
  if(bodyEnds.length!==1)throw new Error("Expected exactly one closing body tag");
  return {html:html.replace(/<\/body\s*>/i,tag+"\n$&"),status:"inserted"};
}

function selfTest(){
  const host="deploy-preview-12--example.netlify.app",sample="<!doctype html><html><head></head><body>Example</body></html>";
  let passed=0;
  const check=(ok)=>{if(!ok)throw new Error("Self-test failed at assertion "+(passed+1));passed++};
  const rejects=(fn)=>{let threw=false;try{fn()}catch(e){threw=true}check(threw)};
  const out=injectAnalytics(sample,"index.html",host);
  check(out.status==="inserted"&&out.html.includes("script async")&&out.html.includes(`data-hostname="${host}"`));
  check(out.html.replace(`<script async data-hostname="${host}" src="https://scripts.simpleanalyticscdn.com/latest.js"></script>\n`,"")===sample);
  check(injectAnalytics(out.html,"index.html",host).html===out.html);
  check(injectAnalytics(sample,"site-check/index.html",host).status==="excluded");
  rejects(()=>injectAnalytics(sample,"index.html","dfwdaily.midnightmeta.dev"));
  rejects(()=>injectAnalytics("<html>no body</html>","index.html",host));
  rejects(()=>injectAnalytics(sample.replace("</body>",'<script src="https://scripts.simpleanalyticscdn.com/latest.js"></script></body>'),"index.html",host));
  rejects(()=>injectAnalytics(out.html.replace("</body>",'<script src="https://scripts.simpleanalyticscdn.com/latest.js"></script></body>'),"index.html",host));
  return passed;
}

if(require.main===module){
  if(process.argv[2]==="--self-test"){
    console.log(selfTest()+" assertions passed");
  }else if(process.argv[2]==="--apply"){
    const fs=require("node:fs"),path=require("node:path");
    if(process.env.CONTEXT!=="deploy-preview"||
       process.env.SISKEL_PREVIEW_EXTENSION_CONFIRMED_OFF!=="1"||
       process.env.SISKEL_PREVIEW_PROPERTY_CONFIRMED!=="1"){
      throw new Error("Preview context, extension isolation and separate property must be confirmed");
    }
    const hostname=new URL(process.env.DEPLOY_PRIME_URL).hostname;
    if(!/^deploy-preview-\d+--[a-z0-9-]+\.netlify\.app$/i.test(hostname))throw new Error("Invalid preview hostname");
    if(!process.argv[3])throw new Error("Explicit disposable preview output directory is required");
    const root=fs.realpathSync(process.argv[3]);
    if(root===fs.realpathSync(process.cwd())||root===path.parse(root).root||fs.existsSync(path.join(root,".git")))throw new Error("Refusing to modify repository root");
    const pending=[];
    const walk=(dir)=>{
      for(const item of fs.readdirSync(dir,{withFileTypes:true})){
        if(item.name.startsWith(".")||["node_modules","netlify","vendor"].includes(item.name)||item.isSymbolicLink())continue;
        const absolute=path.join(dir,item.name);
        if(item.isDirectory())walk(absolute);
        else if(item.isFile()&&/\.html?$/i.test(item.name)){
          const relative=path.relative(root,absolute).split(path.sep).join("/");
          const result=injectAnalytics(fs.readFileSync(absolute,"utf8"),relative,hostname);
          if(result.status==="inserted")pending.push({absolute,html:result.html});
        }
      }
    };
    walk(root); // preflight all HTML before writing any file
    for(const item of pending)fs.writeFileSync(item.absolute,item.html,"utf8");
    console.log("Preview HTML updated: "+pending.length);
  }else throw new Error("Use --self-test or --apply <disposable-preview-directory>");
}
module.exports={injectAnalytics,selfTest};
