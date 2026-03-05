import { useState, useEffect, useRef } from "react";

/* ── utilidades ── */
function detectSource(url) {
  if (url.includes("instagram.com")) return "instagram";
  if (url.includes("facebook.com") || url.includes("fb.com")) return "facebook";
  if (url.includes("linkedin.com")) return "linkedin";
  return "website";
}

function extractHandle(url) {
  try {
    const u = new URL(url.startsWith("http") ? url : "https://" + url);
    const parts = u.pathname.replace(/\/+$/,"").split("/").filter(Boolean);
    return parts[parts.length - 1] || u.hostname;
  } catch { return url; }
}

function extractDomain(url) {
  try { return new URL(url.startsWith("http") ? url : "https://" + url).hostname.replace(/^www\./, ""); }
  catch { return url.replace(/^https?:\/\/(www\.)?/, "").split("/")[0]; }
}
function luminance(hex) {
  const c = hex.replace("#",""), r=parseInt(c.slice(0,2),16)/255, g=parseInt(c.slice(2,4),16)/255, b=parseInt(c.slice(4,6),16)/255;
  const l = v => v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);
  return 0.2126*l(r)+0.7152*l(g)+0.0722*l(b);
}
function isLight(hex){ return hex&&hex.startsWith("#") ? luminance(hex)>0.35 : false; }
function adj(hex,n){ const c=hex.replace("#",""); let r=Math.max(0,Math.min(255,parseInt(c.slice(0,2),16)+n)),g=Math.max(0,Math.min(255,parseInt(c.slice(2,4),16)+n)),b=Math.max(0,Math.min(255,parseInt(c.slice(4,6),16)+n)); return `#${r.toString(16).padStart(2,"0")}${g.toString(16).padStart(2,"0")}${b.toString(16).padStart(2,"0")}`; }
function brandTheme(colors){
  const p=colors?.primary||"#1a1a2e", s=colors?.secondary||adj(p,-20), a=colors?.accent||p, dark=!isLight(p);
  return { bg:`linear-gradient(135deg,${dark?adj(p,-30):adj(p,30)},${p},${adj(s,dark?15:-15)})`, text:dark?"#fff":"#111", accent:a, sub:dark?"#ccd":"#334", raw:{primary:p,secondary:s,accent:a} };
}
function haversine(a,b,c,d){ const R=6371,dL=(c-a)*Math.PI/180,dO=(d-b)*Math.PI/180,x=Math.sin(dL/2)**2+Math.cos(a*Math.PI/180)*Math.cos(c*Math.PI/180)*Math.sin(dO/2)**2; return R*2*Math.atan2(Math.sqrt(x),Math.sqrt(1-x)); }
function getLocation(){ return new Promise((res,rej)=>{ if(!navigator.geolocation)return rej(new Error("Geolocalização não suportada.")); navigator.geolocation.getCurrentPosition(p=>res({lat:p.coords.latitude,lng:p.coords.longitude}),()=>rej(new Error("Não foi possível obter localização."))); }); }

const THEMES = [
  { name:"Marca",  isAuto:true },
  { name:"Violeta",bg:"linear-gradient(135deg,#0f0c29,#302b63,#24243e)",text:"#fff",accent:"#a78bfa",sub:"#c4b5fd" },
  { name:"Carmim", bg:"linear-gradient(135deg,#1a0510,#3a0a20,#0f1230)",text:"#fff",accent:"#e94560",sub:"#ff8a80" },
  { name:"Verde",  bg:"linear-gradient(135deg,#0f2027,#1a3a2a,#0d2e1a)",text:"#fff",accent:"#43e97b",sub:"#a8edea" },
  { name:"Âmbar",  bg:"linear-gradient(135deg,#1a1200,#2d2000,#3d2c00)",text:"#fff",accent:"#f6c343",sub:"#ffe082" },
  { name:"Claro",  bg:"linear-gradient(135deg,#f5f5f5,#eaeaea,#f0f0f0)",text:"#111",accent:"#2563eb",sub:"#374151" },
];

const STEPS = ["🔍 A pesquisar a empresa...","🎨 A extrair cores da marca...","🏪 A localizar lojas...","✨ A construir o cartão..."];

export default function App() {
  const [url,    setUrl]    = useState("");
  const [status, setStatus] = useState("idle"); // idle | loading | done | error
  const [msg,    setMsg]    = useState("");
  const [step,   setStep]   = useState(0);
  const [company,setCompany]= useState(null);
  const [bTheme, setBTheme] = useState(null);
  const [tIdx,   setTIdx]   = useState(1);
  const [logo,   setLogo]   = useState(null);
  const [store,  setStore]  = useState(null);
  const [dist,   setDist]   = useState(null);
  const [geo,    setGeo]    = useState(true);
  const [copied, setCopied] = useState(false);
  const cardRef = useRef(null);

  useEffect(()=>{
    if(status!=="loading") return;
    const iv=setInterval(()=>setStep(s=>(s+1)%STEPS.length),1800);
    return ()=>clearInterval(iv);
  },[status]);

  /* carrega html2canvas via script */
  useEffect(()=>{
    if(window.html2canvas) return;
    const s=document.createElement("script");
    s.src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js";
    document.head.appendChild(s);
  },[]);

  const theme = (tIdx===0&&bTheme) ? bTheme : (THEMES[tIdx]?.bg ? THEMES[tIdx] : THEMES[1]);

  async function generate(){
    if(!url.trim()||status==="loading") return;
    setStatus("loading"); setMsg(""); setCompany(null); setBTheme(null); setLogo(null); setStore(null); setDist(null); setStep(0);
    try {
      const source = detectSource(url);
      const domain = extractDomain(url);
      const handle = extractHandle(url);

      /* geolocalização */
      let pos=null;
      if(geo){ try{ pos=await getLocation(); }catch{} }

      /* prompt adaptado à fonte */
      const sourceLabel = source === "instagram" ? `perfil de Instagram @${handle}`
        : source === "facebook" ? `página de Facebook ${handle}`
        : source === "linkedin" ? `página de LinkedIn ${handle}`
        : `website ${domain}`;

      const prompt=`Sobre a empresa/marca no ${sourceLabel}, devolve APENAS um JSON válido (sem markdown, sem texto extra) com toda a informação que conheces, em PORTUGUÊS DE PORTUGAL:
{"name":"","slogan":"","description":"2-3 frases","website":"dominio.pt ou null","industry":"setor em pt","email":null,"phone":null,"brand_colors":{"primary":null,"secondary":null,"accent":null},"stores":[{"name":"","address":"","phone":null,"lat":null,"lng":null}],"social":{"linkedin":null,"instagram":null,"facebook":null,"twitter":null},"highlights":[]}
Regras: stores:[] se não houver lojas; lat/lng reais ou null; para o campo social preenche o ${source} com o URL original ${url}; APENAS JSON.`;

      const res = await fetch("https://api.anthropic.com/v1/messages",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          model:"claude-sonnet-4-20250514",
          max_tokens:1000,
          messages:[{role:"user",content:prompt}]
        })
      });

      const data = await res.json();

      if(!res.ok||data.error){
        const s=JSON.stringify(data);
        if(s.includes("exceeded_limit")) throw new Error("⏳ Limite atingido. Aguarda alguns minutos.");
        throw new Error(`API: ${JSON.stringify(data).slice(0,300)}`);
      }

      const txt=(data.content||[]).filter(b=>b.type==="text").map(b=>b.text).join("\n");
      const fence=txt.match(/```(?:json)?\s*([\s\S]*?)```/);
      const raw=fence?fence[1]:txt;
      const jm=raw.match(/\{[\s\S]*\}/);
      if(!jm) throw new Error("Não consegui extrair informação. Tenta outro URL.");
      let p; try{ p=JSON.parse(jm[0]); }catch{ throw new Error("Erro ao interpretar resposta."); }
      if(!p?.name) throw new Error("Informação insuficiente. Tenta outro URL.");

      /* logo — usa o website real devolvido pela IA para obter o logo correto */
      const realDomain = p.website
        ? p.website.replace(/^https?:\/\/(www\.)?/, "").split("/")[0]
        : (source === "website" ? domain : null);
      if (realDomain) {
        const cb = `https://logo.clearbit.com/${realDomain}`;
        const fv = `https://www.google.com/s2/favicons?domain=${realDomain}&sz=128`;
        const im = new Image();
        im.onload = () => setLogo(cb);
        im.onerror = () => setLogo(fv);
        im.src = cb;
      }

      /* tema */
      if(p.brand_colors?.primary){ setBTheme(brandTheme(p.brand_colors)); setTIdx(0); } else { setTIdx(1); }

      /* loja mais próxima */
      const stores=p.stores||[];
      if(pos&&stores.length>0){
        const wc=stores.filter(s=>s.lat&&s.lng);
        if(wc.length>0){
          let best=null,bd=Infinity;
          for(const s of wc){ const d=haversine(pos.lat,pos.lng,s.lat,s.lng); if(d<bd){bd=d;best=s;} }
          setStore(best); setDist(bd);
        } else setStore(stores[0]);
      } else if(stores.length>0) setStore(stores[0]);

      setCompany(p); setStatus("done");
    } catch(e){ setMsg(e.message||"Erro desconhecido."); setStatus("error"); }
  }

  async function copyCard(){
    if(!cardRef.current) return;
    const h2c=window.html2canvas;
    if(!h2c){ alert("Aguarda um momento e tenta novamente."); return; }
    try{
      const canvas=await h2c(cardRef.current,{scale:2,useCORS:true,backgroundColor:null});
      canvas.toBlob(async blob=>{
        try{
          await navigator.clipboard.write([new ClipboardItem({"image/png":blob})]);
          setCopied(true); setTimeout(()=>setCopied(false),2500);
        } catch{
          const a=document.createElement("a"); a.download="cartao.png"; a.href=canvas.toDataURL("image/png"); a.click();
        }
      },"image/png");
    } catch(e){ console.error(e); }
  }

  const hasSoc=company?.social&&Object.values(company.social).some(Boolean);
  const addr=store?.address||company?.address;
  const tel=store?.phone||company?.phone;

  return(
    <div style={{minHeight:"100vh",background:"#07070d",fontFamily:"Georgia,serif",padding:"40px 20px 60px",display:"flex",flexDirection:"column",alignItems:"center"}}>

      <div style={{textAlign:"center",marginBottom:44}}>
        <div style={{fontSize:11,letterSpacing:7,color:"#383850",textTransform:"uppercase",marginBottom:10}}>Gerador de Cartões</div>
        <h1 style={{color:"#fff",fontSize:38,margin:0,fontWeight:400,letterSpacing:2}}>Card<span style={{color:"#a78bfa"}}>Craft</span></h1>
        <p style={{color:"#404050",marginTop:10,fontSize:14,maxWidth:420,lineHeight:1.7}}>Website, Instagram, Facebook ou LinkedIn — buscamos logótipo, cores e toda a informação</p>
      </div>

      <div style={{display:"flex",gap:12,width:"100%",maxWidth:630,marginBottom:14}}>
        <input value={url} onChange={e=>setUrl(e.target.value)} onKeyDown={e=>e.key==="Enter"&&generate()}
          placeholder="Site, Instagram, Facebook ou LinkedIn..."
          style={{flex:1,padding:"15px 20px",background:"#0e0e1a",border:"1px solid #1e1e32",borderRadius:12,color:"#fff",fontSize:15,outline:"none",fontFamily:"monospace"}}/>
        <button onClick={generate} disabled={status==="loading"||!url.trim()}
          style={{padding:"15px 28px",background:status==="loading"?"#111":"linear-gradient(135deg,#5b21b6,#a78bfa)",border:"none",borderRadius:12,color:status==="loading"?"#444":"#fff",fontSize:15,cursor:status==="loading"?"default":"pointer",whiteSpace:"nowrap",fontFamily:"Georgia,serif"}}>
          {status==="loading"?"A analisar...":"Gerar cartão →"}
        </button>
      </div>

      {/* Badge da fonte detetada */}
      {url.trim() && (()=>{
        const src = detectSource(url);
        const icons = { instagram:"📸", facebook:"👥", linkedin:"💼", website:"🌐" };
        const labels = { instagram:"Instagram", facebook:"Facebook", linkedin:"LinkedIn", website:"Website" };
        const colors = { instagram:"#e1306c", facebook:"#1877f2", linkedin:"#0a66c2", website:"#a78bfa" };
        return (
          <div style={{marginBottom:16,display:"flex",alignItems:"center",gap:8}}>
            <span style={{fontSize:13,color:colors[src],background:`${colors[src]}18`,border:`1px solid ${colors[src]}33`,borderRadius:20,padding:"4px 12px"}}>
              {icons[src]} {labels[src]} detetado
            </span>
          </div>
        );
      })()}

      <div style={{marginBottom:32}}>
        <button onClick={()=>setGeo(v=>!v)}
          style={{display:"flex",alignItems:"center",gap:8,background:"transparent",border:`1px solid ${geo?"#a78bfa":"#222"}`,borderRadius:20,padding:"6px 14px",cursor:"pointer",color:geo?"#a78bfa":"#444",fontSize:12,transition:"all 0.2s"}}>
          📍 {geo?"Loja mais próxima ativada":"Loja mais próxima desativada"}
          <span style={{width:28,height:16,borderRadius:8,background:geo?"#7c3aed":"#222",display:"inline-flex",alignItems:"center",justifyContent:geo?"flex-end":"flex-start",padding:"0 2px",transition:"all 0.2s"}}>
            <span style={{width:12,height:12,borderRadius:"50%",background:"#fff"}}/>
          </span>
        </button>
      </div>

      {status==="loading"&&(
        <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:14,marginBottom:32}}>
          <div style={{display:"flex",gap:7}}>{[0,1,2].map(i=><div key={i} style={{width:9,height:9,borderRadius:"50%",background:"#a78bfa",animation:`bounce 1.2s ease-in-out ${i*0.22}s infinite`}}/>)}</div>
          <div style={{color:"#5a5a7a",fontSize:13}}>{STEPS[step]}</div>
        </div>
      )}

      {status==="error"&&(
        <div style={{background:"#140505",border:"1px solid #4a1010",borderRadius:12,padding:"14px 22px",color:"#fca5a5",maxWidth:630,width:"100%",marginBottom:24,fontSize:14}}>
          ⚠️ {msg}
        </div>
      )}

      {company&&(
        <div style={{display:"flex",gap:8,marginBottom:28,alignItems:"center",flexWrap:"wrap",justifyContent:"center"}}>
          <span style={{color:"#2e2e48",fontSize:10,letterSpacing:2.5,textTransform:"uppercase"}}>Tema:</span>
          {THEMES.map((t,i)=>{
            const active=tIdx===i, dis=i===0&&!bTheme, sw=i===0?(bTheme?.raw?.primary||"#555"):t.accent;
            return(<button key={i} onClick={()=>!dis&&setTIdx(i)}
              style={{display:"flex",alignItems:"center",gap:6,padding:"5px 13px",borderRadius:20,background:active?"#14142a":"transparent",border:active?"1px solid #a78bfa":"1px solid #1c1c2e",color:active?"#a78bfa":"#444",cursor:dis?"not-allowed":"pointer",fontSize:11,opacity:dis?0.25:1,transition:"all 0.15s"}}>
              <div style={{width:11,height:11,borderRadius:"50%",background:sw,border:"1px solid rgba(255,255,255,0.1)"}}/>
              {t.name}{i===0&&bTheme?" ✦":""}
            </button>);
          })}
        </div>
      )}

      {company&&theme&&(
        <div ref={cardRef} style={{width:"100%",maxWidth:660,borderRadius:24,background:theme.bg,boxShadow:"0 40px 100px rgba(0,0,0,0.75)",overflow:"hidden",position:"relative",animation:"fadeUp 0.5s ease"}}>
          <div style={{position:"absolute",top:-80,right:-80,width:260,height:260,borderRadius:"50%",background:`${theme.accent}10`,filter:"blur(50px)",pointerEvents:"none"}}/>
          <div style={{height:5,background:`linear-gradient(90deg,${theme.accent},${theme.accent}55,transparent)`}}/>
          <div style={{padding:"40px 44px 36px"}}>

            {store&&(
              <div style={{display:"inline-flex",alignItems:"center",gap:8,marginBottom:22,padding:"7px 14px",borderRadius:20,background:`${theme.accent}18`,border:`1px solid ${theme.accent}35`}}>
                <span>📍</span>
                <span style={{color:theme.accent,fontSize:12}}>
                  {dist!=null?(dist<1?`${Math.round(dist*1000)} m`:`${dist.toFixed(1)} km`):"Loja encontrada"}
                  {store.name?` — ${store.name}`:""}
                </span>
              </div>
            )}

            <div style={{display:"flex",alignItems:"center",gap:22,marginBottom:28}}>
              <div style={{width:78,height:78,borderRadius:16,flexShrink:0,overflow:"hidden",background:isLight(theme.accent)?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.1)",border:`1px solid ${theme.accent}30`,display:"flex",alignItems:"center",justifyContent:"center"}}>
                {logo?<img src={logo} alt="logo" style={{width:"100%",height:"100%",objectFit:"contain",padding:8}} onError={e=>e.target.style.display="none"}/> : <span style={{fontSize:32,color:theme.accent,fontWeight:700}}>{company.name?.[0]?.toUpperCase()||"?"}</span>}
              </div>
              <div>
                <div style={{fontSize:27,fontWeight:700,color:theme.text,lineHeight:1.2}}>{company.name}</div>
                {company.industry&&<div style={{display:"inline-block",marginTop:8,padding:"4px 12px",background:`${theme.accent}20`,borderRadius:20,fontSize:10,color:theme.accent,letterSpacing:2,textTransform:"uppercase",border:`1px solid ${theme.accent}30`}}>{company.industry}</div>}
              </div>
            </div>

            {company.slogan&&<div style={{fontStyle:"italic",color:theme.sub,fontSize:15,marginBottom:22,paddingLeft:14,borderLeft:`3px solid ${theme.accent}`,lineHeight:1.6,opacity:0.9}}>"{company.slogan}"</div>}
            {company.description&&<p style={{color:theme.sub,fontSize:13,lineHeight:1.8,marginBottom:28,opacity:0.78}}>{company.description}</p>}

            <div style={{height:1,background:`${theme.accent}18`,marginBottom:28}}/>

            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:18,marginBottom:28}}>
              {tel&&<Info icon="📞" label="Telefone" value={tel} theme={theme}/>}
              {company.email&&<Info icon="✉️" label="Email" value={company.email} theme={theme}/>}
              {addr&&<Info icon="📍" label={store?"Morada da loja":"Morada"} value={addr} theme={theme} span/>}
              {company.website&&<Info icon="🌐" label="Website" value={company.website} theme={theme} link={`https://${company.website.replace(/^https?:\/\//,"")}`}/>}
            </div>

            {company.highlights?.length>0&&(
              <div style={{marginBottom:28}}>
                <div style={{fontSize:10,color:theme.accent,letterSpacing:2.5,textTransform:"uppercase",marginBottom:13}}>Principais Serviços</div>
                <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
                  {company.highlights.map((h,i)=><span key={i} style={{padding:"7px 16px",background:`${theme.accent}14`,borderRadius:20,fontSize:12,color:theme.sub,border:`1px solid ${theme.accent}28`}}>✦ {h}</span>)}
                </div>
              </div>
            )}

            {hasSoc&&(
              <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
                {company.social.linkedin&&<Soc href={company.social.linkedin} label="LinkedIn" accent={theme.accent}/>}
                {company.social.instagram&&<Soc href={company.social.instagram} label="Instagram" accent={theme.accent}/>}
                {company.social.facebook&&<Soc href={company.social.facebook} label="Facebook" accent={theme.accent}/>}
                {company.social.twitter&&<Soc href={company.social.twitter} label="Twitter/X" accent={theme.accent}/>}
              </div>
            )}
          </div>
          <div style={{height:5,background:`linear-gradient(90deg,transparent,${theme.accent}55,${theme.accent})`}}/>
        </div>
      )}

      {company&&(
        <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:12,marginTop:24}}>
          <button onClick={copyCard}
            style={{display:"flex",alignItems:"center",gap:10,padding:"13px 32px",background:copied?"linear-gradient(135deg,#065f46,#059669)":"linear-gradient(135deg,#5b21b6,#a78bfa)",border:"none",borderRadius:12,color:"#fff",fontSize:15,cursor:"pointer",fontFamily:"Georgia,serif",boxShadow:copied?"0 4px 20px rgba(5,150,105,0.4)":"0 4px 20px rgba(124,58,237,0.4)",transition:"all 0.3s"}}>
            <span style={{fontSize:18}}>{copied?"✅":"📋"}</span>
            {copied?"Copiado!":"Copiar cartão"}
          </button>
          <p style={{color:"#2a2a3a",fontSize:11,letterSpacing:1.5,textTransform:"uppercase"}}>Ctrl + P para guardar como PDF</p>
        </div>
      )}

      <style>{`
        @keyframes fadeUp{from{opacity:0;transform:translateY(24px)}to{opacity:1;transform:translateY(0)}}
        @keyframes bounce{0%,80%,100%{transform:scale(0);opacity:0.3}40%{transform:scale(1);opacity:1}}
        input:focus{border-color:#7c3aed!important;box-shadow:0 0 0 3px #7c3aed1a;}
        *{box-sizing:border-box;margin:0;}
      `}</style>
    </div>
  );
}

function Info({icon,label,value,theme,span,link}){
  return(<div style={{gridColumn:span?"1 / -1":undefined}}>
    <div style={{fontSize:9,color:theme.accent,letterSpacing:2.2,textTransform:"uppercase",marginBottom:5,opacity:0.75}}>{icon} {label}</div>
    {link?<a href={link} target="_blank" rel="noopener noreferrer" style={{color:theme.sub,fontSize:13,textDecoration:"none",opacity:0.85,lineHeight:1.5}}>{value}</a>:<div style={{color:theme.sub,fontSize:13,opacity:0.85,lineHeight:1.5}}>{value}</div>}
  </div>);
}
function Soc({href,label,accent}){
  return(<a href={href} target="_blank" rel="noopener noreferrer" style={{padding:"7px 15px",background:`${accent}12`,border:`1px solid ${accent}32`,borderRadius:20,color:accent,fontSize:11,textDecoration:"none"}}>{label}</a>);
}
