const $=s=>document.querySelector(s), sleep=ms=>new Promise(r=>setTimeout(r,ms));
const LS={get:(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set:(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){alert('Storage error: '+e.message)}}};

/* Theme switcher: auto/light/dark, persisted to localStorage */
const THEME_KEY='lb_theme';
function applyTheme(t){document.documentElement.dataset.theme=t;}
function restoreTheme(){const t=LS.get(THEME_KEY,'auto');const th=$('#theme');if(th)th.value=t;applyTheme(t);}
restoreTheme();const th=$('#theme');if(th)th.onchange=e=>{LS.set(THEME_KEY,e.target.value);applyTheme(e.target.value);};
if($('#loadfile'))$('#loadfile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{status(`Reading ${f.name}…`);importAny(await f.text())}catch(err){status('Could not read that file: '+err.message)}};
let diary=LS.get('lb_diary',[]),films=LS.get('lb_films',{}),persons=LS.get('lb_persons',{}),over=LS.get('lb_over',{}),ids=LS.get('lb_ids',{}),
    W=LS.get('lb_w',{prod:3,dir:3,cast:2,lang:1,set:1}),token=LS.get('lb_token',''),fc='',sortK='country',sortD=1,errs=0;
const WL={prod:'Production',dir:'Director',cast:'Cast',lang:'Language',set:'Setting'};

/* country names, from the browser's own region data plus aliases */
const dn=new Intl.DisplayNames(['en'],{type:'region'}),N2C={},C2N={};
for(let a=65;a<91;a++)for(let b=65;b<91;b++){const c=String.fromCharCode(a,b);try{const n=dn.of(c);if(n&&n!==c){C2N[c]=n;if(!N2C[n.toLowerCase()])N2C[n.toLowerCase()]=c}}catch{}}
const cn=c=>({FX:'FR',UK:'GB',SU:'RU',YU:'RS',CS:'CZ',DD:'DE',BU:'MM',TP:'TL'})[c]||c;
const ALIAS={usa:'US','u.s.':'US','u.s.a.':'US',america:'US','united states of america':'US',uk:'GB',england:'GB',scotland:'GB',wales:'GB','northern ireland':'GB','great britain':'GB',korea:'KR','south korea':'KR',turkey:'TR',burma:'MM','czech republic':'CZ','russian federation':'RU','soviet union':'RU','west germany':'DE','east germany':'DE',czechoslovakia:'CZ',yugoslavia:'RS','hong kong':'HK',taiwan:'TW','ivory coast':'CI','republic of ireland':'IE',palestine:'PS',macedonia:'MK',china:'CN',iran:'IR',vietnam:'VN',russia:'RU'};
const STATES=new Set('alabama,alaska,arizona,arkansas,california,colorado,connecticut,delaware,florida,hawaii,idaho,illinois,indiana,iowa,kansas,kentucky,louisiana,maine,maryland,massachusetts,michigan,minnesota,mississippi,missouri,montana,nebraska,nevada,new hampshire,new jersey,new mexico,new york,north carolina,north dakota,ohio,oklahoma,oregon,pennsylvania,rhode island,south carolina,south dakota,tennessee,texas,utah,vermont,virginia,washington,west virginia,wisconsin,wyoming,d.c.'.split(','));
const LANG={fr:'FR',de:'DE',it:'IT',es:'ES',ja:'JP',ko:'KR',zh:'CN',cn:'HK',hi:'IN',ta:'IN',te:'IN',ml:'IN',bn:'IN',ru:'RU',sv:'SE',da:'DK',no:'NO',nb:'NO',fi:'FI',pl:'PL',tr:'TR',fa:'IR',he:'IL',th:'TH',nl:'NL',cs:'CZ',hu:'HU',el:'GR',ro:'RO',pt:'PT',uk:'UA',is:'IS',vi:'VN',id:'ID',ka:'GE',hr:'HR',sr:'RS'};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const flag=c=>/^[A-Z]{2}$/.test(c||'')?String.fromCodePoint(...[...c].map(x=>127397+x.charCodeAt())):'';
const nm=c=>c==='??'?'Unknown':C2N[c]||c;
const toCode=s=>{s=(s||'').trim().toLowerCase();return N2C[s]||ALIAS[s]||(/^[a-z]{2}$/.test(s)&&C2N[s.toUpperCase()]?s.toUpperCase():null)};
const birth=p=>{if(!p)return null;const s=p.split(',').pop().trim().toLowerCase();return N2C[s]||ALIAS[s]||(STATES.has(s)?'US':null)};
const BAD=new Set(['georgia','jordan','chad','niger']);
const SETRE=new RegExp('\\b('+[...Object.keys(N2C),...Object.keys(ALIAS)].filter(k=>k.length>3&&!BAD.has(k)).sort((a,b)=>b.length-a.length).map(k=>k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')\\b','gi');
const setting=t=>[...new Set([...(t||'').matchAll(SETRE)].map(m=>toCode(m[1])).filter(Boolean))].slice(0,3);

/* CSV */
function parseCSV(t){const rows=[];let r=[],f='',q=false;for(let i=0;i<t.length;i++){const c=t[i];if(q){if(c=='"'){if(t[i+1]=='"'){f+='"';i++}else q=false}else f+=c}else if(c=='"')q=true;else if(c==','){r.push(f);f=''}else if(c=='\n'||c=='\r'){if(c=='\r'&&t[i+1]=='\n')i++;r.push(f);rows.push(r);r=[];f=''}else f+=c}if(f||r.length){r.push(f);rows.push(r)}const h=rows.shift();return rows.filter(x=>x.length>1).map(x=>Object.fromEntries(h.map((k,i)=>[k.trim(),x[i]||''])))}
function importCSV(text){const rows=parseCSV(text),have=new Set(diary.map(d=>d.uri+'|'+d.wd));let n=0;
  for(const r of rows){const d={uri:r['Letterboxd URI'],name:r.Name,year:+r.Year,rating:r.Rating,rew:r.Rewatch==='Yes',wd:r['Watched Date']||r.Date};
    const k=d.uri+'|'+d.wd;if(d.uri&&!have.has(k)){diary.push(d);have.add(k);n++}}
  LS.set('lb_diary',diary);status(`${rows.length} rows read, ${n} new. ${n?'Click "Fetch country data" to look up the new films.':''}`);render()}

function importAny(text){const rs=parseCSV(text);if(rs[0]&&'TMDB ID' in rs[0])importFull(rs);else importCSV(text)}
/* UI */
function status(t){const st=$('#st');if(st)st.textContent=t}
function render(){if(!$('#year'))return;
  const ys=[...new Set(diary.map(d=>d.wd.slice(0,4)))].sort().reverse(),cur=$('#year').value,thisY=String(new Date().getFullYear());
  $('#year').innerHTML=ys.map(y=>`<option>${y}</option>`).join('');
  $('#year').value=ys.includes(cur)?cur:(ys.includes(thisY)?thisY:ys[0]||'');
  let R=rows();lastR=R;const cnt={};R.forEach(r=>cnt[r.code]=(cnt[r.code]||0)+1);
  paint(cnt);
  const cs=Object.entries(cnt).sort((a,b)=>b[1]-a[1]||nm(a[0]).localeCompare(nm(b[0]))),mx=cs[0]?.[1]||1;
  $('#sum').textContent=diary.length?`${R.length} films from ${cs.filter(c=>c[0]!='??').length} countries`:'Load your Letterboxd diary.csv to begin.';
  $('#bars').innerHTML=`<button class="bar ${fc?'':'on'}" data-c="">All films<span>${R.length}</span></button>`+
    cs.map(([c,n])=>`<button class="bar ${fc==c?'on':''}" data-c="${c}" style="--w:${n/mx*100}%">${flag(c)} ${nm(c)}<span>${n}</span></button>`).join('');
  if(fc)R=R.filter(r=>r.code==fc);
  const key={country:r=>nm(r.code),date:r=>r.d.wd,name:r=>r.d.name.toLowerCase(),rating:r=>+r.d.rating||0,conf:r=>r.conf}[sortK];
  R.sort((a,b)=>{const x=key(a),y=key(b);return(x>y?1:x<y?-1:0)*sortD||a.d.wd.localeCompare(b.d.wd)});
  document.querySelectorAll('th button').forEach(b=>b.toggleAttribute('data-on',b.dataset.s==sortK));
  let h='',last=null;
  for(const r of R){
    if(sortK=='country'&&r.code!==last){last=r.code;h+=`<tr class="g"><td colspan="6">${flag(r.code)} ${nm(r.code)} <small>${cnt[r.code]}</small></td></tr>`}
    const pct=Math.round(r.conf*100);
    h+=`<tr><td>${r.f&&r.f.poster?'<img class="pt" loading="lazy" alt="" src="'+PI+'w92'+r.f.poster+'">':''}<a href="${esc(r.d.uri)}" target="_blank" rel="noopener">${esc(r.d.name)}</a> <small>${r.d.year}${r.d.rew?' · rewatch':''}</small></td>
    <td><button class="cc" data-act="cc" data-u="${esc(r.d.uri)}" title="Click to override">${flag(r.code)} ${nm(r.code)}${r.man?' (set by you)':''}</button></td>
    <td>${esc(r.d.wd)}</td><td>${r.d.rating?r.d.rating+'★':''}</td>
    <td>${r.f?why(r.f):`No TMDB match. <button class="cc" data-act="id" data-u="${esc(r.d.uri)}">Set TMDB id</button>`}</td>
    <td class="${pct<50&&r.f&&!r.man?'lo':''}">${r.f||r.man?pct+'%':'n/a'}</td></tr>`}
  $('#rows').innerHTML=h||`<tr><td colspan="6" class="empty">${diary.length?'No films for this selection.':'No diary loaded yet.'}</td></tr>`;
  document.querySelectorAll('.mapw,.layout').forEach(el=>el.classList.toggle('unloaded',!diary.length));
}
if($('#bars')){
$('#bars').onclick=e=>{const b=e.target.closest('.bar');if(b){fc=b.dataset.c;render()}};
$('#rows').onclick=e=>{const b=e.target.closest('[data-act]');if(!b)return;const u=b.dataset.u;
  if(b.dataset.act=='cc'){const v=prompt('Country name or two-letter code. Leave blank to go back to automatic.');if(v===null)return;
    if(!v.trim())delete over[u];else{const c=toCode(v);if(!c)return alert('Country not recognised.');over[u]=c}
    LS.set('lb_over',over);render()}
  else{const v=prompt('TMDB movie id (the number in the themoviedb.org/movie/… URL):');if(!+v)return;ids[u]=+v;delete films[u];LS.set('lb_ids',ids);LS.set('lb_films',films);sync()}};
document.querySelector('thead').onclick=e=>{const b=e.target.closest('[data-s]');if(!b)return;
  if(sortK==b.dataset.s)sortD*=-1;else{sortK=b.dataset.s;sortD=sortK=='country'||sortK=='name'?1:-1}render()};
$('#year').onchange=$('#rew').onchange=()=>{fc='';render()};
}
