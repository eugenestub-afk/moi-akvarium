#!/bin/sh
# Сохранить прошлую версию игры: old/make.sh НОМЕР КОММИТ. Перед этим допиши название новой версии в конец списка VERS в index.html
# Старая версия живёт в своих ключах oldN-aquarium-*, при первом входе туда копируются аквариумы игрока. Основные сохранения она не трогает.
cd "$(dirname "$0")/.." && git show "$2:index.html" | N="$1" python3 -c '
import os,sys
n=os.environ["N"];s=sys.stdin.read();k="old"+n+"-aquarium-";s=s.replace("my-aquarium-",k).replace("href=\"icon.png\"","href=\"../icon.png\"")
q=chr(39);s=s.replace("location.href="+q+"old/"+q+"+","location.href="+q+q+"+") # список версий внутри старой версии: файлы лежат рядом
i=s.find("const VERS=[") # список версий: первые N названий из новой игры
if i>=0:
  t=open("index.html").read();j=t.index("const VERS=[")+12;l=t[j+1:t.index("];",j)-1].split(q+","+q)
  s=s[:i]+"const VERS=["+",".join(q+x+q for x in l[:int(n)])+s[s.index("];",i):]
copy="""<script>
try{const to="KEY",from="my-aquarium-",get=k=>JSON.parse(localStorage.getItem(from+k)||"null"),put=(k,v)=>localStorage.setItem(to+k,JSON.stringify(v));
if(!localStorage.getItem(to+"accounts")){const a=get("accounts")||{cur:"1",list:[{id:"1",name:"",c:0}]};a.list=a.list.filter(q=>!q.ban);
for(const q of a.list){const s=get(q.id);if(s){if(NUM<2)s.fish=(s.fish||[]).filter(f=>f.kind!=="wear");put(q.id,s)}}put("accounts",a)}}catch{}
addEventListener("DOMContentLoaded",()=>{const add=p=>{if(!p)return;const a=document.createElement("a");a.href="../";a.className="oldv";a.textContent="Версия NUM. Вернуться в новую";p.append(a)};add(document.querySelector("main"));add(document.querySelector("#dAcc .in"))});
</script>
<style>.oldv{position:absolute;left:14px;bottom:14px;z-index:2;padding:8px 12px;border-radius:12px;background:#fffdf5;color:#0b3040;font-weight:700;font-size:15px;text-decoration:none;box-shadow:0 3px #0003}.in .oldv{position:static;justify-self:start}.zen .oldv{display:none}</style>
""".replace("KEY",k).replace("NUM",n)
assert s.count("</head>")==1
sys.stdout.write(s.replace("</head>",copy+"</head>"))' > "old/$1.html"
