/* TMDB */
async function tm(path,params={}){const u=new URL('https://api.themoviedb.org/3'+path),h={};
  if(token.startsWith('eyJ'))h.Authorization='Bearer '+token;else u.searchParams.set('api_key',token);
  for(const k in params)u.searchParams.set(k,params[k]);
  for(let a=0;a<4;a++){const r=await fetch(u.toString(),{headers:h});if(r.status==429){await sleep((+r.headers.get('retry-after')||1)*1000);continue}
    if(!r.ok)throw new Error(r.status+' '+path);return r.json()}throw new Error('rate limited')}
const norm=s=>(s||'').toLowerCase().normalize('NFD').replace(/[^\w ]/g,'').trim();
async function findFilm(d){let id=ids[d.uri]||(films[d.uri]&&films[d.uri].id);
  if(!id){let res=(await tm('/search/movie',{query:d.name,year:d.year})).results;
    if(!res.length)res=(await tm('/search/movie',{query:d.name})).results.filter(x=>Math.abs(+(x.release_date||'0').slice(0,4)-d.year)<=1);
    if(!res.length)return null;
    id=(res.find(x=>norm(x.title)==norm(d.name)||norm(x.original_title)==norm(d.name))||res[0]).id}
  const m=await tm('/movie/'+id,{append_to_response:'credits,keywords'});
  return{id,title:m.title,poster:m.poster_path||'',pc:m.production_countries.map(c=>c.iso_3166_1),lang:m.original_language,
    dir:m.credits.crew.filter(c=>c.job=='Director').slice(0,3).map(c=>[c.id,c.name]),
    cast:m.credits.cast.slice(0,5).map(c=>[c.id,c.name]),
    set:setting((m.keywords.keywords||[]).map(k=>k.name).join(' | '))}}
async function pool(items,fn,n=6){let i=0;await Promise.all(Array.from({length:n},async()=>{while(i<items.length){const x=items[i++];try{await fn(x)}catch(e){errs++;console.warn(e)}}}))}
async function sync(){if(!token)return status('Add a TMDB token or API key first.');errs=0;
  const todo=[...new Map(diary.filter(d=>!(d.uri in films)||(films[d.uri]&&!films[d.uri].miss&&!('poster' in films[d.uri]))).map(d=>[d.uri,d])).values()];let n=0;
  await pool(todo,async d=>{const f=await findFilm(d);films[d.uri]=f||{miss:1};status(`Films ${++n}/${todo.length}`)});
  LS.set('lb_films',films);
  const need=new Set();Object.values(films).forEach(f=>(f.dir||[]).concat(f.cast||[]).forEach(p=>{if(!(p[0] in persons))need.add(p[0])}));
  n=0;const list=[...need];
  await pool(list,async id=>{persons[id]=birth((await tm('/person/'+id)).place_of_birth)||'-';if(++n%10==0)status(`People ${n}/${list.length}`)},8);
  LS.set('lb_persons',persons);render();
  status(errs?`Finished with ${errs} failed lookups (check token/network). Click again to retry.`:'Up to date.')}

/* One country per film: weighted votes from each signal */
function score(f){const s={},add=(c,w)=>{c=cn(c);if(c&&c!='-')s[c]=(s[c]||0)+w};
  f.pc.forEach(c=>add(c,W.prod/f.pc.length));
  f.dir.forEach(p=>add(persons[p[0]],W.dir/f.dir.length));
  f.cast.forEach(p=>add(persons[p[0]],W.cast/f.cast.length));
  add(LANG[f.lang],W.lang);
  f.set.forEach(c=>add(c,W.set/f.set.length));
  const tot=Object.values(s).reduce((a,b)=>a+b,0)||1;
  const top=Object.entries(s).sort((a,b)=>b[1]-a[1]||(f.pc.includes(b[0])-f.pc.includes(a[0])));
  return{code:top[0]?.[0],conf:top[0]?top[0][1]/tot:0}}
function why(f){const cnt=a=>{const m={};a.map(cn).filter(c=>c&&c!='-').forEach(c=>m[c]=(m[c]||0)+1);return Object.entries(m).map(([c,n])=>(flag(c)||c)+(n>1?'×'+n:'')).join(' ')};
  return[['Production',cnt(f.pc)],['Director',cnt(f.dir.map(p=>persons[p[0]]))],['Cast',cnt(f.cast.map(p=>persons[p[0]]))],['Language',cnt([LANG[f.lang]])],['Setting',cnt(f.set)]]
    .filter(x=>x[1]).map(([k,v])=>`<span class="sig"><b>${k}</b> ${v}</span>`).join('')}
function rows(){const y=$('#year').value,incR=$('#rew').checked;
  return diary.filter(d=>d.wd.slice(0,4)==y&&(incR||!d.rew)).map(d=>{const f=films[d.uri],o=cn(over[d.uri]);
    if(!f||f.miss)return{d,f:null,code:o||'??',conf:o?1:0,man:!!o};
    const sc=score(f);return{d,f,code:o||sc.code||'??',conf:o?1:sc.conf,man:!!o}})}
if($('#token')){
$('#token').value=token;$('#token').onchange=e=>{token=e.target.value.trim();LS.set('lb_token',token)};
$('#file').onclick=e=>{e.target.value=''};
$('#file').onchange=async e=>{const f=e.target.files[0];if(!f)return;
  try{status(`Reading ${f.name}…`);importAny(await f.text())}catch(err){status('Could not read that file: '+err.message)}};
}
function importFull(rs){diary=[];films={};persons={};over={};const have=new Set();let n=0,nf=0;
  const pp=s=>(s||'').split('|').filter(Boolean).map(x=>{const a=x.split('~');persons[a[0]]=a[2]||'-';return[+a[0],a[1]]});
  for(const r of rs){const u=r['Letterboxd URI'];if(!u)continue;const wd=r['Watched Date'];
    if(!have.has(u+'|'+wd)){diary.push({uri:u,name:r.Name,year:+r.Year,rating:r.Rating,rew:r.Rewatch==='Yes',wd});have.add(u+'|'+wd);n++}
    if(+r['TMDB ID']){films[u]={id:+r['TMDB ID'],title:r['TMDB title'],poster:r.Poster||'',pc:(r['Production countries']||'').split('|').filter(Boolean),lang:r.Language,dir:pp(r.Directors),cast:pp(r.Cast),set:(r.Setting||'').split('|').filter(Boolean)};nf++}
    if(r['Country override'])over[u]=r['Country override']}
  LS.set('lb_diary',diary);LS.set('lb_films',films);LS.set('lb_persons',persons);LS.set('lb_over',over);
  fc='';render();status(`Loaded ${n} diary entries and ${nf} films with TMDB data, covering ${Object.keys(lastCnt).filter(c=>c!=='??').length} countries. No lookup needed.`)}
if($('#token')){
$('#full').onclick=e=>{e.target.value=''};
$('#full').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{status(`Reading ${f.name}…`);importAny(await f.text())}catch(err){status('Could not read that file: '+err.message)}};
$('#exportfull').onclick=()=>{const q2=s=>'"'+String(s==null?'':s).replace(/"/g,'""')+'"',
  pk=a=>(a||[]).map(p=>[p[0],String(p[1]).replace(/[|~]/g,' '),persons[p[0]]||'-'].join('~')).join('|');
  const H=['Name','Year','Watched Date','Rating','Rewatch','Letterboxd URI','TMDB ID','TMDB title','Poster','Production countries','Language','Directors','Cast','Setting','Country override'];
  const out=[H.join(',')].concat(diary.map(d=>{const f=films[d.uri],ok=f&&!f.miss;
    return[q2(d.name),d.year,d.wd,d.rating,d.rew?'Yes':'',q2(d.uri),ok?f.id:'',ok?q2(f.title):'',ok?q2(f.poster||''):'',ok?f.pc.join('|'):'',ok?f.lang:'',ok?q2(pk(f.dir)):'',ok?q2(pk(f.cast)):'',ok?f.set.join('|'):'',over[d.uri]||''].join(',')}));
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([out.join('\n')],{type:'text/csv'}));a.download='letterboxd-full-data.csv';a.click()};
$('#sync').onclick=sync;
$('#weights').innerHTML='<span style="align-self:center;color:var(--mute)">Signal weights</span>'+Object.keys(WL).map(k=>`<label class="w">${WL[k]} <input type="range" min="0" max="5" step="0.5" value="${W[k]}" data-w="${k}"><output>${W[k]}</output></label>`).join('');
$('#weights').oninput=e=>{const k=e.target.dataset.w;if(!k)return;W[k]=+e.target.value;e.target.nextElementSibling.textContent=W[k];LS.set('lb_w',W);render()};
}
