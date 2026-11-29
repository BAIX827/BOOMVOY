// 后台: one page, served at /admin. The admin password is kept in this tab only (sessionStorage).
export const ADMIN_PAGE = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>BoomVoy 后台</title>
<style>
:root{--bg:#fbfaf6;--surface:#fffefa;--line:#ded9ce;--ink:#18221b;--ink3:#50584f;--accent:#24452d;--soft:#eaf2c8;--warn:#b4432f;color-scheme:light dark}
@media (prefers-color-scheme:dark){:root{--bg:#1c1c1e;--surface:#262628;--line:#3a3a3c;--ink:#f2f2ef;--ink3:#a9aea6;--accent:#a6cf55;--soft:#2f3a22;--warn:#ff8a73}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif}
main{max-width:980px;margin:0 auto;padding:24px 16px 64px}h1{font-size:24px;margin:0 0 4px}.muted{color:var(--ink3);font-size:13px}
.card{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:16px;margin-top:16px}
.row{display:flex;flex-wrap:wrap;gap:12px;align-items:center}.grow{flex:1}
.bar{height:10px;border-radius:5px;background:var(--line);overflow:hidden}.bar>i{display:block;height:100%;background:var(--accent)}
.big{font-size:28px;font-weight:700;font-variant-numeric:tabular-nums}
input{font:inherit;color:inherit;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:6px 10px;width:110px}
button{font:inherit;cursor:pointer;border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:8px;padding:6px 12px;min-height:36px}
button.primary{background:var(--accent);color:var(--bg);border-color:var(--accent)}button.danger{color:var(--warn)}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}th,td{text-align:left;padding:8px 6px;border-bottom:1px solid var(--line);vertical-align:middle}
th{font-size:13px;color:var(--ink3);font-weight:600}.wrap{overflow-x:auto}.off{opacity:.55}.tag{font-size:12px;padding:1px 6px;border-radius:6px;background:var(--soft)}
div.who{display:flex;gap:10px;align-items:center;min-width:200px}.av{flex:none;width:36px;height:36px;border-radius:50%;object-fit:cover;background:var(--soft);display:grid;place-items:center;font-size:18px}
#login{max-width:360px;margin:15vh auto}#login input{width:100%;margin:12px 0}
</style></head><body>
<form id="login" class="card" hidden><h1>BoomVoy 后台</h1><p class="muted">输入后台密码（只记在这个标签页里）。</p>
<input id="pw" type="password" autocomplete="current-password" placeholder="后台密码"><button class="primary" style="width:100%">进入</button><p id="loginErr" class="muted"></p></form>
<main id="app" hidden>
<div class="row"><div class="grow"><h1>BoomVoy 后台</h1><div class="muted" id="sub"></div></div><button id="refresh">刷新</button><button id="logout">退出</button></div>
<section class="card"><div class="row"><div class="grow"><div class="muted">本月 AI 花费 / 全局上限</div><div class="big" id="spent"></div></div>
<label>每月上限 $ <input id="cap" type="number" min="0" step="1"></label><label>新用户默认额度 $ <input id="ulimit" type="number" min="0" step="0.5"></label><label>AI 模型 <select id="tier"><option value="low">省钱（gpt-4o-mini）</option><option value="normal">正常（gpt-4.1-mini）</option></select></label><button class="primary" id="saveLimits">保存</button></div>
<div class="bar" style="margin-top:12px"><i id="capbar"></i></div><p class="muted" id="capnote"></p></section>
<section class="card"><h2 style="margin:0 0 8px;font-size:17px">用户</h2><div class="wrap"><table><thead><tr><th>账号</th><th>已用 / 额度</th><th>最近使用</th><th>备注</th><th></th></tr></thead><tbody id="users"></tbody></table></div></section>
<section class="card"><h2 style="margin:0 0 8px;font-size:17px">本月按功能</h2><div class="wrap"><table><thead><tr><th>功能</th><th>模型</th><th>次数</th><th>花费</th></tr></thead><tbody id="kinds"></tbody></table></div></section>
</main>
<script>
const KIND={text:'文字（笔记、翻译、提问、出题）',voice:'按住说话',live:'上课实时转录'};
const $=id=>document.getElementById(id), money=n=>'$'+(Number(n)||0).toFixed(2);
let token=sessionStorage.getItem('sp-admin')||'';
async function call(path,body){const r=await fetch(path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body&&JSON.stringify(body)});const d=await r.json().catch(()=>({}));if(r.status===401){logout();throw Error('密码不对');}if(!r.ok)throw Error(d.error&&d.error.message||'没成功');return d;}
function logout(){token='';sessionStorage.removeItem('sp-admin');$('app').hidden=true;$('login').hidden=false;}
function when(t){if(!t)return'—';const d=new Date(t);return d.toLocaleDateString()+' '+d.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});}
function esc(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}
function render(o){$('sub').textContent=o.month+' · '+o.users.length+' 位用户';$('spent').textContent=money(o.monthSpent)+' / '+money(o.monthlyCap);
$('cap').value=o.monthlyCap;$('ulimit').value=o.userLimit;$('tier').value=o.tier||'low';const p=o.monthlyCap?Math.min(100,o.monthSpent/o.monthlyCap*100):100;$('capbar').style.width=p+'%';
$('capnote').textContent=o.monthSpent>=o.monthlyCap?'已到上限：所有人的 AI 功能暂停到下个月（或调高上限）。':'到上限时所有人的 AI 功能自动暂停。';
$('users').innerHTML=o.users.map(u=>{const lim=u.allowance==null?o.userLimit:u.allowance;const av=u.avatar&&/^data:image\\/(jpeg|png);base64,/.test(u.avatar)?'<img class="av" alt="" src="'+esc(u.avatar)+'">':'<span class="av" aria-hidden="true">🐸</span>';const id=esc(u.email||u.id.slice(0,18)+'…');return '<tr class="'+(u.disabled?'off':'')+'"><td><div class="who">'+av+'<div>'+(u.name?'<b>'+esc(u.name)+'</b><div class="muted">'+id+'</div>':id)+(u.disabled?' <span class="tag">已停用</span>':'')+'<div class="muted">'+when(u.created)+' 加入</div></div></div></td><td>'+money(u.used)+' / '+money(lim)+(u.allowance==null?' <span class="muted">默认</span>':'')+'</td><td>'+when(u.seen)+'</td><td>'+esc(u.note)+'</td><td><div class="row"><button data-a="limit" data-id="'+esc(u.id)+'">改额度</button><button data-a="reset" data-id="'+esc(u.id)+'">清零</button><button data-a="note" data-id="'+esc(u.id)+'">备注</button><button class="danger" data-a="toggle" data-off="'+(u.disabled?1:0)+'" data-id="'+esc(u.id)+'">'+(u.disabled?'恢复':'停用')+'</button></div></td></tr>';}).join('')||'<tr><td colspan="5" class="muted">还没有人登录。</td></tr>';
$('kinds').innerHTML=o.byKind.map(k=>'<tr><td>'+(KIND[k.kind]||k.kind)+'</td><td class="muted">'+esc(k.model)+'</td><td>'+k.count+'</td><td>'+money(k.cost)+'</td></tr>').join('')||'<tr><td colspan="4" class="muted">本月还没有花费。</td></tr>';}
async function load(){render(await call('/admin/api'));$('login').hidden=true;$('app').hidden=false;}
$('login').onsubmit=async e=>{e.preventDefault();token=$('pw').value.trim();sessionStorage.setItem('sp-admin',token);try{await load();}catch(err){$('loginErr').textContent=err.message;}};
$('refresh').onclick=()=>load().catch(e=>alert(e.message));$('logout').onclick=logout;
$('saveLimits').onclick=async()=>{try{render(await call('/admin/api/limits',{monthlyCap:$('cap').value,userLimit:$('ulimit').value,tier:$('tier').value}));}catch(e){alert(e.message);}};
$('users').onclick=async e=>{const b=e.target.closest('button');if(!b)return;const id=b.dataset.id;let body={id};
if(b.dataset.a==='limit'){const v=prompt('这个人的额度（美元），留空 = 用默认额度');if(v===null)return;body.allowance=v.trim()===''?null:Number(v);}
if(b.dataset.a==='reset'){if(!confirm('把这个人已用的清零？'))return;body.resetUsed=true;}
if(b.dataset.a==='note'){const v=prompt('备注（比如名字）');if(v===null)return;body.note=v;}
if(b.dataset.a==='toggle')body.disabled=b.dataset.off!=='1';
try{render(await call('/admin/api/user',body));}catch(err){alert(err.message);}};
if(token)load().catch(()=>logout());else logout();
</script></body></html>`;
