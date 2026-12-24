// SPDX-License-Identifier: MPL-2.0
// Menu, pages and search of « Our API next to CIG's » (api-comparison.fr.html and .en.html, made by
// scripts/api-comparison.mjs). Nothing here calls the API: the pages need neither the game nor a token.
const T = {
	fr: {
		copy: "Copier",
		copied: "Copié",
		copyRefused: "Copie refusée",
		hint: "Tape un nom de CIG, le nôtre, ou un mot français. Exemple : shields, soif, gear.",
		nothing: "Rien à ce nom. Essaie un mot plus court.",
		more: (n) => `${n} autres résultats. Précise ta recherche.`,
	},
	en: {
		copy: "Copy",
		copied: "Copied",
		copyRefused: "Copy refused",
		hint: "Type a CIG name, ours, or an English word. Example: shields, thirst, gear.",
		nothing: "Nothing with this name. Try a shorter word.",
		more: (n) => `${n} more results. Type a longer search.`,
	},
}[document.documentElement.lang];
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const arts=$$('article'),side=$('#side'),menu=$('#menu'),dlg=$('#dlg'),q=$('#q'),res=$('#res');
for(const td of $$('.stack td'))td.dataset.l=td.closest('table').rows[0].cells[td.cellIndex].textContent;
const close=()=>{side.classList.remove('open');menu.setAttribute('aria-expanded','false')};
const show=(id,mark)=>{
  let el=id?document.getElementById(id):null,a=el?.closest('article');
  if(!a){a=arts[0];el=null}
  for(const x of arts)x.hidden=x!==a;
  const cur=$(`#side a[href="#${id}"]`)||$(`#side a[href="#${a.dataset.p}"]`);
  for(const l of $$('#side a'))l===cur?l.setAttribute('aria-current','page'):l.removeAttribute('aria-current');
  close();for(const h of $$('.hit'))h.classList.remove('hit');
  if(!el||el.tagName==='H1')scrollTo(0,0);
  else{const d=el.closest('details');if(d)d.open=true;if(mark)el.classList.add('hit');el.scrollIntoView({block:mark?'center':'start'})}
};
const route=()=>{const h=location.hash.slice(1);show(h,/^(r\d|a-)/.test(h))};
addEventListener('hashchange',route);
document.addEventListener('click',e=>{const l=e.target.closest('a[href^="#"]');if(!l)return;if(dlg.open)dlg.close();if(l.hash===location.hash)route()});
menu.onclick=()=>menu.setAttribute('aria-expanded',String(side.classList.toggle('open')));
for(const b of $$('.copy'))b.onclick=async()=>{try{await navigator.clipboard.writeText(b.nextElementSibling.textContent);b.textContent=T.copied}catch{b.textContent=T.copyRefused}setTimeout(()=>b.textContent=T.copy,1600)};
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[_\s\u00a0]+/g,' ');
const idx=[];
for(const a of arts){const p=a.querySelector('h1').textContent;let sec='';
  for(const n of a.querySelectorAll('h1,h2,tbody tr,.acts li')){
    if(/^H/.test(n.tagName)){if(n.tagName==='H2')sec=n.textContent;idx.push({id:n.id,t:n.textContent,k:'',w:p,n:norm(n.textContent),r:1});continue}
    if(n.tagName==='LI'){idx.push({id:n.id,t:n.children[0].textContent,k:'c',u:n.children[1].textContent,w:p,n:norm(n.textContent),r:2});continue}
    const c=n.cells,us=n.querySelector('td.us');
    idx.push({id:n.id,t:c[0].textContent,k:c[0].classList.contains('cig')?'c':'',u:us&&us!==c[0]?us.textContent:'',uc:1,w:sec?p+', '+sec:p,n:norm(n.textContent),r:0});
  }}
let on=0;
const draw=()=>{
  const w=norm(q.value).trim(),ws=w.split(' ').filter(Boolean);on=0;res.textContent='';
  if(!w){const p=document.createElement('p');p.textContent=T.hint;res.append(p);return}
  const m=idx.filter(i=>ws.every(x=>i.n.includes(x))).map(i=>[(norm(i.t).includes(w)?0:norm(i.u||'').includes(w)?1:3)+i.r*.5,i]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
  res.textContent='';
  if(!m.length){const p=document.createElement('p');p.textContent=T.nothing;res.append(p);return}
  m.slice(0,40).forEach((i,k)=>{const a=document.createElement('a');a.href='#'+i.id;if(!k)a.className='on';
    const c=document.createElement(i.k?'code':'span');c.className=i.k;c.textContent=i.t;a.append(c);
    if(i.u){a.append(' ');const u=document.createElement(i.uc?'code':'span');if(i.uc)u.className='u';u.textContent=i.u;a.append(u)}
    const s=document.createElement('small');s.textContent=i.w;a.append(s);res.append(a)});
  if(m.length>40){const p=document.createElement('p');p.textContent=T.more(m.length-40);res.append(p)}
};
const open=()=>{if(!dlg.open)dlg.showModal();q.select();draw()};
$('#find').onclick=open;$('#x').onclick=()=>dlg.close();dlg.onclick=e=>{if(e.target===dlg)dlg.close()};
q.oninput=draw;
q.onkeydown=e=>{const l=[...res.querySelectorAll('a')];if(e.key==='Enter'&&l[on]){e.preventDefault();l[on].click()}
  if(/^Arrow(Up|Down)$/.test(e.key)&&l.length){e.preventDefault();l[on].classList.remove('on');on=(on+(e.key==='ArrowDown'?1:l.length-1))%l.length;l[on].classList.add('on');l[on].scrollIntoView({block:'nearest'})}};
addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();open()}});
route();
// The other language opens on the same page. The row numbers are the same in both.
const other=$('#lang');addEventListener('hashchange',()=>{other.hash=location.hash});other.hash=location.hash;
