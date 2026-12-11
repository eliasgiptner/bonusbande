import { bankSearch, bankKnown, bankName, bankKey, bankGroup, siblings } from "./lib/banks.js";
import { iso, esc, color, imgSrc, fmt, eur, eur2, pct, addM, num, same, safe, dd as daysBetween, age as ageAt, openBy, condDue, payoutDue, cancelFrom } from "./lib/util.js";
import { checkEligibility, ageTxt, schufaLevel } from "./lib/eligibility.js";
import { FAQ, FAQ_QUELLEN, FAQ_STAND } from "./lib/faq.js";
import { zinsCalc } from "./lib/zins.js";
import { readJSON, writeJSON, keepBackup, validState } from "./lib/storage.js";
import { sanitizeState } from "./lib/sanitize.js";
import { initAuth, currentUser, signUp, signIn, signOut, deleteAccount, saveProfile, nameFree, pushPublicKey, pushSave, pushForget, pull, push, pickPrivate, PRIVATE_KEYS, niceError, resetPassword, changePassword, RECOVERY, LINK_ERROR } from "./lib/cloud.js";
import * as CM from "./lib/community.js";
import { feeText, feeShort, feeForAge, feeKnown } from "./lib/fee.js";
import { TYPES as PTYPES, normParts, partLabel, partWhen, partsState, isCheck, partReminders, partsDueNow, pushReminders } from "./lib/parts.js";
import { IMPRESSUM, DATENSCHUTZ, OWNER } from "./lib/legal.js";
import { spendeBetrag, paypalLink, SPENDE_IBAN, spendeFaellig } from "./lib/spende.js";
import { pushAskDue, pushAskNext } from "./lib/pushask.js";
import { withRefParts, refMet, refDue, REF_WHEN, pauseLead, pauseDate, openReferrals, wpAskDate, WP_ASKS } from "./lib/werber.js";
var C=CM.C;

/* Spruch beim Start */
var QUOTES=[
/* Bisherige */
"The sky’s the limit.","Geduld ist eine Tugend.","Kleinvieh macht auch Mist.","Wer plant, kassiert.","Small steps, big rewards.","Ordnung ist das halbe Geld.","Jede Frist im Blick.","Stay patient, stay paid.","Langsam, aber sicher zum nächsten Bonus.","Fristen sind auch nur Termine.",
/* Sprichwörter, leicht verbogen */
"Wer rastet, der rostet.","Hüte dich vor Opportunitätsverlusten.","Der frühe Vogel fängt die Prämie.","Morgenstund hat Prämie im Mund.","Wer zuletzt kündigt, lacht am besten.","Reden ist Silber, Prämie ist Gold.","In der Ruhe liegt die Prämie.","Ohne Fleiß kein Preis. Ohne Frist keine Prämie.","Steter Tropfen füllt das Konto.","Eine Prämie kommt selten allein.","Hätte, hätte, Geldeingangskette.","Das Glück ist mit den Fristbewussten.","Es ist noch kein Prämienprofi vom Himmel gefallen.","Wer den Cent nicht ehrt, ist der Prämie nicht wert.","Gut Ding will Weile haben. Und zwei Geldeingänge.","Erst die Frist, dann das Vergnügen.","Aufgeschoben ist nicht aufgehoben. Außer bei Fristen.","Eine Prämie im Monat hält den Dispo fern.","Zeit ist Geld. Fristen auch.","Von nichts kommt nichts.","Übung macht den Prämienprofi.",
/* Eigene */
"Andere sammeln Briefmarken.","Heute schon Neukunde gewesen?","Neukunde ist ein Lebensgefühl.","Geld liegt auf der Straße. Oder auf dem Girokonto.","Mitnehmen ist auch eine Strategie.","Die Bank gibt. Du nimmst. Fair ist fair.","Wer A sagt, muss auch Geldeingang sagen."];
/* Zufälliger Spruch, aber nicht zweimal hintereinander derselbe */
var QUOTE=(function(){var last=-1;try{last=Number(localStorage.getItem("praemio-spruch"));}catch(e){}var i=Math.floor(Math.random()*QUOTES.length);if(i===last)i=(i+1)%QUOTES.length;try{localStorage.setItem("praemio-spruch",String(i));}catch(e){}return QUOTES[i];})();
/* Browserleiste oben exakt in der Hintergrundfarbe der App */
function syncBar(){var c=getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();if(c)document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.setAttribute("content",c);});}
syncBar();try{matchMedia("(prefers-color-scheme: dark)").addEventListener("change",syncBar);}catch(e){}
document.getElementById("sq").textContent=QUOTE;var T0=Date.now();

/* ---------- Grundlagen ---------- */
var KEY="praemien-planer-v2",OLD="praemien-planer-v1",APPV=typeof __APP_VERSION__!=="undefined"?__APP_VERSION__:"dev";
var COLORS=["#c15f3c","#5e7f5c","#3f6e8c","#8a5a83","#b07d1a","#2f7a72","#a0522d","#5f6a9a"];
var STAGES=[
{t:"Eröffnung begonnen",k:"open",h:"Antrag abschließen bis",b:"Konto eröffnet"},
{t:"Bedingungen erfüllen",k:"frist",h:"Bedingungen erfüllen bis",b:"Bedingungen erfüllt"},
{t:"Warten auf Prämie",k:"payout",h:"Prämie erwartet am",b:"Prämie erhalten"},
{t:"Warten bis Kündigung möglich",k:"cancel",h:"Kündigung möglich ab",b:"Konto gekündigt"},
{t:"Erledigt",k:null,h:"",b:""}];
var EV={open:"Eröffnung abschließen",frist:"Bedingungen erfüllen (letzter Tag)",payout:"Prämie wird erwartet",cancel:"Konto kann gekündigt werden"};
var todayIso=iso(new Date()),MONTH=todayIso.slice(0,7);
function dd(x){return daysBetween(x,todayIso);}
function age(b){return ageAt(b,todayIso);}
function when(t){return new Date(t).toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"});}
function monthName(){return new Date().toLocaleDateString("de-DE",{month:"long",year:"numeric"});}

/* ---------- Startzustand ---------- */
/* Nur die eigenen Daten der Person liegen hier. Pool, Zinsen, Freunde, Ranking,
   Werbelinks und Chat kommen aus der Datenbank (siehe lib/community.js). */
function fresh(){
return {v:2,seedV:9,
profile:{onboarded:false,cap:0,capVis:"me",zins:false,zcap:5000,zmon:6,first:"",last:"",name:"",birth:"",photo:"",tax:"",history:[]},
items:[],used:{},known:{}};}

var UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var LOAD_WARN="";var S=load();
function load(){
var raw=null;try{raw=localStorage.getItem(KEY);}catch(e){}
if(raw){var st=null;try{st=JSON.parse(raw);}catch(e){}
if(validState(st)){keepBackup(KEY);var old=(st.seedV||0)<9;st=upgrade(st);if(old)writeJSON(KEY,st);return st;}
/* Kaputter Stand: nicht überschreiben, sondern beiseitelegen, damit nichts verloren geht */
try{localStorage.setItem(KEY+"-kaputt-"+Date.now(),raw);}catch(e){}LOAD_WARN="Deine gespeicherten Daten waren beschädigt. Eine Kopie liegt sicher, die App startet neu.";}
var s=fresh();
var o=readJSON(OLD);if(o){s.profile.name=o.name||"";s.items=(o.items||[]).map(function(i){i.poolId="";return i;});}
return s;}
/* Ältere gespeicherte Stände auf die neuen Felder bringen, ohne Eingaben zu verlieren.
   Ab Version 9 fliegen die Beispieldaten des Prototyps raus (erfundene Personen, Aktionen, Chats). */
function upgrade(s){
var P=s.profile=s.profile&&typeof s.profile==="object"?s.profile:{};
if(P.name&&!P.first){var nn=String(P.name).trim().split(/\s+/);P.first=nn.shift()||"";P.last=nn.join(" ");}
if(P.cap==null){P.cap=Number(P.liq)||0;P.capVis=P.liq?"friends":"me";}
/* sanitizeState entfernt alles Unbekannte, auch die Beispieldaten des Prototyps (Version < 9),
   und bringt jedes Feld in ein sicheres Format */
var out=sanitizeState(s);if(!out.profile.first)out.profile.onboarded=false;out.seedV=9;return out;}
function save(){syncPauses();var cu=currentUser();if(cu){if(!S._sync||S._sync.uid!==cu.id)S._sync={uid:cu.id,version:0};S._sync.dirty=true;CHANGES++;schedulePush();}if(!writeJSON(KEY,S)&&!save.warned){save.warned=true;toast("Speichern fehlgeschlagen. Ist der Speicher voll oder ein privates Fenster aktiv?");}}

/* ---------- Personen, Ranking, Pool ---------- */
function me(){var P=S.profile;return{id:"me",name:P.name||"Du",photo:P.photo,color:"#c15f3c"};}
function myId(){var u=currentUser();return u?u.id:"";}
function friends(){return C.people.filter(function(p){return p.rel==="friend";});}
function person(id){if(!id||id==="me"||id===myId())return me();
return C.people.filter(function(p){return p.id===id;})[0]||C.ranking.filter(function(p){return p.id===id;})[0]||{id:id,name:"Unbekannt"};}
function offer(id){return id?C.pool.filter(function(o){return o.id===id;})[0]||(typeof ADM!=="undefined"?ADM.q:[]).filter(function(o){return o.id===id;})[0]:null;}
function pool(){return C.pool.filter(function(o){return o.status==="ok"&&(!o.until||o.until>=todayIso);});}
function poolColor(o){var i=0,s=String(o&&o.bank||"");for(var k=0;k<s.length;k++)i=(i*31+s.charCodeAt(k))>>>0;return COLORS[i%COLORS.length];}
/* Ranking kommt fertig sortiert aus der Datenbank (ich + Freunde, laufender Monat) */
function rankPos(id){if(id==="me")id=myId();for(var i=0;i<C.ranking.length;i++)if(C.ranking[i].id===id)return i+1;return 0;}
function rankOf(id){if(id==="me")id=myId();return C.ranking.filter(function(r){return r.id===id;})[0]||null;}
function motm(){var r=C.ranking[0];return r&&r.score>0&&C.ranking.length>1?r:null;}
function pcolor(u){if(u.color&&/^#/.test(u.color))return u.color;var i=0,s=String(u.id||u.name||"");for(var k=0;k<s.length;k++)i=(i*31+s.charCodeAt(k))>>>0;return COLORS[i%COLORS.length];}
function av(u,s){s=s||36;var st="width:"+s+"px;height:"+s+"px;font-size:"+Math.round(s*.42)+"px";
var ph=imgSrc(u.photo);if(ph)return'<img class="av" src="'+esc(ph)+'" alt="" style="'+st+'">';
return'<span class="av" style="'+st+';background:'+color(pcolor(u))+'">'+esc((String(u.name||"?").trim().charAt(0)||"?").toUpperCase())+'</span>';}
function nameOf(u){return u.me||u.id==="me"?"Du":u.name;}

/* ---------- Berechtigungs-Checker ---------- */
function check(o){return checkEligibility(o,{profile:S.profile,items:S.items,today:todayIso});}
function rank(c){return c.ok?(c.warn?1:0):2;}

/* ---------- Icons (eigene Linien-Icons) ---------- */
var I={
todo:'<path d="M9.5 6.5h10M9.5 12h10M9.5 17.5h10"/><path d="M4 6.5l1.2 1.2L7.4 5.3M4 12l1.2 1.2 2.2-2.4M4 17.5l1.2 1.2 2.2-2.4"/>',
cal:'<rect x="3.5" y="5" width="17" height="15.5" rx="3.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
com:'<circle cx="9" cy="8.8" r="3.3"/><path d="M3 19.5c.7-3.2 3-5 6-5s5.3 1.8 6 5"/><path d="M15.5 5.7a3.2 3.2 0 0 1 0 6.2M17.5 14.6c1.8.6 3 2.2 3.5 4.9"/>',
acc:'<circle cx="12" cy="8.3" r="3.8"/><path d="M4.5 20c.9-3.8 3.7-5.8 7.5-5.8s6.6 2 7.5 5.8"/>',
plus:'<path d="M12 5v14M5 12h14"/>',
arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>',
doc:'<path d="M14 3.5H7.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8z"/><path d="M14 3.5V8h4.5M12 11v6M9 14h6"/>',
spark:'<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
trophy:'<path d="M8 4.5h8V9a4 4 0 0 1-8 0z"/><path d="M8 6.5H5.5V8A2.8 2.8 0 0 0 8 10.8M16 6.5h2.5V8a2.8 2.8 0 0 1-2.5 2.8M12 13v3.5M8.5 20h7M9.5 16.5h5"/>',
cam:'<path d="M4 8.7A1.7 1.7 0 0 1 5.7 7h2.1l1.5-2h5.4l1.5 2h2.1A1.7 1.7 0 0 1 20 8.7v8.6a1.7 1.7 0 0 1-1.7 1.7H5.7A1.7 1.7 0 0 1 4 17.3z"/><circle cx="12" cy="12.8" r="3.2"/>',
shield:'<path d="M12 3.5l7 2.6v5.5c0 4.3-3 7.6-7 8.9-4-1.3-7-4.6-7-8.9V6.1z"/><path d="M9 12l2.1 2.1L15 10.2"/>',
chat:'<path d="M5.2 5h13.6A1.7 1.7 0 0 1 20.5 6.7v8.6A1.7 1.7 0 0 1 18.8 17H10l-4.5 3.5V17h-.3a1.7 1.7 0 0 1-1.7-1.7V6.7A1.7 1.7 0 0 1 5.2 5z"/>',
mail:'<rect x="3.5" y="5.5" width="17" height="13" rx="3"/><path d="M4.5 7.5l7.5 5.5 7.5-5.5"/>',
link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
heart:'<path d="M12 19.5s-7.5-4.4-7.5-10A4.1 4.1 0 0 1 12 7.2a4.1 4.1 0 0 1 7.5 2.3c0 5.6-7.5 10-7.5 10z"/>',
check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',
thumb:'<path d="M7.5 10.5V20H4.5v-9.5zM7.5 10.5l3.8-6.5c1.5 0 2.5 1.2 2.2 2.7l-.6 3h5.2a2 2 0 0 1 2 2.3l-1.1 6.2a2 2 0 0 1-2 1.8H7.5"/>',
x:'<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
alert:'<path d="M12 8v5M12 16.5v.01"/><circle cx="12" cy="12" r="8.5"/>',
back:'<path d="M15 5l-7 7 7 7"/>',
chev:'<path d="M9.5 5.5l6.5 6.5-6.5 6.5"/>',
ext:'<path d="M14 4h6v6M20 4l-9 9M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
send:'<path d="M12 19V5M6 11l6-6 6 6"/>',
bell:'<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
rank:'<path d="M5 20v-6h4v6M10 20V9h4v11M15 20v-8h4v8M3.5 20h17"/>',
help:'<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.5a2.5 2.5 0 0 1 4.8.8c0 1.7-2.4 2.2-2.4 3.7M12 16.8v.01"/>',
search:'<circle cx="6.5" cy="16" r="3.5"/><circle cx="17.5" cy="16" r="3.5"/><path d="M10 16h4M3.2 15l2.3-8.2A2 2 0 0 1 9.5 7.3V14M20.8 15l-2.3-8.2a2 2 0 0 0-4 .5V14"/>',
trend:'<path d="M4 17l5-5 3.5 3.5L20 8"/><path d="M15 8h5v5"/>',
lock:'<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
reset:'<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4"/>'};
function ic(n,s,w){s=s||20;return'<svg class="i" width="'+s+'" height="'+s+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(w||1.8)+'" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+I[n]+'</svg>';}
function mono(name,c,s){s=s||42;return'<span class="mono" style="width:'+s+'px;height:'+s+'px;background:'+color(c)+'">'+esc(String(name||"?").trim().charAt(0).toUpperCase())+'</span>';}
function badge(c){return c.ok?(c.warn?'<span class="bdg wa"><i></i>'+(c.grp?'Bitte prüfen':'Profil ergänzen')+'</span>':'<span class="bdg ok"><i></i>Berechtigt</span>'):'<span class="bdg no"><i></i>Nicht berechtigt</span>';}
function sec(t,r){return'<div class="sec"><span>'+t+'</span>'+(r!=null?'<span>'+r+'</span>':'')+'</div>';}
function dueTxt(d){return d<0?(d===-1?'seit gestern überfällig':'seit '+(-d)+' Tagen überfällig'):d===0?'heute':d===1?'morgen':'in '+d+' Tagen';}
function dueCls(d){return d<0?'no':d<=3?'wa':'mu';}
function gcal(a,k,e){var dt=e?e.date:a[k],d0=dt.replace(/-/g,""),d1=iso(new Date(new Date(dt+"T00:00:00").getTime()+864e5+36e5)).replace(/-/g,"");
return"https://calendar.google.com/calendar/render?action=TEMPLATE&text="+encodeURIComponent(a.bank+": "+(e?e.label:EV[k]))+"&dates="+d0+"/"+d1+"&details="+encodeURIComponent((a.cond||"")+"\nAus Prämio");}
function remLink(a,k,e){return'<a class="rem" href="'+esc(gcal(a,k,e))+'" target="_blank" rel="noopener" aria-label="In Google Kalender eintragen" title="In Google Kalender eintragen">'+ic("bell",17)+'</a>';}
function breakdown(u,lt){var c=lt?"chip lt":"chip",n=function(k){return Number(u[k])||0;};return'<div class="chips"><span class="'+c+'">'+n("done")+' geschafft</span><span class="'+c+'">'+n("helped")+'× geholfen</span><span class="'+c+'">'+n("added")+(n("added")===1?' Aktion':' Aktionen')+' gemeldet</span><span class="'+c+'">'+n("active")+(n("active")===1?' Beitrag':' Beiträge')+'</span></div>';}

var LIQ=[[0,"keine Angabe"],[500,"bis 500 €"],[1000,"bis 1.000 €"],[2500,"bis 2.500 €"],[5000,"mehr als 2.500 €"]];
function liqTxt(v){for(var i=0;i<LIQ.length;i++)if(LIQ[i][0]===Number(v||0))return LIQ[i][1];return"keine Angabe";}
var BST=["Angefragt","Hat zugesagt","Geld erhalten","Zurücküberwiesen"],BCL=["wa","ac","ok","mu"];
function needsMoney(a){return /geldeingang|gehaltseingang|lohn|überweisung|eingang/i.test(a.cond||"");}
function needAmt(a){var m=String(a.cond||"").match(/(\d[\d.]*)\s*€/);return m?Number(m[1].replace(/\./g,"")):0;}
/* ---------- Tab-Leiste ---------- */
function buildNav(){var T=[["cal","search","Fokus"],["todo","todo","Aktionen"]];if(S.profile.zins)T.push(["zins","trend","Zinsen"]);T.push(["com","com","Community"],["acc","acc","Konto"]);
var inc=C.people.filter(function(p){return p.rel==="incoming";}).length;
document.getElementById("nav").innerHTML=T.map(function(t){var dot=t[0]==="com"&&inc;return'<button data-a="tab" data-v="'+t[0]+'" class="'+(typeof tab!=="undefined"&&tab===t[0]?"on":"")+'"'+(dot?' aria-label="'+t[2]+', '+inc+(inc===1?' neue Anfrage':' neue Anfragen')+'"':'')+'>'+ic(t[1],23,1.7)+t[2]+(dot?'<span class="nd"></span>':'')+'</button>';}).join("");}
buildNav();

/* ---------- Seite: Aktionen ---------- */
var FOLD={wait:false,done:false,pr:false,wb:false};
/* Ab wann bei der Bank wieder Neukunde: Kündigung + Sperrfrist. null = Kündigungsdatum fehlt */
function freeAt(a){var c=a.cancelled||a.cancel;return c?iso(addM(c,Number(a.lock)||0)):null;}
function itemRow(a){var st=STAGES[a.stage],dt=st.k?a[st.k]:"",sd=a.sd||0,d0=dt?dd(dt):null,sub=dt?st.h+' '+fmt(dt)+(isEst(a,st.k)?' (geschätzt)':''):esc(a.cond);
if(a.stage===4){var f=freeAt(a);sub=f?'Wieder Neukunde ab '+fmt(f):'Kündigungsdatum fehlt';}
var h='<button class="it" data-a="edit" data-v="'+a.id+'">'+mono(a.bank,a.color)+'<div class="m"><div class="t">'+esc(a.bank)+'</div><div class="s">'+sub+'</div></div><div class="rt"><span class="amt">'+eur(a.amount)+'</span>'+(dt&&a.stage<2?'<span class="due '+dueCls(d0)+'" style="font-size:12px">'+dueTxt(d0)+'</span>':'')+'</div>';
h+=progBar(a);
h+='</button>';
/* Wischen: nach rechts = nächster Schritt, nach links = einen Schritt zurück */
var nx=condOpen(a)?"Erst alle Bedingungen erfüllen":a.stage<4?STAGES[a.stage].b:"",bk=a.stage>0?'Zurück: „'+esc(STAGES[a.stage-1].b)+'“ aufheben':(a.poolId?'Zurück in die Aktionsliste':'Entfernen');
return'<div class="swr" data-id="'+a.id+'"><div class="swb"><span class="swl">'+(nx?ic(condOpen(a)?"lock":"check",18,2.2)+esc(nx):'')+'</span><span class="swrt">'+bk+ic(a.stage>0?"reset":"x",18,2)+'</span></div>'+h+'</div>';}
/* Leere Abschnitte zeigen nur die Überschrift */
function group(list){return list.length?'<div class="grp">'+list.map(itemRow).join("")+'</div>':'';}
function renderTodo(){var by=function(n){return S.items.filter(function(a){return a.stage===n;});};
var h='<div class="addw"><button class="add" data-a="offers" aria-label="Neue Aktion starten">'+ic("plus",28,2.2)+'</button></div>';
if(!S.items.length){document.getElementById("p-todo").innerHTML=h+'<p class="note" style="text-align:center;margin-top:24px">Noch keine Aktionen. Tippe auf das Plus, um loszulegen.</p>';return;}
h+=sec("Konto eröffnen",by(0).length)+group(by(0));
h+=sec("Bedingungen erfüllen",by(1).length)+group(by(1));
/* Erledigte Aktionen warten, bis man wieder Neukunde ist; danach verschwinden sie hier (bleiben im Konto unter „Deine Banken“) */
var w2=by(2),w3=by(3),w4=by(4).filter(function(a){var f=freeAt(a);return !f||f>todayIso;}),n=w2.length+w3.length+w4.length;
h+='<details class="wfold" data-fold="wait"'+(FOLD.wait?' open':'')+'><summary class="sec"><span>Warten '+ic("chev",15)+'</span><span>'+n+'</span></summary>';
h+=sec("Bis zur Prämie",w2.length).replace('class="sec"','class="sec sub"')+group(w2)+sec("Bis zur Kündigung",w3.length).replace('class="sec"','class="sec sub"')+group(w3)+sec("Bis du wieder Neukunde bist",w4.length).replace('class="sec"','class="sec sub"')+group(w4)+'</details>';
document.getElementById("p-todo").innerHTML=h;}
/* ---------- Seite: Kalender ---------- */
var calM=new Date(),selDay=null;calM.setDate(1);
/* Termine je Aktion. Eröffnung und Bedingungs-Frist nur, solange der Schritt noch offen ist;
   im Schritt „Bedingungen erfüllen“ dazu Erinnerungen für jede offene Bedingung (partReminders). */
function events(){var r=[];S.items.forEach(function(a){["open","frist","payout","cancel"].forEach(function(k){if(a[k]&&(k!=="open"||a.stage===0)&&(k!=="frist"||a.stage<=1))r.push({date:a[k],color:a.color,bank:a.bank,label:EV[k],a:a,k:k});});
if(a.stage===1&&a.parts&&a.parts.length)partReminders(a.parts,a.pd,a.opened||todayIso,todayIso,a.frist,a.pdt).forEach(function(x){r.push({date:x.date,color:a.color,bank:a.bank,label:x.label,a:a,k:"part"});});});
/* Werber: Tag, an dem die Werber-Prämie da sein sollte */
(C.referrals||[]).forEach(function(x){var d=refDue(x.refOk,x.refDays),k=wpKey(x);if(!d||wpById(k))return;var lb="Werber-Prämie für "+x.name+" prüfen";r.push({date:d,bank:x.bank,label:lb,a:{id:k,bank:x.bank,cond:""},k:"wp",act:"wpgot"});});
return r;}
function renderCal(){var ev=events(),mo=calM.getMonth();
var h='<div class="qcard gl"><div class="qt'+(DOCKED?'':' wait')+'">'+esc(QUOTE)+'</div></div><div class="mh"><button class="nb" data-a="cm" data-v="-1" aria-label="Vorheriger Monat">'+ic("back",18)+'</button><b>'+calM.toLocaleDateString("de-DE",{month:"long",year:"numeric"})+'</b><button class="nb" data-a="cm" data-v="1" aria-label="Nächster Monat">'+ic("chev",18)+'</button></div><div class="cal"><div class="grid">';
["Mo","Di","Mi","Do","Fr","Sa","So"].forEach(function(w){h+='<div class="wd">'+w+'</div>';});
var start=(calM.getDay()+6)%7,first=new Date(calM.getFullYear(),mo,1-start);
for(var i=0;i<42;i++){var d=new Date(first.getFullYear(),first.getMonth(),first.getDate()+i),di=iso(d);
if(i>=35&&d.getMonth()!==mo)break;
var dots=ev.filter(function(e){return e.date===di;}).slice(0,4).map(function(e){return'<i style="background:'+color(e.color)+'"></i>';}).join("");
h+='<button class="day'+(d.getMonth()!==mo?' out':'')+(di===todayIso?' today':'')+(di===selDay?' sel':'')+'" data-a="day" data-v="'+di+'"><span>'+d.getDate()+'</span><span class="dots">'+dots+'</span></button>';}
h+='</div></div>';var day=selDay||todayIso,list=ev.filter(function(e){return e.date===day;});
/* Feld unter dem Kalender nur, wenn am gewählten Tag etwas zu tun ist */
if(list.length){h+='<div class="grp" style="margin-top:14px">';
list.forEach(function(e){h+='<button class="it" data-a="'+(e.act||'edit')+'" data-v="'+esc(e.a.id)+'">'+mono(e.bank,e.color,36)+'<div class="m"><div class="t">'+esc(e.bank)+'</div><div class="s">'+esc(e.label)+'</div></div>'+remLink(e.a,e.k,e)+'</button>';});
h+='</div>';}var td=todos();
/* Nichts mehr zu eröffnen und keine Bedingungen offen: „Start“ führt direkt zur Prämien-Liste */
var busy=S.items.some(function(a){return a.stage===0||a.stage===1;});
if(!busy)h+='<button class="cta pri" data-a="offers">Start</button>';
else h+='<button class="cta pri'+(td.length?' go':'')+'" data-a="'+(td.length?'deck':'offers')+'">Weitermachen'+(td.length?' <span class="tg ac gn" style="margin-left:2px">'+td.length+'</span>':'')+'</button>';
document.getElementById("p-cal").innerHTML=h;}

/* Was man jetzt tun kann: als Karteikarten zum Durchblättern */
function todos(){var r=[];S.items.forEach(function(a){var t=null,d=null,x="";
if(a.stage===0){t="Konto-Eröffnung abschließen";d=a.open;x=refOf(a)?"Über "+refOf(a).name+" eröffnen":"";}
else if(a.stage===1&&partsDueNow(a.parts,a.pd,a.opened,todayIso,a.pdt)){t="Bedingungen erfüllen";d=a.frist;}
else if(a.stage===2&&a.payout&&a.payout<=todayIso){t="Prüfen, ob die Prämie da ist";d=a.payout;}
else if(a.stage===3&&a.cancel&&a.cancel<=todayIso){t="Konto kündigen";d=a.cancel;}
if(t)r.push({a:a,t:t,d:d,x:x});});
r.sort(function(p,q){return(p.d||"9999")<(q.d||"9999")?-1:1;});return r;}
var FROMDECK=false;
function openDeck(){var td=todos();
var h=H("Weitermachen")+'<p class="note" style="margin-top:-8px">Wisch durch, was du jetzt tun kannst. Tipp auf eine Karte für alle Details.</p><div class="deck" id="deck">';
td.forEach(function(x,i){var a=x.a,sd=a.sd||0;h+='<button class="kc gl" data-a="deckitem" data-v="'+a.id+'"><div style="display:flex;align-items:center;gap:12px;width:100%">'+mono(a.bank,a.color,44)+'<div style="flex:1"><div class="t">'+esc(a.bank)+'</div><div class="s">Prämie '+eur(a.amount)+'</div></div></div>';
h+='<div class="kt">'+x.t+'</div>';
if(x.d){var dd0=dd(x.d);h+='<div><span class="due '+dueCls(dd0)+'">'+(dd0<0?'Frist '+dueTxt(dd0):'Fällig '+dueTxt(dd0))+'</span><span class="s"> · '+fmt(x.d)+'</span></div>';}
h+='<div class="s" style="font-size:14px">'+esc(a.cond)+'</div>';
h+=progBar(a,'margin:0');
if(x.x)h+='<div class="s" style="color:var(--ac)">'+esc(x.x)+'</div>';
h+='<div class="kf">Details öffnen '+ic("chev",16)+'</div></button>';});
h+='</div><div class="dnav"><button class="nb" data-a="dmove" data-v="-1" aria-label="Vorherige Karte">'+ic("back",18)+'</button><span id="dcnt" class="s">1 von '+td.length+'</span><button class="nb" data-a="dmove" data-v="1" aria-label="Nächste Karte">'+ic("chev",18)+'</button></div>';
sheet(h);var dk=document.getElementById("deck");dk.addEventListener("scroll",function(){var c=document.getElementById("dcnt");if(c)c.textContent=(deckIdx()+1)+" von "+td.length;},{passive:true});}
function deckIdx(){var dk=document.getElementById("deck");if(!dk||!dk.children.length)return 0;var w=dk.children[0].getBoundingClientRect().width+12;return Math.max(0,Math.min(dk.children.length-1,Math.round(dk.scrollLeft/w)));}
/* ---------- Seite: Zinshopping ---------- */
/* Zinsen in m Monaten: Neukundenzins bis max-Betrag für n Monate, sonst Grundzins */
function zinsRows(){var P=S.profile,cap=Number(P.zcap)||0,m=Number(P.zmon)||6;
return C.rates.map(function(t){var o=pool().filter(function(x){return same(x.bank,t.bank);})[0],run=S.items.filter(function(a){return same(a.bank,t.bank)&&a.stage<4;})[0],
started=o&&S.items.some(function(a){return a.poolId===o.id;}),c=o&&!started?check(o):null,prem=c&&c.ok?Number(o.amount)||0:0,z=zinsCalc(t,cap,m);
return{t:t,o:o,run:run,prem:prem,z:z,tot:z+prem};});}
function countUp(el,to,dur){if(!el)return;if(matchMedia("(prefers-reduced-motion: reduce)").matches){el.textContent=eur2(to);return;}var t0=performance.now();(function f(now){var k=Math.min(1,(now-t0)/dur),e=1-Math.pow(1-k,3);el.textContent=eur2(to*e);if(k<1)requestAnimationFrame(f);})(t0);}
function renderZins(){var P=S.profile;
var h='<h1>Zinshopping</h1><div class="box zcal"><div class="row" style="gap:10px"><div><label for="zc" style="margin-top:0">Verschiebbares Kapital</label><input id="zc" type="number" inputmode="decimal" value="'+esc(P.zcap||"")+'" placeholder="5000"></div><div style="flex:.8"><label for="zm" style="margin-top:0">Zeitraum</label><select id="zm">'+[3,6,9,12].map(function(m){return'<option value="'+m+'"'+(Number(P.zmon)===m?' selected':'')+'>'+m+' Monate</option>';}).join("")+'</select></div></div><div id="zhead"></div></div><div id="zr"></div>';
document.getElementById("p-zins").innerHTML=h;zinsResults(true);}
function zinsResults(anim){var P=S.profile,cap=Number(P.zcap)||0,m=Number(P.zmon)||6,rows=zinsRows(),best=rows.slice().sort(function(a,b){return b.tot-a.tot;}),byZ=rows.slice().sort(function(a,b){return b.z-a.z;}),mx=byZ.length?byZ[0].z||1:1;
if(!rows.length){document.getElementById("zhead").innerHTML="";document.getElementById("zr").innerHTML='<div class="grp" style="margin-top:14px"><div class="muted">Noch keine Zinsdaten. Sobald das Prämio-Team Tagesgeld-Angebote einträgt, siehst du hier, wo dein Geld am meisten bringt.</div></div>';return;}
var b0=best[0];document.getElementById("zhead").innerHTML=b0?'<div class="zbig"><div class="lab">Bestes Gesamtangebot für dich</div><div class="zv" id="zv">'+eur2(anim?0:b0.tot)+'</div><div class="s">'+esc(b0.t.bank)+' · '+(b0.prem?eur(b0.prem)+' Prämie + ':'')+eur2(b0.z)+' Zinsen in '+m+' Monaten</div></div>':'';
if(anim&&b0)countUp(document.getElementById("zv"),b0.tot,900);
var h=sec("Beste Gesamtangebote","Prämie + Zinsen")+'<div class="grp">';
best.slice(0,5).forEach(function(x,i){h+='<button class="it" data-a="tgopen" data-v="'+x.t.id+'"><span class="rkn'+(i<3?' r'+(i+1):'')+'">'+(i+1)+'</span>'+mono(x.t.bank,COLORS[i%COLORS.length],38)+'<div class="m"><div class="t">'+esc(x.t.bank)+(x.run?'<span class="tg ac">Aktion läuft</span>':x.prem?'<span class="tg ac">+ Prämie</span>':'')+'</div><div class="s">'+(x.prem?eur(x.prem)+' Prämie + ':'')+eur2(x.z)+' Zinsen</div></div><span class="amt" style="color:var(--ok)">+'+eur2(x.tot)+'</span></button>';});
h+='</div>'+sec("Tagesgeld im Vergleich",m+" Monate · "+eur(cap))+'<div class="grp">';
byZ.forEach(function(x){h+='<button class="it" data-a="tgopen" data-v="'+x.t.id+'">'+mono(x.t.bank,"#64748b",36)+'<div class="m"><div class="t">'+esc(x.t.bank)+'</div><div class="s">'+pct(x.t.r)+(x.t.n?' für '+x.t.n+' Mon., danach '+pct(x.t.r2):' ohne Befristung')+'</div><div class="zb"><i style="width:'+(x.z/mx*100).toFixed(1)+'%"></i></div></div><span class="amt">'+eur2(x.z)+'</span></button>';});
h+='</div><div class="box zinfo"><div class="zi">'+ic("lock",18)+'<span>Einlagen sind in der EU pro Bank und Person bis 100.000 € gesetzlich abgesichert.</span></div><div class="zi">'+ic("doc",18)+'<span>Zinsen sind Kapitalerträge. Bis 1.000 € im Jahr bleiben sie mit Freistellungsauftrag steuerfrei.</span></div><div class="zi">'+ic("alert",18)+'<span>Zinsen können sich jederzeit ändern, Neukundenzinsen gelten oft nur bis zu einem Höchstbetrag. Prüf die Konditionen immer auf der Website der Bank.'+(ratesAge()?' Stand: '+ratesAge()+'.':'')+'</span></div></div>';
document.getElementById("zr").innerHTML=h;}
function ratesAge(){var t=C.rates.map(function(r){return r.at||"";}).sort().pop();return t?fmt(t.slice(0,10)):"";}
function openTg(id){var t=C.rates.filter(function(x){return x.id===id;})[0];if(!t)return;var P=S.profile,cap=Number(P.zcap)||0,x=zinsRows().filter(function(r){return r.t.id===id;})[0];
var h='<div style="display:flex;align-items:center;gap:14px;margin:10px 4px 16px">'+mono(t.bank,"#64748b",52)+'<div><div style="font-size:24px;font-weight:700;letter-spacing:-.02em">'+esc(t.bank)+'</div><div class="s">Tagesgeld'+(t.at?' · Stand '+fmt(t.at.slice(0,10)):'')+'</div></div></div>';
h+='<div class="grp"><div class="kv"><span>Neukundenzins</span><span>'+pct(t.r)+(t.n?' für '+t.n+' Monate':' ohne Befristung')+'</span></div><div class="kv"><span>Danach</span><span>'+pct(t.r2)+'</span></div><div class="kv"><span>Höchstbetrag</span><span>'+(t.max?eur(t.max):'kein Limit')+'</span></div></div>';
h+=sec("Was du mit "+eur(cap)+" bekommst")+'<div class="grp">'+[3,6,9,12].map(function(m){return'<div class="kv"><span>'+m+' Monate</span><span>'+eur2(zinsCalc(t,cap,m))+'</span></div>';}).join("")+'</div>';
if(x&&x.run)h+='<p class="note">Du hast bei '+esc(t.bank)+' schon eine laufende Prämienaktion. Das Tagesgeld kannst du oft direkt im selben Konto eröffnen.</p>';
if(x&&x.prem)h+='<div class="btns"><button class="btn pri" data-a="offer" data-v="'+x.o.id+'">Prämie ansehen</button></div>';sheet(h);}
/* ---------- Seite: Community (Ranking + Hilfe) ---------- */
function needLogin(what){return'<div class="box" style="text-align:center;padding:26px 18px"><span class="ico ac" style="width:56px;height:56px;margin:0 auto">'+ic("com",26)+'</span><div class="t" style="margin-top:12px;font-size:18px">Mit Konto geht mehr</div><p class="s" style="margin:6px 0 16px">'+what+'</p><button class="btn pri" data-a="login">Anmelden oder Konto erstellen</button></div>';}
/* Reihenfolge: Absahner des Vormonats, meine Freunde (mit Punkten), Chat, Hilfe */
function renderCom(){var h='<h1>Community</h1>';
h+=currentUser()?absHtml()+friendsHtml():needLogin("Folge deinen Freunden, seht, wer am meisten Prämien abgesahnt hat, und helft euch gegenseitig bei den Aktionen.");
h+=helpHtml();document.getElementById("p-com").innerHTML=h;}
function lastMonthName(){var d=new Date();return new Date(d.getFullYear(),d.getMonth()-1,1).toLocaleDateString("de-DE",{month:"long",year:"numeric"});}
/* Wer hat im Vormonat mit Prämien am meisten Geld gemacht (ich + Freunde, kommt aus der Datenbank) */
function absHtml(){var m=C.absahner;
if(!m)return'<div class="box" style="display:flex;gap:12px;align-items:center"><span class="ico ac">'+ic("trophy",20)+'</span><div><div class="t">Prämien-Absahner des Monats</div><div class="s">Im '+lastMonthName()+' hat noch niemand aus deinem Kreis eine Prämie abgehakt.</div></div></div>';
return'<button class="hero" data-a="who" data-v="'+esc(m.me?"me":m.id)+'" style="width:100%;text-align:left;border:0;font:inherit;cursor:pointer"><div class="hl">'+ic("trophy",18)+'Prämien-Absahner des Monats</div><div class="who">'+av(m.me?me():m,60)+'<div style="flex:1;min-width:0"><div class="hn">'+esc(m.me?"Du":nameOf(m))+'</div><div class="hm">'+esc(lastMonthName())+' · unter Freunden</div></div><div class="pts" style="flex:none"><b style="white-space:nowrap">'+eur(m.amount)+'</b><span style="white-space:nowrap">'+m.done+(m.done===1?' Prämie':' Prämien')+'</span></div></div></button>';}
function friendsHtml(){var none=!friends().length,inc=C.people.filter(function(u){return u.rel==="incoming";}).length;
return sec("Meine Freunde")+'<div class="grp"><button class="it" data-a="friends"><span class="ico ac">'+ic(none?"plus":"com",20,none?2.2:undefined)+'</span><div class="m"><div class="t">'+(none?'Freunde finden':'Freunde')+'</div><div class="s">'+(inc?'<span style="color:var(--ac);font-weight:600">'+inc+(inc===1?' neue Anfrage':' neue Anfragen')+'</span>':none?'Allein ist es hier ziemlich leer. Such nach den Namen deiner Freunde.':'Folgen, Anfragen annehmen, Freunde einladen')+'</div></div><span class="chev">'+ic("chev",18)+'</span></button></div>';}
function helpHtml(){return'<div class="grp" style="margin-top:18px">'+
'<button class="it" data-a="helplist"><span class="ico ac">'+ic("chat")+'</span><div class="m"><div class="t">Chat</div><div class="s">Frag deine Freunde, alle Nutzer oder das Prämio-Team</div></div><span class="chev">'+ic("chev",18)+'</span></button>'+
'<button class="it" data-a="help"><span class="ico">'+ic("help")+'</span><div class="m"><div class="t">Hilfe</div><div class="s">Häufige Fragen und so funktioniert Prämio</div></div><span class="chev">'+ic("chev",18)+'</span></button></div>';}
function openHelp(){sheet(H("Hilfe")+'<div class="grp">'+
'<button class="it" data-a="faq" data-v="|help"><span class="ico">'+ic("doc")+'</span><div class="m"><div class="t">Häufige Fragen</div><div class="s">Schufa, Steuern, ist das legal? Ehrlich erklärt</div></div><span class="chev">'+ic("chev",18)+'</span></button>'+
'<button class="it" data-a="intro"><span class="ico">'+ic("help")+'</span><div class="m"><div class="t">So funktioniert Prämio</div><div class="s">Die Einführung noch einmal ansehen</div></div><span class="chev">'+ic("chev",18)+'</span></button></div>');}
var SCOPE="f";
async function openHelpList(){if(!currentUser()){sheet(authHtml("sheet"));return;}
sheet(H("Fragen")+'<div class="muted">Lädt …</div>');
var n={};try{var r=await Promise.all([CM.messageCounts("friends"),CM.messageCounts("public")]);[r[0],r[1]].forEach(function(m){for(var k in m)n[k]=(n[k]||0)+m[k];});}catch(e){}
var h=H("Fragen")+'<p class="note" style="margin-top:-8px">Worum geht es? Danach wählst du, wen du fragst.</p><div class="grp">';
var list=pool();if(!list.length)h+='<div class="muted">Noch keine Aktionen im Pool</div>';
list.forEach(function(o){var ms=n[o.id]||0;
h+='<button class="it" data-a="ask" data-v="'+o.id+'">'+mono(o.bank,poolColor(o))+'<div class="m"><div class="t">'+esc(o.bank)+'</div><div class="s">'+eur(o.amount)+' Prämie · '+ms+(ms===1?' Beitrag':' Beiträge')+'</div></div><span class="chev">'+ic("chev",18)+'</span></button>';});
var ot=n[CM.OTHER]||0;h+='</div><div class="grp" style="margin-top:14px"><button class="it" data-a="ask" data-v="'+CM.OTHER+'"><span class="ico">'+ic("chat")+'</span><div class="m"><div class="t">Zu einem anderen Thema fragen</div><div class="s">Alles, was zu keiner Aktion passt · '+ot+(ot===1?' Beitrag':' Beiträge')+'</div></div><span class="chev">'+ic("chev",18)+'</span></button></div>';if(!document.getElementById("ov").classList.contains("hide"))sheet(h);}
/* Zweiter Schritt: wen fragen? */
function openAsk(id){var oth=id===CM.OTHER,o=oth?null:offer(id);if(!oth&&!o)return;
function row(v,ico,t,sub,ac){return'<button class="it" data-a="askto" data-v="'+v+'|'+esc(id)+'"><span class="ico'+(ac?' ac':'')+'">'+ic(ico)+'</span><div class="m"><div class="t">'+t+'</div><div class="s">'+sub+'</div></div><span class="chev">'+ic("chev",18)+'</span></button>';}
sheet(backBtn("helplist","Alle Themen")+H(oth?"Anderes Thema":esc(o.bank))+'<p class="note" style="margin-top:-8px">Wen möchtest du fragen?</p><div class="grp">'+
row("f","com","Freundeskreis","Nur Leute, denen du folgst, sehen deine Frage",true)+row("p","chat","Öffentlich","Alle Nutzer sehen die Frage, von dir nur den Namen")+row("t","mail","Prämio-Team","Fehler, Fragen zur App, Feedback. Nur das Team liest mit")+'</div>');}
function openWho(id){var u=rankOf(id)||person(id),isMe=id==="me"||id===myId(),uid=isMe?myId():id;
sheet('<div style="text-align:center;padding:6px 0 12px">'+av(isMe?me():u,72)+'<h1 style="margin:12px 0 2px">'+esc(isMe?"Du":u.name)+'</h1></div>'+(u.score!=null?'<div id="whub" data-u="'+esc(uid)+'">'+hub(u,null)+'</div>':'')+'<div id="wport" data-u="'+esc(uid)+'"></div>');
if(u.score!=null)whoStats(uid,isMe,u);whoLinks(uid,isMe,u);}
/* Profil-Übersicht: in der Mitte, was die Person insgesamt mit Prämio verdient hat; außen ihr Monat und wie viele Leute sie geworben hat.
   Die Summe kommt aus der Datenbank (nur Pool-Aktionen, sichtbar für Freunde); bei dir selbst aus deinen eigenen Aktionen. */
function hub(u,s){var n=function(k){return Number(u[k])||0;},t=function(k,v,l){return'<div class="ht ht'+k+'"><b>'+v+'</b><span>'+l+'</span></div>';},r=s?Number(s.recruited)||0:null;
return'<div class="hub">'+t("a",n("done"),"geschafft")+t("b",n("helped")+'×',"geholfen")+'<div class="hc"><b>'+(s?eur(Number(s.amount)||0):'…')+'</b><span>mit Prämio verdient</span></div>'+t("c",n("added"),n("added")===1?'Aktion gemeldet':'Aktionen gemeldet')+t("d",n("active"),n("active")===1?'Beitrag':'Beiträge')+t("e",r==null?'…':r,r===1?'Person geworben':'Leute geworben')+'</div><p class="note" style="text-align:center;margin-top:8px">Außen: '+esc(monthName())+' · Mitte und unten: insgesamt</p>';}
async function whoStats(uid,isMe,u){var s=await CM.personStats(uid),e=document.getElementById("whub");if(!e||e.dataset.u!==uid)return;
if(!s){e.innerHTML='<div class="box">'+breakdown(u,true)+'</div>';return;}/* vor Migration 0022: wie bisher */
if(isMe)s.amount=S.items.filter(function(x){return x.stage>=3;}).reduce(function(n,x){return n+(Number(x.amount)||0);},0);
e.innerHTML=hub(u,s);}
/* Werbelink-Portfolio im Profil: je Bank ein Link. Sichtbar für Freunde (beim Prämio-Team für alle), das regelt die Datenbank. */
async function whoLinks(uid,isMe,u){var el=function(){var e=document.getElementById("wport");return e&&e.dataset.u===uid?e:null;};
if(!currentUser()||!CM.HAS_BANKREFS||!uid)return;
var fr=isMe||u.dev||friends().some(function(p){return p.id===uid;}),first=String(u.name||"").split(" ")[0];
if(!fr){el().innerHTML=sec("Werbelinks")+'<p class="note">Werbelinks sehen nur Freunde. Folge '+esc(first)+', dann siehst du hier, bei welchen Banken '+esc(first)+' dich werben kann.</p>';return;}
el().innerHTML=sec("Werbelinks")+'<div class="muted">Lädt …</div>';
var list=[];if(isMe)list=Object.keys(C.bankRefs).map(function(k){return C.bankRefs[k];}).sort(function(a,b){return a.bank.localeCompare(b.bank);});
else try{list=await CM.bankRefsOf(uid);}catch(e){list=[];}
var e=el();if(!e)return;
var h=sec("Werbelinks",list.length||"");
if(!list.length)h+='<div class="grp"><div class="muted">'+(isMe?'Du hast noch keine Werbelinks hinterlegt.':esc(first)+' hat noch keine Werbelinks hinterlegt.')+'</div></div>';
else h+='<div class="grp">'+list.map(function(r){var k=r.kind||"link",lk=k==="link"?safe(r.code):"",f=freeTxt(r.free),
sub=k==="einzeln"?'Eigener Link je Person, wird beim Auswählen zugeteilt':k==="nachtraeglich"?'Kein Link: meldet dich nach der Eröffnung':k==="angabe"?'Bei der Eröffnung angeben: '+esc(r.code||'frag nach'):esc(lk?host(lk):r.code);
return'<div class="it flat wl">'+mono(r.bank,poolColor(r),36)+'<div class="m"><div class="t">'+esc(r.bank)+'</div><div class="s">'+sub+(f?' · '+f:'')+'</div></div>'+(lk?'<a class="pill" href="'+esc(lk)+'" target="_blank" rel="noopener noreferrer">Öffnen</a>':'')+((k==="link"||k==="angabe")&&r.code?'<button class="pill" data-a="copy" data-v="'+esc(r.code)+'">Kopieren</button>':'')+'</div>';}).join("")+'</div>';
if(isMe)h+='<p class="note">Ändern kannst du sie unter Konto → Deine Banken.</p>';
e.innerHTML=h;}
/* Werben je Bank: Art, Link(s), Limit. Was die Bank vorgibt (Prämio-Team), ist fest. */
var KIND_T={link:"Ein Link für alle",einzeln:"Eigener Link je Person",nachtraeglich:"Nachträglich melden",angabe:"Angabe bei der Eröffnung"},
KIND_S={link:"Ein Link oder Code, den alle nutzen können.",einzeln:"Die Bank gibt dir für jede Person einen eigenen Link oder Code. Leg sie hier ab, die App teilt jedem Freund beim Auswählen einen zu.",nachtraeglich:"Es gibt keinen Link. Wählt dich ein Freund, sagt dir die App Bescheid, sobald er eröffnet hat. Dann meldest du ihn selbst bei der Bank.",angabe:"Es gibt keinen Link. Die Person gibt bei der Eröffnung deine Angaben an, zum Beispiel deinen Namen oder deine Kundennummer."},
PER_T={monat:"pro Monat",quartal:"pro Quartal",jahr:"pro Jahr",gesamt:"insgesamt"},BREF=null,
/* Auswahl beim Werben: Link und Code sind für die Datenbank dieselbe Art, unterscheiden sich nur darin, was man einträgt */
REFOPTS=[["link","link","Link für alle","Ein Link, über den beliebig viele eröffnen können."],["code","link","Code für alle","Ein Code, den deine Freunde beim Antrag eingeben. Beliebig viele können ihn nutzen."],
["einzeln","einzeln","Eigener Link je Person","Die Bank gibt dir für jede Person einen eigenen Link. Leg sie hier ab, die App teilt jedem Freund beim Auswählen einen zu."],["einzelnc","einzeln","Eigener Code je Person","Die Bank gibt dir für jede Person einen eigenen Code. Leg sie hier ab, die App teilt jedem Freund beim Auswählen einen zu."],
["nachtraeglich","nachtraeglich","Nachträglich melden","Es gibt keinen Link und keinen Code. Nach der Eröffnung deines Freundes stellst du den Antrag bei der Bank (Formular, App oder Filiale). Die App sagt dir Bescheid, sobald er eröffnet hat."],
["angabe","angabe","Angabe beim Antrag","Es gibt keinen Link. Dein Freund gibt beim Antrag deine Angaben an, zum Beispiel deinen Namen oder deine Kundennummer."]];
/* Vorauswahl: Was der Werber schon gespeichert hat, sonst Link oder Code laut Bank (pc, Migration 0021) */
function refOpt(kind,r,pc){if(kind==="link")return r&&r.code?(!safe(r.code)?"code":"link"):pc?"code":"link";if(kind==="einzeln"){var cs=r&&r.codes||[];return cs.length?(cs.every(function(c){return !safe(c.code);})?"einzelnc":"einzeln"):pc?"einzelnc":"einzeln";}return kind;}
/* Vorausgefüllt aus den Bedingungen der Bank (bank_info): kleines Funkeln statt Hinweistext. Tippen erklärt es. */
function preTag(){return'<span class="pretag" data-a="prehint" role="button" tabindex="0" aria-label="Von Prämio vorausgefüllt">'+ic("spark",14,1.8)+'</span>';}
/* Was gespeichert wird: nur, was von der Vorgabe der Bank abweicht (null = Vorgabe übernehmen, 0 = unbegrenzt) */
function brefOwn(ru,k){var p=ru.pre,mx=BREF.max===""||BREF.max==null?"":Math.max(0,Math.round(Number(BREF.max))||0),per=BREF.period||"jahr",om;
if(p.max!==null){var m=mx===""?0:mx;om=m===p.max&&(m===0||per===p.period)?null:m;}else om=mx===""?null:mx;
return{own_kind:p.kind&&k===p.kind?null:k,own_max:om,own_period:per};}
/* Was die Bank laut Bedingungen vorgibt, als Auswahl ("" = keine Vorgabe) und als Name */
function preOpt(ru){return ru&&ru.pre.kind?refOpt(ru.pre.kind,null,ru.pre.code===true):"";}
function optName(o){for(var i=0;i<REFOPTS.length;i++)if(REFOPTS[i][0]===o)return REFOPTS[i][2];return "";}
function optKind(o){for(var i=0;i<REFOPTS.length;i++)if(REFOPTS[i][0]===o)return REFOPTS[i][1];return "link";}
function freeTxt(f){return f===null||f===undefined?'':f>0?'noch '+f+' frei':'gerade voll';}
function openBankRef(bank,keep,ask){var r=C.bankRefs[bankKey(bank)],ru=CM.bankRule(bank);
if(!CM.HAS_KINDS){sheet(H("Werbelink für "+esc(bank))+'<p class="note" style="margin-top:-8px">Deine Freunde sehen ihn in deinem Profil. Bei jeder Aktion von '+esc(bank)+' steht er automatisch in ihrer Werber-Auswahl. Gibt es für eine bestimmte Aktion einen eigenen Link, trägst du den dort ein, sobald dein Konto eröffnet ist. Der geht dann vor.</p>'+
fld("Werbelink oder Code","bcode","text","https://… oder Code",r?r.code:"")+'<p class="note" id="err" style="color:var(--no)"></p><div class="btns">'+(r?'<button class="btn" data-a="brefdel" data-v="'+esc(bank)+'" data-confirm="1"><span data-lbl>Entfernen</span></button>':'<button class="btn" data-a="close">Abbrechen</button>')+'<button class="btn pri" data-a="brefsave" data-v="'+esc(bank)+'">Speichern</button></div>');return;}
if(!keep||!BREF||BREF.bank!==bank){var ownM=!!r&&r.own_max!==null&&r.own_max!==undefined;BREF={bank:bank,kind:ru.kind,opt:refOpt(ru.kind,r,ru.pre.code===true&&ru.pre.kind===ru.kind),code:r?r.code:"",max:ru.max>0?ru.max:"",period:ru.period||"jahr",ext:r?r.ext_used||0:0,add:"",ask:!!ask,preK:!!ru.pre.kind&&!(r&&r.own_kind),preM:ru.pre.max!==null&&!ownM};}
var d=BREF,k=d.kind,o=optKind(d.opt)===k?d.opt:refOpt(k,r,ru.pre.code===true&&ru.pre.kind===k),cod=o==="code"||o==="einzelnc",h;
d.opt=o;
if(d.ask)h='<div style="text-align:center;padding:10px 8px 0"><span class="ico ac" style="width:68px;height:68px;margin:0 auto">'+ic("check",32,2)+'</span><h1 style="margin:16px 0 6px">Konto eröffnet</h1><p style="color:var(--mu);margin:0 0 16px">Ab jetzt kannst du selbst Freunde für '+esc(bank)+' werben. Deine Freunde sehen das in deinem Profil und in ihrer Werber-Auswahl.</p></div>'+sec("Jetzt selbst werben");
else h=H("Werben bei "+esc(bank))+'<p class="note" style="margin-top:-8px">Deine Freunde sehen das in deinem Profil und bei jeder Aktion von '+esc(bank)+' in ihrer Werber-Auswahl. Ein eigener Link für eine bestimmte Aktion geht vor.</p>';
var pz=(C.pauses||{})[bankKey(bank)];if(pz&&!d.ask)h+='<div class="box"><div class="s">'+(pz.from<=todayIso?'Gerade sieht ihn niemand':'Ab '+fmt(pz.from)+' sieht ihn niemand mehr')+', weil du dein Konto bei '+esc(bank)+' bald kündigen kannst. Behältst du es, tipp in deiner Aktion auf „Ich behalte das Konto“.</div></div>';
var ops=REFOPTS,pk=d.preK&&ru.pre.kind===k;
h+='<label>Wie wirbt man bei '+esc(bank)+'?</label>'+'<div class="chs">'+ops.map(function(x){return'<button class="ch'+(o===x[0]?' on':'')+(pk&&o===x[0]?' pre':'')+'" data-a="brefkind" data-v="'+x[0]+'"><span class="chr"><i></i></span><span><span class="t">'+x[2]+(pk&&o===x[0]?preTag():'')+'</span><span class="s" style="display:block">'+x[3]+'</span></span></button>';}).join("")+'</div>';
var po=preOpt(ru);if(po&&o!==po)h+='<div class="box warn" id="brefwarn"><div class="s">Laut den Bedingungen von '+esc(bank)+' ist es <b>„'+esc(optName(po))+'“</b>. Ändere es nur, wenn du sicher bist, dass es bei dir anders ist.</div><button class="btn" style="margin-top:10px" data-a="brefkind" data-v="'+esc(po)+'">Zurück zu „'+esc(optName(po))+'“</button></div>';
if(k==="nachtraeglich"&&known(ru.claimM)&&ru.claimM!==null)h+='<p class="note">Melden musst du ihn innerhalb von '+(Number(ru.claimM)===1?'einem Monat':Number(ru.claimM)+' Monaten')+' nach seiner Eröffnung.</p>';
if(k==="link")h+=cod?fld("Dein Werbecode","bcode","text","z. B. MAX123",d.code):fld("Dein Werbelink","bcode","text","https://…",d.code);
if(k==="angabe")h+=fld("Was soll die Person bei der Eröffnung angeben?","bcode","text","z. B. dein Name und deine Kundennummer",d.code)+'<p class="note">Sehen nur deine Freunde.</p>';
if(k==="einzeln"){var cs=r?r.codes||[]:[];h+=sec(cod?"Deine Codes":"Deine Links",cs.length?cs.filter(function(c){return !c.to;}).length+' frei':'')+'<div class="grp">'+(cs.length?cs.map(function(c){var lk=safe(c.code);return'<div class="it flat">'+'<div class="m"><div class="t" style="word-break:break-all">'+esc(lk?host(lk):c.code)+'</div><div class="s">'+(c.to?'Vergeben an '+esc(c.to)+(c.at?' am '+fmt(c.at):''):'Frei')+'</div></div>'+(c.to?'':'<button class="nb" style="width:32px;height:32px" data-a="bcdel" data-v="'+c.id+'" aria-label="Link löschen">'+ic("x",14)+'</button>')+'</div>';}).join(""):'<div class="muted">'+(cod?'Noch keine Codes.':'Noch keine Links.')+'</div>')+'</div>';
h+='<label>'+(cod?'Neue Codes':'Neue Links')+', einer pro Zeile</label><textarea data-f="badd" rows="3" placeholder="'+(cod?'z. B. MAX123':'https://…')+'">'+esc(d.add)+'</textarea><p class="note" style="margin:4px 4px 0">Kommen mit „Speichern“ dazu.</p>';}
h+=sec("Wie viele darfst du werben?");
h+='<div class="row'+(d.preM?' pre':'')+'" style="gap:8px" id="bmaxrow"><div>'+fld("Höchstens"+(d.preM?preTag():''),"bmax","number","unbegrenzt",d.max)+'</div><div><label>Zeitraum</label><select data-f="bper">'+CM.PERIODS.map(function(x){return'<option value="'+x+'"'+(d.period===x?' selected':'')+'>'+PER_T[x]+'</option>';}).join("")+'</select></div></div><p class="note">Leer lassen, wenn es kein Limit gibt.</p>';
h+=fld("Davon schon außerhalb der App geworben","bext","number","0",d.ext||"")+'<p class="note">Zählt zum Limit im laufenden Zeitraum'+(k==="einzeln"?'. Benutzte Links trägst du einfach nicht ein':'')+'.</p>';
if(r&&r.free!==null&&r.free!==undefined)h+='<p class="note"><b>'+(r.free>0?'Noch '+r.free+' frei.':'Gerade voll: Du stehst bei niemandem in der Auswahl.')+'</b></p>';
h+='<p class="note" id="err" style="color:var(--no)"></p><div class="btns">'+(r&&!d.ask?'<button class="btn" data-a="brefdel" data-v="'+esc(bank)+'" data-confirm="1"><span data-lbl>Entfernen</span></button>':'<button class="btn" data-a="close">'+(d.ask?'Später':'Abbrechen')+'</button>')+'<button class="btn pri" data-a="brefsave" data-v="'+esc(bank)+'">Speichern</button></div>';
sheet(h,keep);
/* Selbst geändert: Funkeln weg */
var mr=document.getElementById("bmaxrow");if(mr)mr.addEventListener("input",function(){mr.classList.remove("pre");mr.querySelectorAll(".pretag").forEach(function(e){e.remove();});},{once:true});}
/* Neue Einzel-Links bzw. -Codes aus dem Feld (einer pro Zeile) und ihre Prüfung; kommen mit „Speichern“ dazu */
function addList(){return String(BREF&&BREF.add||"").split(/\n+/).map(function(x){return x.trim();}).filter(Boolean);}
function addErr(l){if(BREF.opt==="einzelnc")return l.some(function(x){return /^[a-z]+:|^www\./i.test(x);})?"Das sind Links. Wähl oben „Eigener Link je Person“.":"";return l.some(function(x){return !safe(x);})?"Links müssen mit https:// beginnen.":"";}
function brefKeep(){var v=vals();if(!BREF)return;if("bcode" in v)BREF.code=v.bcode;if("bmax" in v&&String(v.bmax)!==String(BREF.max)){BREF.max=v.bmax;BREF.preM=false;}if("bper" in v&&v.bper!==BREF.period){BREF.period=v.bper;BREF.preM=false;}if("bext" in v)BREF.ext=v.bext;if("badd" in v)BREF.add=v.badd;}

/* ---------- Seite: Konto ---------- */
function renderAcc(){var P=S.profile,a=age(P.birth),got=0,open=0;
var Y=todayIso.slice(0,4),later={};S.items.forEach(function(x){var v=Number(x.amount)||0;
if(x.stage>=3){if((x.recv||todayIso).slice(0,4)===Y)got+=v;}else{var py=(x.payout||todayIso).slice(0,4);if(py===Y)open+=v;else if(py>Y)later[py]=(later[py]||0)+v;}});
/* Werber-Prämien zählen mit (auch sie fallen unter die 256-€-Freigrenze) */
(S.wp||[]).concat(S.pr||[]).forEach(function(w){if((w.recv||todayIso).slice(0,4)===Y)got+=Number(w.amount)||0;});
var taxT={yes:"Einkommen über Grundfreibetrag",no:"Einkommen unter Grundfreibetrag","":"Einkommen nicht angegeben"}[P.tax||""];
var h='<div class="prof"><button class="pw pwb" data-a="photomenu" aria-label="Profilbild ändern">'+av(me(),96)+'<span class="camb">'+ic("cam",16,2)+'</span></button><div class="pn">'+esc(P.name||"Dein Profil")+'</div>';
h+='<div class="pbtns"><button class="pill" data-a="settings">'+ic("acc",16)+'Profil und Einstellungen</button></div></div>';
/* Reihenfolge: Summe deiner Prämien, Freunde, dann die Freigrenze. Ohne Steuern (Einkommen unter dem Grundfreibetrag) fällt die Freigrenze ganz weg. */
var top=h;h='';if(P.tax!=="no"){
var G=256,tot=got+open,mx=Math.max(G,tot,1),pc=function(v){return(v/mx*100).toFixed(2)+'%';};
h+=sec("Freigrenze "+Y)+'<div class="box">';
h+='<div class="bw"><div class="bh"><span>Erhalten in '+Y+'</span><b>'+eur(got)+'</b></div><div class="bt"><div class="bs"><i style="width:'+pc(Math.min(got,G))+';background:var(--ac)"></i><i style="width:'+pc(Math.max(got-G,0))+';background:var(--wa)"></i></div><i class="bm" style="left:'+pc(G)+'"></i></div><div class="bc">'+(got<=G?'Noch '+eur(G-got)+' Luft bis zur Freigrenze.':'Freigrenze um '+eur(got-G)+' überschritten.')+'</div></div>';
h+='<div class="bw"><div class="bh"><span>Erhalten + erwartet in '+Y+'</span><b>'+eur(tot)+'</b></div><div class="bt"><div class="bs"><i style="width:'+pc(Math.min(got,G))+';background:var(--ac)"></i><i style="width:'+pc(Math.max(got-G,0))+';background:var(--wa)"></i><i style="width:'+pc(Math.max(Math.min(tot,G)-got,0))+';background:var(--ac);opacity:.35"></i><i style="width:'+pc(Math.max(tot-Math.max(got,G),0))+';background:var(--wa);opacity:.35"></i></div><i class="bm" style="left:'+pc(G)+'"></i></div><div class="bc">'+(tot<=G?'Auch mit allen erwarteten Prämien bleibst du unter der Freigrenze.':'Kommen alle erwarteten Prämien, liegst du '+eur(tot-G)+' darüber.')+'</div></div>';
var lk=Object.keys(later).sort();if(lk.length)h+='<div class="bc" style="margin-top:14px">'+lk.map(function(y){return'Für '+y+' erwartet: <b style="color:var(--ink)">'+eur(later[y])+'</b>, zählt zur Freigrenze '+y+'.';}).join('<br>')+'</div>';
h+='<div class="bc" style="margin-top:16px;padding-top:12px;border-top:1px solid var(--line)">Der Strich markiert die Freigrenze von 256 € pro Jahr. Liegst du darüber, ist der ganze Betrag steuerpflichtig, sofern dein Einkommen über dem Grundfreibetrag liegt.</div></div>';}
var fg=h;h=top+verdientHtml();
h+=fg;
/* Werbe-Art „nachträglich melden“: Wen muss ich bei der Bank melden? */
var tm=(C.referrals||[]).filter(function(x){return x.kind==="nachtraeglich"&&!x.reported;});
if(tm.length){h+=sec("Zu melden",tm.length)+'<div class="grp">'+tm.map(function(x){var late=x.claimUntil&&x.claimUntil<todayIso;
return'<button class="it" data-a="refmenu" data-v="'+esc(x.user)+'|'+esc(x.offer)+'">'+av({id:x.user,name:x.name},36)+'<div class="m"><div class="t">'+esc(x.name)+' · '+esc(x.bank)+'</div><div class="s">'+(x.opened?'Eröffnet am '+fmt(x.opened)+(x.claimUntil?' · <span style="color:var(--'+(late?'no':'wa')+')">melden bis '+fmt(x.claimUntil)+'</span>':''):'Hat dich als Werber gewählt, noch nicht eröffnet')+'</div></div><span class="chev">'+ic("chev",18)+'</span></button>';}).join("")+'</div><p class="note">Diese Freunde haben dich als Werber gewählt. Bei diesen Banken gibt es keinen Link: Du meldest sie nach ihrer Eröffnung selbst bei der Bank. Die Angaben dafür schicken sie dir direkt. Tipp drauf, wenn du das Formular abgeschickt hast.</p>';}
h+=sec("Deine Banken");var BG={run:[],kw:[],lock:[],mine:[]},bseen={},brow=function(bank){var k=bankKey(bank);if(bseen[k]||!currentUser()||!CM.HAS_BANKREFS)return'';bseen[k]=1;var r=C.bankRefs[k];
var ru=CM.HAS_KINDS?CM.bankRule(bank):{kind:"link"},t=!r?(ru.kind!=="link"&&ru.kind!=="einzeln"?'Als Werber eintragen':'Werbelink hinzufügen'):ru.kind==="einzeln"?'Eigene Links je Person':ru.kind==="nachtraeglich"?'Werber: nachträglich melden':ru.kind==="angabe"?'Werber: Angabe bei der Eröffnung':'Werbelink: '+esc(host(safe(r.code))||r.code),f=r?freeTxt(r.free):'';
return'<button class="it bref" data-a="bref" data-v="'+esc(bank)+'">'+ic("link",16)+'<span>'+t+(f?' · '+f:'')+'</span></button>';};
/* Gruppen zum Aufklappen: Aktion läuft, Warten bis Kündigung, Gesperrt für Aktionen, Alltagskonten (selbst eingetragen, noch offen). */
var bdg=function(b){return b?'<span class="bdg '+b[0]+'"><i></i>'+b[1]+'</span>':'';},RUN=["Eröffnen","Bedingungen","Prämie kommt"];
S.items.forEach(function(x){var l=Number(x.lock)||0,ended=x.stage===4||(x.cancel&&x.stage===3&&x.cancel<todayIso),free=ended&&x.cancel?iso(addM(x.cancel,l)):null,g,b;
if(free&&free<=todayIso)return;/* wieder Neukunde: nicht mehr anzeigen */
if(ended){g="lock";b=free?['no','bis ca. '+fmt(free)]:['wa','Datum fehlt'];}
else if(x.stage===3){g="kw";b=x.cancel?(x.cancel<=todayIso?['ok','ab heute']:['mu','ab '+fmt(x.cancel)]):null;}
else{g="run";b=['mu',RUN[x.stage]||RUN[0]];}
BG[g].push('<button class="it" data-a="edit" data-v="'+x.id+'">'+mono(x.bank,x.color,36)+'<div class="m"><div class="t">'+esc(x.bank)+'</div></div>'+bdg(b)+'</button>'+brow(x.bank));});
P.history.forEach(function(x,i){var o=C.pool.filter(function(p){return same(p.bank,x.bank);})[0],l=o?Number(o.lock)||0:NEU_MAX,free=x.closed?iso(addM(x.closed,l)):null;if(free&&free<=todayIso)return;
BG[free?"lock":"mine"].push('<div class="it flat">'+mono(x.bank,"#6b7280",36)+'<div class="m"><div class="t">'+esc(x.bank)+'</div></div>'+bdg(free?['no','bis ca. '+fmt(free)]:null)+'<button class="nb" style="width:32px;height:32px" data-a="hdel" data-v="'+i+'" aria-label="'+esc(x.bank)+(free?' entfernen':' gekündigt?')+'">'+ic("x",14)+'</button></div>'+brow(x.bank));});
h+='<div class="grp kgrp" id="bgrp">'+[["run","Aktion läuft"],["kw","Warten bis Kündigung"],["lock","Gesperrt für Aktionen"],["mine","Alltagskonten"]].map(function(g){var r=BG[g[0]];return r.length?foldRow("bg"+g[0],g[1],'<span class="kn">'+r.length+'</span>',r.join("")):'';}).join("")+
'<button class="it" data-a="hnew"><span class="ico ac" style="width:36px;height:36px">'+ic("plus",18,2.2)+'</span><div class="m"><div class="t" style="color:var(--ac)">Bank hinzufügen</div></div></button></div>';
var mine=C.pool.filter(function(o){return o.by==="me";});
if(mine.length){h+=sec("Meine Einreichungen")+'<div class="grp">';
mine.forEach(function(o){var st={review:['wa','In Prüfung'],ok:['ok','Freigegeben'],rejected:['no','Abgelehnt'],archived:['mu','Archiviert']}[o.status]||['mu',''];h+='<div class="kv"><span>'+esc(o.bank)+' · '+eur(o.amount)+'</span><span class="bdg '+st[0]+'"><i></i>'+st[1]+'</span></div>';});h+='</div>';}
h+=sec("Mehr")+'<div class="grp">'+(C.admin?'<button class="it" data-a="admin"><span class="ico">'+ic("shield")+'</span><div class="m"><div class="t">Admin-Bereich</div><div class="s">Einreichungen prüfen, Nachrichten, Zinsen pflegen</div></div><span class="chev">'+ic("chev",18)+'</span></button>':'')+
'<button class="it" data-a="faq"><span class="ico">'+ic("doc")+'</span><div class="m"><div class="t">Häufige Fragen</div><div class="s">Schufa, Steuern, ist das legal? Ehrlich erklärt</div></div><span class="chev">'+ic("chev",18)+'</span></button>'+'<button class="it" data-a="intro"><span class="ico">'+ic("help")+'</span><div class="m"><div class="t">So funktioniert Prämio</div><div class="s">Die Einführung noch einmal ansehen</div></div><span class="chev">'+ic("chev",18)+'</span></button>'+
'<button class="it" data-a="contact" data-v=""><span class="ico">'+ic("mail")+'</span><div class="m"><div class="t">Prämio-Team schreiben</div><div class="s">Fehler melden, Fragen, Feedback</div></div><span class="chev">'+ic("chev",18)+'</span></button>'+
'<button class="it" data-a="legal" data-v="impressum"><span class="ico">'+ic("doc")+'</span><div class="m"><div class="t">Impressum</div></div><span class="chev">'+ic("chev",18)+'</span></button>'+
'<button class="it" data-a="legal" data-v="datenschutz"><span class="ico">'+ic("lock")+'</span><div class="m"><div class="t">Datenschutz</div></div><span class="chev">'+ic("chev",18)+'</span></button></div>'+
'<p class="note" style="text-align:center;margin-top:18px">Prämio · Version '+APPV+'</p>';
document.getElementById("p-acc").innerHTML=h;}

/* Profil und Einstellungen: eigene Angaben, Konto, Daten, Schalter */
function openSettings(keep){var P=S.profile,a=age(P.birth),h='<span id="setx" hidden></span>'+H("Profil und Einstellungen");
var taxT={yes:"Über dem Grundfreibetrag",no:"Unter dem Grundfreibetrag","":"Nicht angegeben"}[P.tax||""];
h+=sec("Deine Angaben")+'<div class="grp"><div class="kv"><span>Name</span><span>'+esc(P.name||"–")+'</span></div><div class="kv"><span>Geburtsdatum</span><span>'+(P.birth?fmt(P.birth)+(a!==null?' ('+a+' Jahre)':''):'fehlt')+'</span></div><div class="kv"><span>Einkommen</span><span>'+taxT+'</span></div><div class="kv"><span>Kapital</span><span>'+(P.cap?eur(P.cap)+(P.capVis==='friends'?' · Freunde sehen es':' · nur für dich'):'nicht angegeben')+'</span></div>'+
'<button class="it" data-a="profedit"><span class="ico">'+ic("doc")+'</span><div class="m"><div class="t">Daten ändern</div></div><span class="chev">'+ic("chev",18)+'</span></button></div>';
h+=accountHtml();
h+=sec("Einstellungen")+'<div class="grp"><button class="it" data-a="zinstoggle"><span class="ico">'+ic("trend")+'</span><div class="m"><div class="t">Zinshopping-Tab</div><div class="s">Tagesgeld-Zinsen vergleichen und mitrechnen</div></div><span class="sw'+(P.zins?" on":"")+'"><i></i></span></button>'+
'<button class="it" data-a="pushtoggle" id="pushrow"><span class="ico">'+ic("bell")+'</span><div class="m"><div class="t">Benachrichtigungen</div><div class="s" id="pushs">Fristen, Antworten und Freundschaftsanfragen aufs Handy</div></div><span class="sw" id="pushsw"><i></i></span></button></div>';
sheet(h,keep===true);pushShow();}
/* ---------- Push-Benachrichtigungen ---------- */
function pushSupported(){return "serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window;}
function isIos(){return /iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);}
function standalone(){return (window.matchMedia&&matchMedia("(display-mode: standalone)").matches)||navigator.standalone===true;}
async function pushSub(){if(!pushSupported())return null;var r=await navigator.serviceWorker.getRegistration();return r?r.pushManager.getSubscription():null;}
/* Schalter und Hinweis in den Einstellungen auf den echten Stand bringen */
async function pushShow(){var s=document.getElementById("pushs"),w=document.getElementById("pushsw");if(!s)return;var t="",on=false;
if(!pushSupported())t=isIos()&&!standalone()?"Auf dem iPhone: Füge Prämio erst zum Home-Bildschirm hinzu (Teilen → „Zum Home-Bildschirm“) und öffne es von dort.":"Dieser Browser kann keine Benachrichtigungen empfangen.";
else if(!currentUser())t="Dafür brauchst du ein Konto.";
else if(Notification.permission==="denied")t="Blockiert. Erlaube Benachrichtigungen für Prämio in den Einstellungen deines Handys.";
else{try{on=!!(await pushSub());}catch(e){}if(on)t="An: Fristen, Antworten und Freundschaftsanfragen";}
if(t)s.textContent=t;if(w)w.classList.toggle("on",on);}
async function pushOn(){if(!currentUser()){toast("Melde dich zuerst an.");return;}
if(!pushSupported()||Notification.permission==="denied"){pushShow();return;}
var p=await Notification.requestPermission();if(p!=="granted"){pushShow();return;}
var k=await pushPublicKey();if(!k){toast("Benachrichtigungen sind noch nicht ganz eingerichtet. Versuch es in ein paar Minuten nochmal.");return;}
var reg=await navigator.serviceWorker.ready,sub=await reg.pushManager.getSubscription();
if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64u(k)});
await pushSave(sub.toJSON());toast("Benachrichtigungen sind an.");}
/* Wer Benachrichtigungen aus hat: einmal im Monat darauf hinweisen, höchstens dreimal (lib/pushask.js) */
var PUSHASKED=false;
async function pushErinnerung(){if(PUSHASKED)return;if(!S.profile.onboarded||!currentUser()||!pushSupported()||!pushAskDue(S.pushAsk,todayIso))return;
try{if(await pushSub())return;}catch(e){return;}if(PUSHASKED||!document.getElementById("ov").classList.contains("hide"))return;PUSHASKED=true;
S.pushAsk=pushAskNext(S.pushAsk,todayIso);save();var blk=Notification.permission==="denied";
var h='<div style="text-align:center;padding:10px 8px 0"><span class="ico ac" style="width:68px;height:68px;margin:0 auto">'+ic("bell",32,2)+'</span><h1 style="margin:16px 0 6px">Benachrichtigungen aktivieren?</h1><p style="color:var(--mu);margin:0">Dann erinnert dich Prämio an Fristen und offene Bedingungen, und du erfährst, wenn Freunde dir schreiben. So verpasst du keine Prämie.</p></div>';
if(blk)h+='<p class="note" style="text-align:center">Sie sind gerade blockiert. Erlaube Benachrichtigungen für Prämio in den Einstellungen deines Handys.</p><div class="btns"><button class="btn pri" data-a="close">Okay</button></div>';
else h+='<div class="btns"><button class="btn" data-a="close">Später</button><button class="btn pri" data-a="pushask">Aktivieren</button></div>';
sheet(h);}
async function pushOff(){var sub=await pushSub();if(!sub)return;var ep=sub.endpoint;await sub.unsubscribe().catch(function(){});if(currentUser())await pushForget(ep).catch(function(){});}
function b64u(s){var p="=".repeat((4-s.length%4)%4),b=atob((s+p).replace(/-/g,"+").replace(/_/g,"/")),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a;}
function setOpen(){return !!document.getElementById("setx")&&!document.getElementById("ov").classList.contains("hide");}
/* Profilbild: Tippen aufs Bild öffnet Ändern oder Entfernen */
function openPhoto(){var P=S.profile;sheet('<div style="text-align:center;padding:4px 0 14px">'+av(me(),88)+'</div>'+H("Profilbild")+'<div class="grp"><label class="it" style="margin:0;font-size:inherit;color:inherit;font-weight:inherit;cursor:pointer"><span class="ico ac">'+ic("cam")+'</span><div class="m"><div class="t">'+(P.photo?'Anderes Foto wählen':'Foto wählen')+'</div></div><input type="file" id="photo" accept="image/*" hidden></label>'+(P.photo?'<button class="it" data-a="rmphoto"><span class="ico danger">'+ic("x")+'</span><div class="m"><div class="t danger">Profilbild entfernen</div></div></button>':'')+'</div>');}
var tab="cal",DOCKED=false;
function show(t){if(t==="zins"&&!S.profile.zins)t="cal";tab=t;["todo","cal","zins","com","acc"].forEach(function(x){document.getElementById("p-"+x).classList.toggle("hide",x!==t);});
document.querySelectorAll("nav button").forEach(function(b){b.classList.toggle("on",b.dataset.v===t);});render();window.scrollTo(0,0);LOCKY=0;if(document.documentElement.classList.contains("lock"))document.body.style.top="0px";}
/* Schon gestartete Pool-Aktionen ohne Eröffnungs-Frist bekommen sie nachträglich (Ende der Aktion minus 2 Tage) */
function fillOpenBy(){var ch=false;S.items.forEach(function(a){var po=a.poolId?offer(a.poolId):null;if(po&&po.parts&&po.parts.length&&!(a.parts&&a.parts.length)&&a.stage<=1){a.parts=normParts(po.parts);a.pd=a.parts.map(function(){return 0;});ch=true;}if(a.stage===0&&!a.open&&a.poolId){var o=offer(a.poolId),d=o?openBy(o.until,todayIso):"";if(d){a.open=d;ch=true;}}else if(planStage(a))ch=true;});if(ch)save();}
/* Nach jedem Schritt die nächste Frist setzen, aus den Fristen der Aktion (0006_fristen.sql).
   Steht dazu nichts in den Bedingungen, wird geschätzt und als „geschätzt“ markiert.
   Ein Datum, das schon da ist (z. B. selbst eingetragen), bleibt. */
var STK=[null,"frist","payout","cancel"];
function planStage(a,ref){var k=STK[a.stage];if(!k||a[k])return false;var r=stageDate(a,k,a.opened||todayIso,ref||todayIso);if(!r)return false;
a[k]=r.d;a.est=a.est||{};if(r.est||!a.opened)a.est[k]=1;else delete a.est[k];return true;}
/* ref = Bezugstag: sonst heute. Beim Nachtragen der Tag der Eröffnung, damit eine schon verpasste Frist auch so angezeigt wird. */
function stageDate(a,k,op,ref){var o=a.poolId?offer(a.poolId):null;
if(k==="frist"){if(o&&!o.sn&&!o.condUntil&&!(Number(o.condM)>0))return null;/* Aktion ohne Bedingungen (z. B. nur eröffnen) */return condDue(o,op,ref);}
return k==="payout"?payoutDue(o,op,ref):cancelFrom(o,op,ref);}
/* Eröffnungstag geändert: berechnete Frist der aktuellen Phase neu setzen. Selbst eingetragene Daten bleiben. */
function replan(a,oldOp,typed){var k=STK[a.stage];if(!k||!a.opened||typed)return;
var was=a[k]&&oldOp?stageDate(a,k,oldOp,todayIso):null;if(a[k]&&!isEst(a,k)&&!(was&&was.d===a[k]))return;
a[k]="";planStage(a,a.opened<todayIso?a.opened:todayIso);}
function isEst(a,k){return !!(a.est&&a.est[k]);}
function render(){fillOpenBy();({todo:renderTodo,cal:renderCal,zins:renderZins,com:renderCom,acc:renderAcc})[tab]();}

/* ---------- Overlays ---------- */
function sheet(h,keep,full){var el=document.getElementById("sheet"),ov=document.getElementById("ov"),y=el.scrollTop,was=!ov.classList.contains("hide");el.classList.toggle("full",!!full);el.innerHTML='<div class="grab" aria-hidden="true"><i></i></div>'+h;ov.classList.remove("hide");el.style.transform="";
el.classList.toggle("in",!was);el.scrollTop=keep?y:0;}
var cur=null;
/* Seite hinter dem Blatt festhalten. Nur overflow:hidden reicht auf dem iPhone nicht: Beim Tippen in ein
   Textfeld schiebt Safari sonst die Seite dahinter, und der Cursor sitzt eine Zeile neben dem Text. */
var LOCKY=0;function pageLock(on){var r=document.documentElement,b=document.body;if(on===r.classList.contains("lock"))return;
if(on){LOCKY=window.scrollY||0;b.style.top=-LOCKY+"px";r.classList.add("lock");}else{r.classList.remove("lock");b.style.top="";window.scrollTo(0,LOCKY);}}
function closeSheet(){document.getElementById("ov").classList.add("hide");cur=null;FROMDECK=false;render();}
/* Sheet nach unten ziehen zum Schließen: am Griff immer, im Inhalt nur, wenn er ganz oben ist.
   Solange ein Sheet offen ist, bleibt die Seite dahinter stehen. */
(function(){var el=document.getElementById("sheet"),ov=document.getElementById("ov"),y0=null,x0=0,dy=0,t0=0,grab=false,on=false;
function start(x,y,t){on=false;dy=0;grab=!!(t.closest&&t.closest(".grab"));
if(!grab&&(el.scrollTop>0||(t.closest&&t.closest("input,textarea,select,.bls")))){y0=null;return;}y0=y;x0=x;t0=Date.now();}
function move(x,y,e){if(y0==null)return;var d=y-y0;
if(!on){if(Math.abs(x-x0)>10&&Math.abs(x-x0)>Math.abs(d)){y0=null;return;}if(d<-4&&!grab){y0=null;return;}if(d<10)return;if(!grab&&el.scrollTop>0){y0=null;return;}on=true;y0=y;d=0;el.style.transition="none";}
dy=Math.max(0,d);if(e.cancelable)e.preventDefault();el.style.transform="translateY("+dy+"px)";}
function end(){if(y0==null)return;y0=null;if(!on)return;on=false;var v=dy/Math.max(1,Date.now()-t0);el.style.transition="transform .22s ease";
if(dy>110||(dy>40&&v>.5)){el.style.transform="translateY(105%)";setTimeout(function(){closeSheet();el.style.transition="";el.style.transform="";},210);}
else{el.style.transform="";setTimeout(function(){el.style.transition="";},240);}dy=0;}
el.addEventListener("touchstart",function(e){if(e.touches.length===1)start(e.touches[0].clientX,e.touches[0].clientY,e.target);else y0=null;},{passive:true});
el.addEventListener("touchmove",function(e){move(e.touches[0].clientX,e.touches[0].clientY,e);},{passive:false});
el.addEventListener("touchend",end);el.addEventListener("touchcancel",end);
el.addEventListener("mousedown",function(e){if(e.button===0&&e.target.closest(".grab")){start(e.clientX,e.clientY,e.target);e.preventDefault();}});
window.addEventListener("mousemove",function(e){if(y0!=null&&grab)move(e.clientX,e.clientY,e);});window.addEventListener("mouseup",end);
ov.addEventListener("touchmove",function(e){if(e.target===ov&&e.cancelable)e.preventDefault();},{passive:false});
/* Auch Einrichtung und Einführung (ganzer Bildschirm) halten die Seite dahinter fest */
var open=function(id){var e=document.getElementById(id);return !!e&&!e.classList.contains("hide")&&!e.classList.contains("out");};
new MutationObserver(function(){pageLock(open("ov")||open("ob")||open("intro"));}).observe(document.body,{attributes:true,attributeFilter:["class"],childList:true,subtree:true});})();
function toast(m){var d=document.getElementById("toast");d.textContent=m;d.classList.remove("hide");clearTimeout(toast.t);toast.t=setTimeout(function(){d.classList.add("hide");},2800);}
function fld(l,k,t,ph,v){return'<label>'+l+'</label><input data-f="'+k+'" type="'+t+'" value="'+esc(v==null?"":v)+'"'+(ph?' placeholder="'+esc(ph)+'"':'')+(t==="number"?' inputmode="decimal"':'')+'>';}
function bankInp(at,v,ph){return'<div class="bwrap"><input '+at+' type="text" data-bank autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="'+esc(ph)+'" value="'+esc(v==null?"":v)+'"><div class="bsug" aria-live="polite"></div></div>';}
function bankFld(l,k,ph,v){return'<label>'+l+'</label>'+bankInp('data-f="'+k+'"',v,ph);}
function bankSug(inp){var box=inp.parentNode.querySelector(".bsug");if(!box)return;var q=inp.value,k=bankKnown(q),l=bankSearch(q).filter(function(x){return x.n!==k;}),h="";
if(k)h+='<div class="bok">'+ic("check",14,2.4)+' Erkannt: <b>'+esc(k)+'</b></div>';
if(l.length)h+=(l[0].fuzzy?'<div class="bhd">Meintest du:</div>':'')+'<div class="bls">'+l.map(function(x){return'<button type="button" class="bpk" data-a="bpick" data-v="'+esc(x.n)+'">'+esc(x.n)+'</button>';}).join("")+'</div>';
else if(!k&&q.trim().length>=3)h+='<div class="bhd">Nicht im Verzeichnis. Du kannst den Namen trotzdem so eintragen.</div>';
box.innerHTML=h;}
function vals(){var v={};document.querySelectorAll("#sheet [data-f]").forEach(function(e){v[e.dataset.f]=e.value;});return v;}
function H(t){return'<h1>'+t+'</h1>';}
function backBtn(a,t,v){return'<button class="back" data-a="'+a+'"'+(v?' data-v="'+esc(v)+'"':'')+'>'+ic("back",20)+t+'</button>';}


function openOffers(){var mine=S.items.filter(function(i){return i.stage<4;}).map(function(i){return i.poolId;}),was={};S.items.forEach(function(i){if(i.stage>=4&&i.poolId)was[i.poolId]=1;});
var list=pool().filter(function(o){return mine.indexOf(o.id)<0;}).map(function(o){return{o:o,c:check(o)};});
list.sort(function(a,b){return rank(a.c)-rank(b.c)||b.o.amount-a.o.amount;});
var h=H("Aktion starten")+'<div class="grp">';
if(!C.pool.length&&!navigator.onLine)h+='<div class="muted">Offline. Die Aktionen werden geladen, sobald du wieder online bist.</div>';
else if(!pool().length)h+='<div class="muted">Noch keine Aktionen im Pool. Kennst du eine? Melde sie, das Prämio-Team prüft sie.</div>';
else if(!list.length)h+='<div class="muted">Alle Aktionen laufen schon bei dir</div>';
/* Pro Bank nur die beste Aktion: Wer eine nimmt, ist für die anderen derselben Bank kein Neukunde mehr */
var nb={},one={};list.forEach(function(x){var k=bankKey(x.o.bank);nb[k]=(nb[k]||0)+1;});list=list.filter(function(x){var k=bankKey(x.o.bank);if(one[k])return false;one[k]=1;return true;});
list.forEach(function(x){var pr=nb[bankKey(x.o.bank)]>1&&x.o.product?x.o.product.replace(/\s*\(.*\)\s*$/,""):"";h+='<button class="it" data-a="offer" data-v="'+x.o.id+'">'+mono(x.o.bank,poolColor(x.o))+'<div class="m"><div class="t tam"><span>'+esc(x.o.bank)+'</span><span class="amt">'+eur(x.o.amount)+'</span></div>'+(pr?'<div class="s prod">'+esc(pr)+'</div>':'')+(was[x.o.id]?'<div class="s wk">Du warst hier schon Kunde</div>':'')+'<div class="s clamp">'+esc(x.o.cond)+'</div><div class="s fee">'+esc(feeShort(x.o))+'</div><div class="bline">'+badge(x.c)+schufaTag(x.o)+'</div></div></button>';});
h+='</div><p class="note">Angaben aus der Community, vom Prämio-Team geprüft. Die Bedingungen der Bank gelten, prüf sie vor dem Start auf deren Website.</p>'+sec("Nicht dabei?")+'<div class="grp">'+
'<button class="it" data-a="submit"><span class="ico">'+ic("doc")+'</span><div class="m"><div class="t">Prämienaktion melden</div><div class="s">Neuen Bank-Deal für alle vorschlagen. Das Prämio-Team prüft ihn.</div></div><span class="chev">'+ic("chev",18)+'</span></button>'+
'<button class="it" data-a="custom"><span class="ico">'+ic("plus")+'</span><div class="m"><div class="t">Eigene Aktion eintragen</div><div class="s">Nur für dich, ohne Pool. Fristen und Schritte trägst du selbst ein.</div></div><span class="chev">'+ic("chev",18)+'</span></button></div>';sheet(h);}

/* Kontoführung: wann ist das Konto kostenlos? (0010_kontofuehrung.sql) */
function feeRow(o){var me=feeForAge(o,age(S.profile.birth));
return'<div class="kv col"><span>Kontoführung</span><span>'+(feeKnown(o)?esc(feeText(o))+(o.feeNote?'<span class="s" style="display:block;margin-top:4px">'+esc(o.feeNote)+'</span>':'')+(me?'<span class="s" style="display:block;margin-top:4px;color:var(--ok)">'+esc(me)+'</span>':''):'<span class="s">Noch nicht geprüft. Schau vor der Eröffnung auf der Seite der Bank nach.</span>')+'</span></div>';}
/* Nicht mit Kunden werben Kunden kombinierbar: warnen, aber erlauben */
function comboHint(o){if(!o||o.refCombo!==false)return"";
return'<div class="hint">'+ic("alert",20)+'<div><div class="t">Nicht mit Werben kombinierbar</div><div class="s">Laut Bedingungen von '+esc(o.bank)+' ist diese Aktion nicht mit Kunden werben Kunden kombinierbar. Wählst du einen Werber, kann diese Prämie ('+eur(o.amount)+') wegfallen. Prüf vorher, was sich mehr lohnt.</div></div></div>';}
/* Einheitliche Angaben (0011_aktion_details.sql) in Worten */
function grpTxt(o){var g=bankGroup(o.bank),sb=siblings(o.bank).join(", ");if(!g)return null;return[g.name+"-Gruppe",o.lockGroup===true?"Kunden von "+sb+" auch ausgeschlossen":o.lockGroup===false?"Kunden von "+sb+" dürfen mitmachen":"Ob Kunden von "+sb+" mitmachen dürfen, steht nicht da"];}
function lockTxt(o){if(o.lockNever)return"Nur wer noch nie Kunde war";var t=o.lock?"Kein Konto in den letzten "+o.lock+" Monaten":"Keine Sperrfrist";
return t+(o.lockScope==="konto"?" (nur ein Girokonto zählt)":o.lockScope==="karte"?" (nur eine Kreditkarte zählt)":o.lockScope==="alle"?" (auch kein Depot, Tagesgeld oder Karte)":"");}
var PRODS=[["giro","Girokonto"],["depot","Depot"],["tagesgeld","Tagesgeld"],["karte","Kreditkarte"]];
var PAYK={geld:"Geld",gutschein:"Gutschein",punkte:"Punkte",zins:"Zinsbonus",sache:"Sachprämie"};
function payTxt(o){var k=o.payKind&&o.payKind!=="geld"?PAYK[o.payKind]:"";return eur(o.amount)+(k?" als "+k+(o.payNote?" ("+o.payNote+")":"")+", Wert in Euro":(o.payNote?" ("+o.payNote+")":""));}
function viaTxt(o){var w=[];if(o.openVia==="online")w.push("nur online");if(o.openVia==="filiale")w.push("nur in der Filiale");
if(o.ident)w.push("nur mit "+{video:"Video-Ident",post:"Post-Ident",eid:"Online-Ausweis (eID)"}[o.ident]);return w.join(", ");}
function srcRow(o){var u=safe(o.source);if(!u&&!o.checked)return"";
return'<div class="kv"><span>Geprüft</span><span>'+(o.checked?fmt(o.checked):'')+(u?(o.checked?' · ':'')+'<a href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">'+esc(host(u))+'</a>':'')+'</span></div>';}
function schufaTag(o){var l=schufaLevel(o);return l===2?'<span class="tg wa">Schufa · Kredit</span>':l===1?'<span class="tg">Schufa-Anfrage</span>':'';}
function schufaHint(o){var l=schufaLevel(o);if(!l)return'';
var t=l===2?'<p>Hier geht es um eine <b>Kreditkarte oder einen Dispo</b>. Die Bank fragt bei der Schufa an und meldet den Vertrag. Hast du noch keine Kreditkarte, senkt eine neue Karte deinen Score in den ersten Monaten etwas. Wichtig: Dispo nicht nutzen, unbezahlte Schulden können zu einem negativen Eintrag führen.</p>':'<p>Für ein neues Konto fragt die Bank meist bei der Schufa an. Das ist <b>kein negativer Eintrag</b>.</p>';
t+='<p>Im Score zählen Konto- und Kreditkarten-Anträge der letzten 12 Monate: keiner 117 Punkte, einer 82, zwei 44, mehr als zwei 0 (von 999). Mehrere innerhalb von 28 Tagen zählen nur einmal. Nach 12 Monaten sind die Punkte von selbst wieder da.</p>';
return'<div class="hint'+(l===1?' lo':'')+'">'+ic(l===2?"alert":"help",20)+'<div><div class="t">'+(l===2?'Schufa: Kreditkarte oder Dispo':'Schufa: geringe Wirkung')+'</div><div class="s shs">'+t+'<button class="lnk2" data-a="faq" data-v="score|'+esc(o.id)+'">Mehr zur Schufa '+ic("chev",14)+'</button></div></div></div>';}
function openFaq(v){var p=String(v||"").split("|"),open=p[0],back=p[1];
var h=(back==="help"?backBtn("help","Hilfe"):back?backBtn("offer","Zurück zur Aktion",back):'')+H("Häufige Fragen")+'<p class="note" style="margin:0 4px 16px">Ehrliche Antworten zu Prämien, Schufa, Steuern und Recht. Belegt mit den Quellen unten, Stand '+FAQ_STAND+'. Keine Rechts- oder Steuerberatung.</p>';
var inG=false;FAQ.forEach(function(f){if(f.g){if(inG)h+='</div>';h+=sec(f.g)+'<div class="grp faq">';inG=true;return;}
h+='<details class="fq" id="fq-'+f.id+'"'+(f.id===open?' open':'')+'><summary><span>'+f.q+'</span>'+ic("chev",18)+'</summary><div class="fa">'+f.a+'</div></details>';});
if(inG)h+='</div>';
h+=sec("Quellen")+'<div class="box"><ul class="fsrc">'+FAQ_QUELLEN.map(function(q){return'<li><a href="'+esc(q[1])+'" target="_blank" rel="noopener noreferrer">'+esc(q[0])+' '+ic("ext",13)+'</a></li>';}).join("")+'</ul></div>';

sheet(h);if(open){var el=document.getElementById("fq-"+open);if(el)setTimeout(function(){el.scrollIntoView({block:"start"});},30);}}
function openOffer(id){var o=offer(id);if(!o){toast("Diese Aktion gibt es nicht mehr.");return;}var c=check(o),cl=c.ok?(c.warn?"wa":"ok"):"no",lk=safe(o.link);
var h=backBtn("offers","Alle Aktionen")+'<div style="display:flex;align-items:center;gap:14px;margin:10px 4px 18px">'+mono(o.bank,poolColor(o),52)+'<div><div style="font-size:22px;font-weight:700;letter-spacing:-.02em">'+esc(o.bank)+'</div><div class="s">Prämie '+eur(o.amount)+'</div></div></div>';
h+='<div class="res gl '+cl+'"><span class="ico">'+ic(c.ok?(c.warn?"alert":"check"):"x",20,2.2)+'</span><div><div class="t">'+(c.ok?(c.warn?(c.grp?'Bitte prüfen':'Fast geschafft'):'Du bist berechtigt'):'Nicht berechtigt')+'</div><ul>'+c.r.map(function(x){return'<li>'+esc(x)+'</li>';}).join("")+'</ul></div></div>';
h+=schufaHint(o);
var kv=function(k,v,col){return'<div class="kv'+(col?' col':'')+'"><span>'+k+'</span><span>'+v+'</span></div>';};
h+=sec("Wer darf mitmachen")+'<div class="grp">'+kv("Alter",ageTxt(o))+kv("Neukunde",esc(lockTxt(o)))+(o.lockBanks?kv("Ausgeschlossen","Kunden von "+esc(o.lockBanks)):'')+(grpTxt(o)?kv(esc(grpTxt(o)[0]),esc(grpTxt(o)[1])):'')+(o.residentDe===true?kv("Wohnsitz","in Deutschland"):'')+(o.product?kv("Gilt für",esc(o.product)):'')+'</div>';
h+=sec("Was du tun musst")+'<div class="grp">'+kv("Bedingungen",esc(o.cond),1)+(o.parts&&o.parts.length?kv("Schritt für Schritt",partRows(o.parts,"").map(function(x){return'<div style="margin-top:6px">'+x+'</div>';}).join(""),1):o.sn?kv("Schritte",o.sn+' '+esc(o.su||'')):'')+fristRows(o,"cond")+'</div>';
h+=sec("Was du bekommst")+'<div class="grp">'+kv("Prämie",esc(payTxt(o)))+fristRows(o,"pay")+feeRow(o)+'</div>';
h+=sec("Wichtig beim Antrag")+'<div class="grp">'+(o.until?kv("Läuft bis",fmt(o.until)):'')+(o.code?kv("Aktionscode",'<button class="inl" data-a="copy" data-v="'+esc(o.code)+'" aria-label="Aktionscode kopieren"><b>'+esc(o.code)+'</b> · Kopieren</button>'):'')+(viaTxt(o)?kv("Eröffnen",esc(viaTxt(o))):'')+(o.refCombo===false?kv("Werben",'<span style="color:var(--wa)">Nicht mit Kunden werben Kunden kombinierbar</span>'):o.refCombo===true?kv("Werben","mit Werbelink kombinierbar"):'')+(o.refLimit?kv("Werbelimit","max. "+o.refLimit+" pro Werber"):'')+(werberTxt(o)?kv("Werber bekommt",esc(werberTxt(o))):'')+(lk?kv("Website",'<a href="'+esc(lk)+'" target="_blank" rel="noopener noreferrer" style="display:inline-flex;gap:4px;align-items:center">Zur Bank '+ic("ext",14)+'</a>'):'')+srcRow(o)+'</div>';
h+='<div class="btns"><button class="btn pri" data-a="choose" data-v="'+o.id+'"'+(c.ok?'':' disabled')+'>Aktion starten</button></div><button class="btn late" data-a="late" data-v="'+o.id+'">'+ic("cal",17,2)+'Schon eröffnet? Nachtragen</button>';
h+='<div style="text-align:center;margin-top:10px">'+(C.admin?'<button class="inl" style="font-weight:500;margin-right:14px" data-a="offeredit" data-v="'+o.id+'">Bearbeiten (Admin)</button>':'')+'<button class="inl" style="color:var(--mu);font-weight:500" data-a="contact" data-v="'+o.id+'">Stimmt etwas nicht? Melden</button></div>';sheet(h);}

/* Nachtragen: Aktion, bei der das Konto schon offen ist. Mit dem Eröffnungstag rechnet Prämio die nächsten Fristen. */
function openLate(id){var o=offer(id);if(!o)return;
var h=backBtn("offer","Zurück",id)+H("Nachtragen")+'<p class="note" style="margin:-6px 4px 14px">Du hast das Konto bei <b style="color:var(--ink)">'+esc(o.bank)+'</b> schon eröffnet? Trag ein, wann und wie weit du bist. Prämio rechnet daraus deine nächsten Termine.</p>';
h+='<div class="box"><label for="lop">Konto eröffnet am</label><input id="lop" data-f="opened" type="date" max="'+todayIso+'" value="">';
h+='<label>Wo stehst du gerade?</label><div class="chs lst">'+[1,2,3].map(function(i){return'<button class="ch'+(i===1?' on':'')+'" data-a="latest" data-v="'+i+'">'+esc(STAGES[i].t)+'</button>';}).join("")+'</div><input type="hidden" data-f="stage" value="1"></div>';
h+='<p class="note" id="err" style="color:var(--no)"></p><div class="btns"><button class="btn" data-a="offer" data-v="'+id+'">Abbrechen</button><button class="btn pri" data-a="latesave" data-v="'+id+'">Nachtragen</button></div>';sheet(h);}
function saveLate(id){var o=offer(id),v=vals(),er=document.getElementById("err"),st=Number(v.stage)||1;if(!o)return;
if(!v.opened){er.textContent="Bitte wähl den Tag der Kontoeröffnung.";return;}
if(v.opened>todayIso){er.textContent="Das Datum kann nicht in der Zukunft liegen.";return;}
var it={parts:normParts(o.parts),pd:(o.parts||[]).map(function(){return 0;}),ref:"",sn:Number(o.sn)||0,sd:st>1?Number(o.sn)||0:0,su:o.su||"",id:"x"+Date.now(),poolId:id,bank:o.bank,amount:o.amount,cond:o.cond,stage:st,open:"",frist:"",payout:"",cancel:"",lock:Number(o.lock)||0,color:poolColor(o),opened:v.opened};
planStage(it,v.opened);S.items.push(it);save();
if(currentUser())CM.markOpened(id).catch(function(e){console.warn(e);});
var k=STK[st],d=k&&it[k];closeSheet();show("todo");toast(o.bank+" nachgetragen."+(d?" "+STAGES[st].h+" "+fmt(d)+(isEst(it,k)?" (geschätzt)":"")+".":""));}
/* Werber wählen: Links von Freunden und vom Prämio-Team, sortiert nach Ranking */
var pickCtx=null;
async function openPick(oid,iid){pickCtx={oid:oid,iid:iid||null};var o=offer(oid);if(!o)return iid?null:startOffer(oid,null);
if(!currentUser()||!navigator.onLine){if(iid){toast(currentUser()?"Offline. Werber kannst du wählen, sobald du online bist.":"Melde dich an, um Werbelinks deiner Freunde zu sehen.");return;}return startOffer(oid,null,currentUser()?"":"login");}
var list=[];try{list=await CM.refChoices(oid);}catch(e){console.warn(e);if(iid){toast(niceError(e));return;}return startOffer(oid,null);}
var free=list.filter(function(r){return curRefId(iid)===r.id||((!o.refLimit||r.used<o.refLimit)&&(r.free===null||r.free>0));}),full=list.length-free.length;
if(!free.length){if(iid){toast("Für diese Aktion gibt es gerade keinen freien Werbelink.");return;}return startOffer(oid,null,"none");}
var dev=free.filter(function(r){return r.dev;}).sort(function(a,b){return rankPos(a.user)-rankPos(b.user);})[0]||null,
rest=free.filter(function(r){return r!==dev;}).sort(function(a,b){return (rankPos(a.user)||999)-(rankPos(b.user)||999)||b.count-a.count;});
PICKS={};free.forEach(function(r){PICKS[r.id]=r;});
var cur0=curRefId(iid),m=motm();
var h=backBtn(iid?"edit":"offer","Zurück",iid||oid)+H("Wer soll dich werben?")+'<p class="note" style="margin-top:-8px">Über einen Werbelink bekommt meist auch die werbende Person eine Prämie. Die Liste folgt dem Community-Ranking.</p>'+comboHint(o);
function pr(r,tag,sub){var on=cur0===r.id,left=o.refLimit?o.refLimit-r.used:null;if(r.free!==null&&r.free!==undefined)left=left===null?r.free:Math.min(left,r.free);
var kt=r.kind==="einzeln"?'Eigener Link wird dir zugeteilt · ':r.kind==="nachtraeglich"?'Ohne Link, meldet dich nach der Eröffnung · ':r.kind==="angabe"?'Ohne Link, Angabe bei der Eröffnung · ':r.fromBank?'Werbelink für '+esc(o.bank)+' · ':'';
return'<button class="it" data-a="pick" data-v="'+r.id+'">'+av({id:r.user,name:r.name},42)+'<div class="m"><div class="t">'+esc(r.name)+tag+'</div><div class="s">'+(sub?sub+' · ':'')+kt+r.count+'× erfolgreich geworben'+(left!==null&&!on?' · noch '+left+(left===1?' Platz':' Plätze')+' frei':'')+'</div></div>'+(on?'<span class="bdg ok"><i></i>Gewählt</span>':'<span class="chev">'+ic("chev",18)+'</span>')+'</button>';}
if(dev)h+=sec("Empfohlen")+'<div class="grp">'+pr(dev,'<span class="tg ac">Prämio-Team</span>','Hat diese App gebaut')+'</div>';
if(rest.length){h+=sec("Deine Freunde","nach Ranking")+'<div class="grp">';
rest.forEach(function(r){var p=rankPos(r.user);h+=pr(r,(m&&m.id===r.user?'<span class="tg ac">Absahner des Monats</span>':p?'<span class="tg">Platz '+p+'</span>':''),'');});h+='</div>';}
if(full)h+='<p class="note">'+full+(full===1?' Werber ist':' Werber sind')+' gerade voll (Limit erreicht oder keine freien Links) und deshalb ausgeblendet.</p>';
h+='<div class="btns"><button class="btn" data-a="pick" data-v="">'+(iid?'Keinen Werber':'Ohne Werbelink weiter')+'</button></div>';sheet(h);}
var PICKS={};
function curRefId(iid){var a=iid&&itemById(iid);return a&&a.ref?a.ref:"";}
/* Werber an der Aktion merken. Name und Code liegen auch lokal, damit sie offline sichtbar sind. */
function setRef(item,r){item.ref=r?r.id:"";item.refName=r?r.name:"";item.refCode=r?r.code:"";item.refUser=r?r.user:"";item.refKind=r?r.kind||"link":"";item.refNote=r?r.note||"":"";item.refClaim=r&&r.claimM!=null?r.claimM:"";
if(item.poolId&&currentUser())CM.useRef(item.poolId,r?r.id:null).then(function(code){
/* Einzel-Link: die Datenbank hat gerade einen zugeteilt */
if(r&&typeof code==="string"&&code&&item.ref===r.id&&item.refCode!==code){item.refCode=code;save();if(!document.getElementById("ov").classList.contains("hide")&&document.getElementById("refwait")){KEEP=true;if(document.querySelector('#sheet [data-a="editdata"]'))openForm(item.id);else codeSheet(refOf(item),!!document.querySelector('#sheet [data-a="close"].dark'));}}}).catch(function(e){console.warn(e);toast("Werber konnte nicht gespeichert werden: "+niceError(e));});}
function refOf(a){return a&&a.ref&&(a.refCode||(a.refKind&&a.refKind!=="link"))?{id:a.ref,user:a.refUser,name:a.refName||"Unbekannt",code:a.refCode||"",kind:a.refKind||"link",note:a.refNote||"",claimM:a.refClaim,bank:a.bank}:null;}
/* Was die geworbene Person tun soll, je nach Werbe-Art */
function refBox(r,big){var k=r.kind||"link",nm=esc(r.name),bx='<div class="codebox '+(big?'gl':'')+'"'+(big?'':' style="background:var(--fill);margin:16px 0 0;padding:16px"')+'>';
if(k==="nachtraeglich")return bx+'<div class="lab">Ohne Werbelink</div><div class="s" style="margin:2px 0 0">Nach deiner Eröffnung meldet '+nm+' dich bei der Bank'+(known(r.claimM)?' (innerhalb von '+r.claimM+' Monaten)':'')+'. '+(r.note?esc(r.note):'Frag '+nm+', welche Angaben dafür nötig sind.')+' Schick '+nm+' diese Angaben direkt, nicht im Chat der App.</div></div>';
if(k==="angabe")return bx+'<div class="lab">Bei der Eröffnung angeben</div><div class="cv" style="font-size:15px;font-weight:500">'+esc(r.code||'Frag '+r.name+' nach den Angaben.')+'</div>'+(r.note?'<div class="s" style="margin:-4px 0 12px">'+esc(r.note)+'</div>':'')+(r.code?'<button class="btn"'+(big?'':' style="background:var(--glass)"')+' data-a="copy" data-v="'+esc(r.code)+'">Kopieren</button>':'')+'</div>';
if(!r.code)return bx+'<div class="lab" id="refwait">Dein Werbelink</div><div class="s" style="margin:2px 0 0">'+nm+' hat für jede Person einen eigenen Link. '+(navigator.onLine?'Deiner wird gerade zugeteilt …':'Deiner wird zugeteilt, sobald du online bist.')+'</div></div>';
var lk=safe(r.code);
return bx+'<div class="lab">'+(lk?'Werbelink':'Werbecode')+(big?'':' von '+nm)+'</div><div class="cv"'+(lk?' style="font-size:'+(big?15:14)+'px;font-weight:500;word-break:break-all"':'')+'>'+esc(r.code)+'</div>'+(lk&&big?'<div class="s" style="margin:-4px 0 12px">Führt zu <b>'+esc(host(lk))+'</b>. Öffne ihn nur, wenn das die Seite der Bank ist.</div>':'')+'<div class="row" style="gap:8px">'+(lk?'<a class="btn'+(big?' pri':'')+'" style="display:block'+(big?'':';background:var(--glass)')+'" href="'+esc(lk)+'" target="_blank" rel="noopener noreferrer">'+(big?'Link öffnen':'Öffnen')+'</a>':'')+'<button class="btn"'+(big?'':' style="background:var(--glass)"')+' data-a="copy" data-v="'+esc(r.code)+'">Kopieren</button></div></div>';}
function startOffer(id,r,why){var o=offer(id),it={parts:normParts(o.parts),pd:(o.parts||[]).map(function(){return 0;}),ref:"",sn:Number(o.sn)||0,sd:0,su:o.su||"",id:"x"+Date.now(),poolId:id,bank:o.bank,amount:o.amount,cond:o.cond,stage:0,open:openBy(o.until,todayIso),frist:"",payout:"",cancel:"",lock:Number(o.lock)||0,color:poolColor(o)};
S.items.push(it);if(r)setRef(it,r);save();
if(!r){var olk=safe(o.link);if(!olk){closeSheet();show("todo");toast(o.bank+" steht jetzt unter „Konto eröffnen“.");return;}show("todo");officialSheet(o,olk,why);return;}
show("todo");codeSheet(refOf(it),true);}
/* Kein Werbelink (niemand, dem du folgst, hat einen, oder du willst ohne): offizielle Seite der Bank zeigen */
function officialSheet(o,lk,why){
var h='<div style="text-align:center;padding:8px 8px 0"><span class="ico ac" style="width:64px;height:64px;margin:0 auto">'+ic("arrow",28,2)+'</span><h1 style="margin:14px 0 4px">Fast geschafft</h1><p style="color:var(--mu);margin:0 0 14px">Eröffne dein Konto bei <b style="color:var(--ink)">'+esc(o.bank)+'</b> direkt auf der Website der Bank.'+(why==="none"?' Gerade hat niemand, dem du folgst, einen Werbelink für diese Aktion.':why==="login"?' Mit einem Konto bei Prämio siehst du auch Werbelinks deiner Freunde.':'')+'</p></div>';
h+='<div class="codebox gl"><div class="lab">Offizielle Seite</div><div class="s" style="margin:0 0 12px">Führt zu <b>'+esc(host(lk))+'</b>.</div><a class="btn pri" style="display:block" href="'+esc(lk)+'" target="_blank" rel="noopener noreferrer">Zur Bank</a></div>';
h+='<div class="btns" style="margin-top:8px"><button class="btn dark" data-a="close">Zu meinen Aktionen</button></div>';sheet(h);}
/* Domain eines Links anzeigen, damit man sieht, wohin er führt (Schutz vor Phishing-Links) */
function host(u){try{return new URL(u).hostname.replace(/^www\./,"");}catch(e){return"";}}
function codeSheet(r,fresh){var lk=safe(r.code),k=r.kind||"link",o=null;S.items.forEach(function(a){if(a.ref===r.id&&a.poolId)o=offer(a.poolId);});
var how=k==="nachtraeglich"?'direkt bei der Bank':k==="angabe"?'und gib dabei die Angaben von <b style="color:var(--ink)">'+esc(r.name)+'</b> an':'über '+(lk||!r.code?'den Link':'den Code')+' von <b style="color:var(--ink)">'+esc(r.name)+'</b>';
var h='<div style="text-align:center;padding:8px 8px 0">'+av({id:r.user,name:r.name},64)+'<h1 style="margin:14px 0 4px">'+(fresh?'Fast geschafft':'Dein Werber')+'</h1><p style="color:var(--mu);margin:0 0 14px">Eröffne dein Konto bei <b style="color:var(--ink)">'+esc(r.bank)+'</b> '+how+'. Gezählt wird, sobald deine Prämie da ist.</p></div>';
h+=refBox(r,true);
var olk=(k==="nachtraeglich"||k==="angabe")&&o?safe(o.link):"";if(olk)h+='<div class="btns" style="margin-top:8px"><a class="btn pri" style="display:block;text-align:center" href="'+esc(olk)+'" target="_blank" rel="noopener noreferrer">Zur Bank</a></div>';
if(fresh)h+='<div class="btns" style="margin-top:8px"><button class="btn dark" data-a="close">Zu meinen Aktionen</button></div>';sheet(h,KEEP);KEEP=false;}

/* Fristen einer Aktion in Worten (nur was in den Bedingungen steht) */
function known(v){return v!==""&&v!==null&&v!==undefined;}
function fristRows(o,k){var r="";
if(k==="cond"){if(o.condUntil)r+='<div class="kv"><span>Bedingungen bis</span><span>'+fmt(o.condUntil)+'</span></div>';else if(known(o.condM)&&Number(o.condM)>0)r+='<div class="kv"><span>Frist</span><span>in den ersten '+o.condM+' Monaten</span></div>';return r;}
if(o.payDate)r+='<div class="kv"><span>Prämie</span><span>bis '+fmt(o.payDate)+'</span></div>';else if(known(o.payM)&&Number(o.payM)>0)r+='<div class="kv"><span>Prämie</span><span>etwa '+o.payM+' Monate nach Eröffnung</span></div>';
if(known(o.keepM))r+='<div class="kv"><span>Konto behalten</span><span>'+(Number(o.keepM)?'mindestens '+o.keepM+' Monate':'bis zur Prämie')+'</span></div>';return r;}
function openSubmit(editId){var E=editId?offer(editId):null;if(!currentUser()){sheet(H("Prämienaktion melden")+needLogin("Um eine Aktion zu melden, brauchst du ein Konto. So kann das Prämio-Team bei Fragen nachhaken, und du bekommst die Ranking-Punkte."));return;}
var o=E||{},z=function(v){return v?v:"";},z0=function(v){return known(v)?v:"";};
var h=(E?(E.status==="review"?backBtn("admin","Admin-Bereich")+H("Meldung bearbeiten")+'<p class="note" style="margin-top:-8px">Admin: Nach dem Speichern noch freigeben.</p>':backBtn("offer","Zurück",E.id)+H("Aktion bearbeiten")+'<p class="note" style="margin-top:-8px">Admin: Änderungen gelten sofort für alle.</p>'):backBtn("offers","Zurück")+H("Prämienaktion melden")+'<p class="note" style="margin-top:-8px">'+(C.admin?'Admin: Die Aktion geht sofort für alle live.':'Das Prämio-Team prüft deine Angaben, bevor die Aktion für alle sichtbar wird. Freigegebene Aktionen bringen dir 3 Ranking-Punkte.')+'</p>');
h+='<p class="note" style="margin:0 4px 6px">Mit * markiert: Pflicht.</p>'+(SUBDRAFT&&!E?'<div class="box" id="subdraft"><div class="s">Dein Entwurf von vorhin ist wieder da.</div><div class="btns" style="margin-top:8px"><button class="btn" data-a="subdrop">Verwerfen</button></div></div>':'')+bankFld("Bank *","bank","z. B. DKB",o.bank)+fld("Prämie in € *","amount","number","100",o.amount)+fld("Bedingungen *","cond","text","z. B. 3 Monate Geldeingang ab 700 €",o.cond)+(o.sn?'<div class="row" style="gap:8px"><div>'+fld("Anzahl Schritte (alt, lieber Bausteine)","sn","number","5",z(o.sn))+'</div><div>'+fld("Was ist ein Schritt?","su","text","Kartenzahlungen",o.su)+'</div></div>':'')+fld("Link zur Aktion","link","url","https://",o.link)+fld("Aktion läuft bis","until","date","",o.until);
h+=sec("Fristen aus den Bedingungen")+'<p class="note" style="margin:-4px 4px 10px">Leer lassen, was nicht in den Bedingungen steht. Die App schätzt dann und zeigt das an.</p><div class="row" style="gap:8px"><div>'+fld("Bedingungen in (Monaten)","condM","number","z. B. 3",z0(o.condM))+'</div><div>'+fld("oder bis (Datum)","condUntil","date","",o.condUntil)+'</div></div><div class="row" style="gap:8px"><div>'+fld("Prämie nach (Monaten)","payM","number","z. B. 4",z0(o.payM))+'</div><div>'+fld("oder bis (Datum)","payDate","date","",o.payDate)+'</div></div>'+fld("Konto behalten (Monate, 0 = nur bis zur Prämie)","keepM","number","z. B. 12",z0(o.keepM));
SUBP=normParts(o.parts);h+=sec("Bedingungen als Bausteine")+'<p class="note" style="margin:-4px 4px 10px">Freiwillig, aber hilfreich: Jede Bedingung einzeln, damit man sie in der App abhaken kann. Nur was in den Bedingungen steht, Unbekanntes leer lassen.</p><div id="sparts"></div>'+partForm();
h+=sec("Kontoführung")+'<p class="note" style="margin:-4px 4px 10px">Wann ist das Konto kostenlos? Nur aus dem Preisverzeichnis bzw. der Seite der Bank, sonst leer lassen.</p><div class="row" style="gap:8px"><div>'+fld("Sonst € im Monat (0 = immer kostenlos)","fee","text","z. B. 4,90",known(o.fee)?String(o.fee).replace(".",","):"").replace('type="text"','type="text" inputmode="decimal"')+'</div><div>'+fld("Kostenlos ab Geldeingang €","freeIn","number","z. B. 700",z(o.freeIn))+'</div></div>'+fld("Kostenlos unter (Jahre)","freeAge","number","z. B. 28",z(o.freeAge))+'<label class="ckl"><input type="checkbox" data-f="freeEdu"'+(o.freeEdu?' checked':'')+'> Alter zählt nur in Schule, Ausbildung oder Studium</label>'+fld("Weitere Wege oder Einschränkungen","feeNote","text","z. B. oder 3 Zahlungen mit Apple Pay im Monat",o.feeNote);
var sel=function(l,k,opts,v){return'<label>'+l+'</label><select data-f="'+k+'">'+opts.map(function(x){return'<option value="'+x[0]+'"'+(String(v)===x[0]?' selected':'')+'>'+esc(x[1])+'</option>';}).join("")+'</select>';},tri=function(v){return v===true?"ja":v===false?"nein":"";};
h+=sec("Wer darf mitmachen")+'<p class="note" style="margin:-4px 4px 10px">Unbekanntes leer lassen. Nur die Sperrfrist ist Pflicht.</p><div class="row" style="gap:8px"><div>'+fld("Mindestalter","minAge","number","18",E?z(o.minAge):18)+'</div><div>'+fld("Höchstalter","maxAge","number","keins",z(o.maxAge))+'</div></div>'+fld("Sperrfrist: so viele Monate kein Konto bei der Bank *","lock","number","z. B. 12 (0 = keine)",E?o.lock:"")+'<label class="ckl"><input type="checkbox" data-f="lockNever"'+(o.lockNever?' checked':'')+'> Nur wer noch nie Kunde der Bank war</label>'+sel("Was zählt für die Sperrfrist?","lockScope",[["","steht nicht da"],["konto","nur ein früheres Girokonto"],["karte","nur eine frühere Kreditkarte"],["alle","jedes Produkt (auch Depot, Tagesgeld, Karte)"]],o.lockScope||"")+sel(esc("Kunden anderer Banken derselben Gruppe"+(siblings(o.bank).length?" ("+siblings(o.bank).join(", ")+")":" (z. B. comdirect bei der Commerzbank)")+"?"),"lockGroup",[["","steht nicht da"],["ja","ausgeschlossen"],["nein","dürfen mitmachen"]],tri(o.lockGroup))+fld("Auch ausgeschlossen: Kunden von","lockBanks","text","weitere Banken (Komma-Liste)",o.lockBanks)+sel("Wohnsitz in Deutschland nötig?","residentDe",[["","steht nicht da"],["ja","ja"]],tri(o.residentDe))+fld("Gilt für welches Konto?","product","text","z. B. Giro pur, Giro plus (nicht Basiskonto)",o.product);
h+=sec("Was du bekommst")+sel("Art der Prämie","payKind",[["","Geld"],["gutschein","Gutschein"],["punkte","Punkte"],["zins","Zinsbonus"],["sache","Sachprämie"]],o.payKind||"")+fld("Genauer (bei Gutschein, Punkten …)","payNote","text","z. B. Amazon-Gutschein",o.payNote)+'<p class="note" style="margin:4px 4px 0">Oben bei „Prämie in €“ immer den Wert in Euro eintragen.</p>';
h+=sec("Wichtig beim Antrag")+fld("Aktionscode","code","text","nur wenn man ihn eingeben muss",o.code)+'<div class="row" style="gap:8px"><div>'+sel("Eröffnen","openVia",[["","egal / steht nicht da"],["online","nur online"],["filiale","nur in der Filiale"]],o.openVia||"")+'</div><div>'+sel("Legitimation","ident",[["","egal / steht nicht da"],["video","nur Video-Ident"],["post","nur Post-Ident"],["eid","nur Online-Ausweis"]],o.ident||"")+'</div></div>'+sel("Mit Kunden werben Kunden kombinierbar?","refCombo",[["","steht nicht da"],["ja","ja"],["nein","nein"]],tri(o.refCombo))+'<div class="row" style="gap:8px"><div>'+fld("Quelle (Link)","source","url","https://",o.source)+'</div><div>'+fld("Geprüft am","checked","date","",o.checked||(E?"":todayIso))+'</div></div>';
SUBW=normParts(o.refParts);h+=sec("Werber-Prämie")+'<p class="note" style="margin:-4px 4px 10px">Was bekommt, wer jemanden wirbt, und wann? Nur was in den Bedingungen der Bank steht, sonst leer lassen. Die App erinnert den Werber dann am Tag nach der Auszahlung.</p><div class="row" style="gap:8px"><div>'+fld("Werber-Prämie in €","refBonus","number","z. B. 50",z0(o.refBonus))+'</div><div>'+fld("Auszahlung nach (Tagen)","refDays","number","z. B. 30",z0(o.refDays))+'</div></div>'+fld("Werbelimit (Personen je Werber)","refLimit","number","keins",z(o.refLimit))+sel("Fällig, wenn die geworbene Person …","refWhen",[["","steht nicht da"],["eroeffnung","ihr Konto eröffnet hat"],["bedingungen","ihre Bedingungen erfüllt hat"],["praemie","ihre Prämie bekommen hat"]],o.refWhen||"")+'<p class="note" style="margin:4px 4px 6px">Muss die geworbene Person für die Werber-Prämie noch mehr tun als für ihre eigene? Dann diese Bedingungen oben im Baukasten mit „Nur zusätzlich für die Werber-Prämie“ hinzufügen.</p><div id="swparts"></div>';
h+='<p class="note" id="err" style="color:var(--no)"></p><div class="btns"><button class="btn pri" id="subbtn" data-a="dosubmit"'+(E?' data-v="'+E.id+'"':'')+'>'+(E?'Speichern':'Zur Prüfung senden')+'</button></div>';if(SUBDRAFT&&!E){SUBP=SUBDRAFT.p.slice();SUBW=SUBDRAFT.w.slice();}sheet(h);if(SUBDRAFT&&!E)fillDraft(SUBDRAFT);renderSubParts();}
/* Entwurf beim Melden: Schließt sich das Blatt aus Versehen, ist beim nächsten Öffnen alles wieder da */
var SUBDRAFT=null;
function keepDraft(){var b=document.getElementById("subbtn");if(!b||b.dataset.v)return;var f=function(k){var e=document.querySelector('#sheet [data-f="'+k+'"]');return e?e.value.trim():"";};if(!f("bank")&&!f("amount")&&!f("cond")&&!SUBP.length&&!SUBW.length)return;var ck={};document.querySelectorAll('#sheet input[type="checkbox"][data-f]').forEach(function(e){ck[e.dataset.f]=e.checked;});SUBDRAFT={v:vals(),ck:ck,p:SUBP.slice(),w:SUBW.slice()};}
function fillDraft(d){document.querySelectorAll("#sheet [data-f]").forEach(function(e){var k=e.dataset.f;if(e.type==="checkbox"){if(k in d.ck)e.checked=d.ck[k];}else if(k in d.v)e.value=d.v[k];});}
document.getElementById("sheet").addEventListener("input",keepDraft);document.getElementById("sheet").addEventListener("change",keepDraft);
/* Baukasten für Bedingungs-Bausteine (Melden und Bearbeiten). Die Liste liegt in SUBP. */
var SUBP=[],SUBW=[];
function partForm(){return'<div class="box"><div class="t">Baustein hinzufügen</div><label>Für wen?</label><select data-f="pfor"><option value="">Bedingung für die Prämie der Aktion</option><option value="w">Nur zusätzlich für die Werber-Prämie</option></select><label>Was?</label><select data-f="pt">'+Object.keys(PTYPES).map(function(k){return'<option value="'+k+'">'+esc(PTYPES[k][0])+'</option>';}).join("")+'</select>'+
'<div class="row" style="gap:8px"><div>'+fld("Wie oft","pn","number","1")+'</div><div>'+fld("Mindestbetrag je Vorgang €","pmin","number","keiner")+'</div></div>'+fld("Summe zusammen € (bei „je Monat“: pro Monat)","psum","number","z. B. 500 Kartenumsatz")+'<label class="ckl"><input type="checkbox" data-f="pfremd"> Nicht von eigenen Konten (keine Eigenüberweisungen)</label>'+
'<label class="ckl"><input type="checkbox" data-f="pmon"> Je Kalendermonat (dann „Wie oft“ = Anzahl Monate; geht auch z. B. für „jeden Monat einloggen“)</label>'+fld("Bei „je Monat“: so oft pro Monat","pje","number","1")+'<label class="ckl"><input type="checkbox" data-f="pfolge"> Monate müssen aufeinanderfolgen</label>'+
'<div class="row" style="gap:8px"><div>'+fld("Ab Monat","pab","number","z. B. 2")+'</div><div>'+fld("Innerhalb (Monate)","pbis","number","z. B. 3")+'</div></div>'+fld("oder bis (Datum)","pdate","date","")+
fld("Hinweis bzw. Bedingung bei „Sonstiges“","ptxt","text","z. B. keine Eigenüberweisungen")+'<label class="ckl"><input type="checkbox" data-f="popt"> Freiwillig (Zusatzprämie)</label>'+fld("Teilprämie €","pamt","number","keine")+
'<p class="note" id="perr" style="color:var(--no)"></p><div class="btns"><button class="btn" data-a="padd">Baustein hinzufügen</button></div></div>';}
function renderSubParts(){keepDraft();var ew=document.getElementById("swparts");if(ew)ew.innerHTML=SUBW.length?'<div class="grp">'+partRows(SUBW,"").map(function(x,i){return'<div class="it flat"><div class="m">'+x+'</div><button class="nb" style="width:32px;height:32px" data-a="pwdel" data-v="'+i+'" aria-label="Baustein entfernen">'+ic("x",14)+'</button></div>';}).join("")+'</div>':'';
var el=document.getElementById("sparts");if(!el)return;
el.innerHTML=SUBP.length?'<div class="grp">'+partRows(SUBP,"").map(function(x,i){return'<div class="it flat"><div class="m">'+x+'</div><button class="nb" style="width:32px;height:32px" data-a="pdel" data-v="'+i+'" aria-label="Baustein entfernen">'+ic("x",14)+'</button></div>';}).join("")+'</div>':'<div class="grp"><div class="muted">Noch keine Bausteine. Dann zählt die App nur die Schritte oben.</div></div>';}
function offerVals(v,isNew){var e="",n=function(x){return String(x==null?"":x).trim();};if(!v.bank.trim()||!v.cond.trim())e="Bitte mindestens Bank und Bedingungen eintragen.";
else if(!(num(v.amount)>0))e="Bitte trag die Prämie in Euro ein (bei Gutschein oder Sachprämie den Wert).";
else if(!n(v.lock)||!(Number(v.lock)>=0&&Number(v.lock)<=120))e="Bitte trag die Sperrfrist in Monaten ein (0 bis 120, 0 = keine). Sie steht in den Bedingungen, z. B. „in den letzten 12 Monaten kein Girokonto“.";
else if(n(v.maxAge)&&num(v.maxAge)>0&&num(v.minAge)>num(v.maxAge))e="Das Mindestalter ist höher als das Höchstalter.";
else if(isNew&&v.until&&v.until<todayIso)e="Das Enddatum liegt in der Vergangenheit. Läuft die Aktion noch?";
else if(n(v.condM)&&v.condUntil)e="Bei „Bedingungen in“ bitte nur Monate oder ein Datum eintragen, nicht beides.";
else if(n(v.payM)&&v.payDate)e="Bei „Prämie nach“ bitte nur Monate oder ein Datum eintragen, nicht beides.";
else if(v.bank.trim().length>60)e="Der Bankname ist zu lang (höchstens 60 Zeichen).";
else if(v.cond.trim().length>500)e="Die Bedingungen sind zu lang (höchstens 500 Zeichen).";
else if(v.link.trim()&&!safe(v.link.trim()))e="Der Link muss mit https:// beginnen und darf keine Leerzeichen enthalten.";
else if(num(v.amount)>100000)e="Die Prämie wirkt zu hoch. Bitte prüf den Betrag.";
else if(String(v.fee||"").trim()&&!(Number(String(v.fee).replace(",","."))>=0&&Number(String(v.fee).replace(",","."))<=100))e="Die Kontoführung muss zwischen 0 und 100 € im Monat liegen.";
else if(String(v.source||"").trim()&&!safe(String(v.source).trim()))e="Die Quelle muss ein Link mit https:// sein.";
else if(/\s/.test(String(v.code||"").trim()))e="Der Aktionscode darf keine Leerzeichen enthalten.";
else if(String(v.feeNote||"").trim().length>300)e="Der Hinweis zur Kontoführung ist zu lang (höchstens 300 Zeichen).";
return e;}
async function doSubmit(editId){var v=vals();v.bank=bankName(v.bank);var e=offerVals(v,!editId),b=document.getElementById("subbtn");if(e){document.getElementById("err").textContent=e;return;}
b.disabled=true;b.textContent="Wird gesendet …";
var f={bank:v.bank,amount:num(v.amount),cond:v.cond,sn:num(v.sn),su:v.su,link:v.link,until:v.until,minAge:num(v.minAge),maxAge:num(v.maxAge),lock:num(v.lock),refLimit:num(v.refLimit),condM:v.condM,condUntil:v.condUntil,payM:v.payM,payDate:v.payDate,keepM:v.keepM,parts:SUBP.slice(),fee:v.fee,freeIn:v.freeIn,freeAge:v.freeAge,freeEdu:!!(document.querySelector('#sheet [data-f="freeEdu"]')||{}).checked,feeNote:v.feeNote,lockNever:!!(document.querySelector('#sheet [data-f="lockNever"]')||{}).checked,lockScope:v.lockScope,lockBanks:v.lockBanks,lockGroup:v.lockGroup,residentDe:v.residentDe,product:v.product,payKind:v.payKind||"geld",payNote:v.payNote,code:v.code,openVia:v.openVia,ident:v.ident,refCombo:v.refCombo,source:v.source,checked:v.checked,refBonus:v.refBonus,refWhen:v.refWhen,refDays:v.refDays,refParts:SUBW.slice()};
if(editId){try{var rvw=(offer(editId)||{}).status==="review";f.schufa=!!(offer(editId)||{}).schufa;await CM.updateOffer(editId,f);await CM.loadPublic();toast("Gespeichert.");if(rvw)openAdmin();else openOffer(editId);}catch(x){document.getElementById("err").textContent=niceError(x);b.disabled=false;b.textContent="Speichern";}return;}
var nx=null;try{nx=await CM.submitOffer(f);SUBDRAFT=null;}
catch(x){document.getElementById("err").textContent=niceError(x);b.disabled=false;b.textContent="Zur Prüfung senden";return;}
if(nx.status==="ok"){toast("Veröffentlicht. Die Aktion steht jetzt im Pool.");openOffer(nx.id);return;}
sheet('<div style="text-align:center;padding:20px 8px"><span class="ico ac" style="width:64px;height:64px;margin:0 auto">'+ic("check",30,2.2)+'</span><h1 style="margin-top:16px">Eingereicht</h1><p style="color:var(--mu);margin:0">Deine Aktion bei <b style="color:var(--ink)">'+esc(v.bank.trim())+'</b> ist jetzt in Prüfung. Nach der Freigabe steht sie für alle im Aktions-Pool, und du bekommst Ranking-Punkte. Den Stand siehst du unter Konto.</p></div><div class="btns"><button class="btn" data-a="close">Fertig</button><button class="btn pri" data-a="startnew" data-v="'+nx.id+'">Selbst starten</button></div>');}

/* Admin-Bereich: nur sichtbar, wenn die Datenbank sagt, dass ich Admin bin.
   Die eigentliche Prüfung macht die Datenbank (Zugriffsregeln), nicht dieser Code. */
var ADM={q:[],m:[]};
async function openAdmin(){if(!C.admin)return;sheet(H("Admin-Bereich")+'<div class="muted">Lädt …</div>');
try{var r=await Promise.all([CM.adminQueue(),CM.openReports()]);ADM.q=r[0];ADM.m=r[1];}catch(e){sheet(H("Admin-Bereich")+'<p class="note">'+esc(niceError(e))+'</p>');return;}
renderAdmin();}
/* Weitere Angaben einer gemeldeten Aktion, damit man vor dem Freigeben alles sieht */
function admMore(o){var sr=safe(o.source),x=[o.product?'Gilt für: '+esc(o.product):'',feeShort(o)?esc(feeShort(o)):'',
o.condM?'Bedingungen in '+o.condM+' Mon.':o.condUntil?'Bedingungen bis '+fmt(o.condUntil):'',o.payM?'Prämie nach '+o.payM+' Mon.':o.payDate?'Prämie bis '+fmt(o.payDate):'',
known(o.refBonus)?'Werber-Prämie '+eur(o.refBonus):'',o.code?'Aktionscode '+esc(o.code):'',o.checked?'geprüft am '+fmt(o.checked):''].filter(Boolean);
return(x.length?'<div class="s" style="margin-top:6px">'+x.join(' · ')+'</div>':'')+(sr?'<a href="'+esc(sr)+'" target="_blank" rel="noopener noreferrer" class="s" style="color:var(--ac);display:inline-flex;gap:4px;align-items:center;margin-top:6px;margin-right:14px">Quelle prüfen '+ic("ext",13)+'</a>':'<div class="s" style="margin-top:6px;color:var(--wa)">Keine Quelle angegeben</div>')+
'<button class="inl" style="display:block;margin-top:8px;font-weight:500" data-a="offeredit" data-v="'+o.id+'">Alle Angaben ansehen und bearbeiten</button>';}
function renderAdmin(){var rv=ADM.q,h=H("Admin-Bereich")+sec("In Prüfung",rv.length);
if(!rv.length)h+='<div class="grp"><div class="muted">Nichts zu prüfen</div></div>';
rv.forEach(function(o){var lk=safe(o.link);h+='<div class="box"><div style="display:flex;gap:12px;align-items:center">'+mono(o.bank,"#6b7280")+'<div class="m" style="flex:1"><div class="t">'+esc(o.bank)+'</div><div class="s">von '+esc(o.byName)+'</div></div><span class="amt">'+eur(o.amount)+'</span></div><div style="margin-top:12px;font-size:14px">'+esc(o.cond)+'</div>'+(o.parts&&o.parts.length?'<div class="s" style="margin-top:8px">'+partRows(o.parts,"").join("")+'</div>':'')+'<div class="s" style="margin-top:4px">'+(o.sn?o.sn+' '+esc(o.su)+' · ':'')+'Alter '+ageTxt(o)+' · Sperre '+(o.lock||0)+' Monate'+(o.refLimit?' · Werbelimit '+o.refLimit:'')+(o.until?' · bis '+fmt(o.until):'')+'</div>'+(lk?'<a href="'+esc(lk)+'" target="_blank" rel="noopener noreferrer" class="s" style="color:var(--ac);display:inline-flex;gap:4px;align-items:center;margin-top:6px">Link prüfen '+ic("ext",13)+'</a>':'<div class="s" style="margin-top:6px">Kein Link angegeben</div>')+admMore(o)+'<div class="btns" style="margin-top:14px"><button class="btn del" data-a="reject" data-v="'+o.id+'">Ablehnen</button><button class="btn dark" data-a="approve" data-v="'+o.id+'">Freigeben</button></div></div>';});
var msgs=ADM.m;h+=sec("Nachrichten an das Team",msgs.length);if(!msgs.length)h+='<div class="grp"><div class="muted">Keine offenen Nachrichten</div></div>';
msgs.forEach(function(x){var o=x.oid?offer(x.oid):null;h+='<div class="box"><div style="display:flex;gap:12px;align-items:center">'+(o?mono(o.bank,"#6b7280",36):'<span class="ico" style="width:36px;height:36px">'+ic("mail",18)+'</span>')+'<div style="flex:1"><div class="t">'+esc(x.cat)+'</div><div class="s">'+(o?esc(o.bank):'Allgemein')+' · von '+esc(x.name)+' · '+when(x.t)+'</div></div></div><div style="margin-top:10px;font-size:14px;white-space:pre-wrap">'+esc(x.x)+'</div><div class="btns" style="margin-top:12px">'+(o?'<button class="btn" data-a="archive" data-v="'+o.id+'" data-confirm="1"><span data-lbl>Aktion archivieren</span></button>':'')+'<button class="btn dark" data-a="msgdone" data-v="'+x.id+'">Erledigt</button></div></div>';});
if(CM.HAS_KINDS){var bis=Object.keys(C.bankInfo).map(function(k){return C.bankInfo[k];}).sort(function(x,y){return x.bank.localeCompare(y.bank);});
h+=sec("Werbe-Arten der Banken",bis.length)+'<div class="grp">'+(bis.length?bis.map(function(i){return'<div class="it flat">'+mono(i.bank,"#64748b",36)+'<div class="m"><div class="t">'+esc(i.bank)+'</div><div class="s">'+(i.kind?(i.code&&i.kind==="link"?"Ein Code für alle":i.code&&i.kind==="einzeln"?"Eigener Code je Person":KIND_T[i.kind]):'Art offen')+' · '+(i.max===null?'Limit unbekannt':i.max>0?'max. '+i.max+' '+PER_T[i.period]:'unbegrenzt')+(i.claimM!==null?' · Frist '+i.claimM+' Mon.':'')+(i.checked?' · geprüft '+fmt(i.checked):'')+(i.cancelUrl?' · Kündigungsseite':'')+'</div></div><button class="nb" style="width:32px;height:32px" data-a="bidel" data-v="'+esc(i.id)+'" data-confirm="1" aria-label="'+esc(i.bank)+' entfernen">'+ic("x",14)+'</button></div>';}).join(""):'<div class="muted">Noch keine</div>')+'</div>';
h+='<div class="box"><div class="t">Werbe-Art eintragen oder ändern</div><p class="s" style="margin:4px 0 0">Nur aus den offiziellen Bedingungen der Bank. Unbekanntes leer lassen, dann stellen die Werber es selbst ein.</p>'+bankFld("Bank","ibank","z. B. Postbank","")+'<label>Art</label><select data-f="ikind"><option value="">unbekannt</option>'+CM.KINDS.map(function(x){return'<option value="'+x+'">'+KIND_T[x]+'</option>'+(CM.HAS_REFCODE&&x==="link"?'<option value="code">Ein Code für alle</option>':CM.HAS_REFCODE&&x==="einzeln"?'<option value="einzelnc">Eigener Code je Person</option>':'');}).join("")+'</select><div class="row" style="gap:8px"><div>'+fld("Höchstens (0 = unbegrenzt)","imax","number","unbekannt")+'</div><div><label>Zeitraum</label><select data-f="iper">'+CM.PERIODS.map(function(x){return'<option value="'+x+'"'+(x==="jahr"?' selected':'')+'>'+PER_T[x]+'</option>';}).join("")+'</select></div></div>'+fld("Frist zum Melden bzw. Code-Eingabe (Monate nach Eröffnung)","iclaim","number","unbekannt")+fld("Hinweis für Geworbene","inote","text","z. B. welche Angaben der Werber braucht")+fld("Quelle (Link zu den Bedingungen)","isrc","text","https://…")+fld("Kündigungsseite der Bank (leer, wenn es keine gibt)","icancel","text","https://…")+'<p class="note" id="ierr" style="color:var(--no)"></p><div class="btns"><button class="btn pri" data-a="biadd">Speichern</button></div></div>';}
h+=sec("Tagesgeld-Zinsen",C.rates.length)+'<div class="grp">';
C.rates.forEach(function(t){h+='<div class="it flat">'+mono(t.bank,"#64748b",36)+'<div class="m"><div class="t">'+esc(t.bank)+'</div><div class="s">'+pct(t.r)+(t.n?' für '+t.n+' Mon., danach '+pct(t.r2):' ohne Befristung')+(t.max?' · bis '+eur(t.max):'')+'</div></div><button class="nb" style="width:32px;height:32px" data-a="ratedel" data-v="'+t.id+'" data-confirm="1" aria-label="'+esc(t.bank)+' entfernen">'+ic("x",14)+'</button></div>';});
h+='</div><div class="box"><div class="t">Zins eintragen</div>'+fld("Bank","rbank","text","z. B. Consorsbank")+'<div class="row" style="gap:8px"><div>'+fld("Zins in %","rr","text","3,0")+'</div><div>'+fld("für Monate","rn","number","6")+'</div></div><div class="row" style="gap:8px"><div>'+fld("danach %","rr2","text","1,0")+'</div><div>'+fld("Höchstbetrag €","rmax","number","kein Limit")+'</div></div><p class="note" id="rerr" style="color:var(--no)"></p><div class="btns"><button class="btn dark" data-a="rateadd">Eintragen</button></div></div>';
sheet(h,true);}

/* Hilfe-Chat je Aktion. Lesen und schreiben regelt die Datenbank. */
var CHAT=[];
async function openCom(id,keep){cur=id;var oth=id===CM.OTHER,o=oth?{bank:"Anderes Thema"}:offer(id);if(!o)return;var pub=SCOPE==="p";
if(!keep)sheet(backBtn("ask","Zurück",id)+H(esc(o.bank))+'<div class="muted">Lädt …</div>',false,true);
var hp=[],cnt=0;try{var r=await Promise.all([CM.messages(id,pub?"public":"friends"),oth?(pub?0:[]):pub?CM.doneCount(id):CM.helpers(id)]);CHAT=r[0];if(pub)cnt=r[1];else hp=r[1];}
catch(e){sheet(backBtn("ask","Zurück",id)+H(esc(o.bank))+'<p class="note">'+esc(niceError(e))+'</p>',false,true);return;}
if(cur!==id||document.getElementById("ov").classList.contains("hide"))return;
var n=pub?cnt:hp.length,h=backBtn("ask","Zurück",id)+H(esc(o.bank));
h+='<div class="seg"><button data-a="cscope" data-v="f" class="'+(pub?'':'on')+'">'+ic("com",17)+'Freundeskreis</button><button data-a="cscope" data-v="p" class="'+(pub?'on':'')+'">'+ic("chat",17)+'Öffentlich</button></div>';
if(oth)h+='<div class="box"><div class="t">Fragen, die zu keiner Aktion passen</div><div class="s">'+(pub?'Öffentlich: Alle Nutzer sehen deine Frage und deinen Namen.':'Nur Leute, denen du folgst, sehen diese Fragen.')+'</div></div>';
else h+='<div class="box"><div class="t">'+(n?n+(pub?(n===1?' Person hat':' Personen haben'):(n===1?' Freund hat':' Freunde haben'))+' die Aktion geschafft':'Noch hat '+(pub?'niemand':'keiner deiner Freunde')+' die Aktion geschafft')+'</div><div class="s">'+(pub?'Öffentlich: Alle Nutzer sehen deine Frage und deinen Namen.':'Nur Leute, denen du folgst, sehen diese Fragen.')+'</div>'+(pub||!hp.length?'':'<div class="avs">'+hp.map(function(u){return'<span class="avi">'+av(u,40)+esc(u.name.split(" ")[0])+'</span>';}).join("")+'</div>')+'</div>';
if(!CHAT.length)h+='<p class="note" style="text-align:center;margin:20px 0">Noch keine Fragen. Stell die erste.</p>';
var hpIds={};hp.forEach(function(u){hpIds[u.id]=1;});
CHAT.forEach(function(m,i){var fr=m.mine||C.people.some(function(p){return p.id===m.u&&p.rel==="friend";}),u={id:m.u,name:m.name};
h+='<div class="msg'+(m.mine?' me':'')+'">'+(fr?av(m.mine?me():u,30):av({name:m.name,color:"#8b8f9c"},30))+'<div class="bub"><div class="s"><b>'+esc(m.mine?"Du":m.name)+'</b>'+(hpIds[m.u]&&!m.mine?' · <span class="okt">geschafft</span>':'')+' · '+when(m.t)+'</div><div style="white-space:pre-wrap">'+esc(m.x)+'</div>';
if(!m.mine)h+='<span style="display:flex;gap:6px;flex-wrap:wrap"><button class="pill like'+(m.liked?' ac':'')+'" data-a="like" data-v="'+i+'"'+(m.liked?' disabled':'')+'>'+ic("thumb",14)+(m.liked?'Danke gesagt':'Hat mir geholfen')+'</button>'+(C.admin?'<button class="pill" data-a="msgdel" data-v="'+i+'" data-confirm="1"><span data-lbl>Löschen</span></button>':'<button class="pill" data-a="msgreport" data-v="'+i+'">Melden</button>')+'</span>';
else h+='<button class="pill" data-a="msgdel" data-v="'+i+'" data-confirm="1"><span data-lbl>Löschen</span></button>';
h+='</div></div>';});
h+='<p class="note">Keine Kontonummern, IBAN oder Passwörter in den Chat schreiben.</p>';
h+='<div class="cin"><textarea id="cmsg" rows="1" maxlength="2000" placeholder="'+(pub?'Öffentlich fragen':'Deine Freunde fragen')+'" aria-label="Nachricht"></textarea><button class="send" data-a="send" aria-label="Senden">'+ic("send",20,2.2)+'</button></div>';
sheet(h,keep,true);var sh=document.getElementById("sheet"),ta=document.getElementById("cmsg");
ta.addEventListener("input",function(){growTa(ta);});if(!keep)sh.scrollTop=sh.scrollHeight;}
/* Eingabefeld wächst mit dem Text, bis etwa ein Drittel des Bildschirms, danach scrollt es */
function growTa(t){t.style.height="auto";t.style.height=Math.min(t.scrollHeight+2,Math.round(window.innerHeight*.35))+"px";}
var CATS=["Bedingungen stimmen nicht mehr","Aktion ist abgelaufen","Problem mit einem Werbelink","Unangemessener Beitrag im Chat","Frage zur App","Feedback","Sonstiges"];
function openContact(oid,cat,text,back){if(!currentUser()){sheet(H("Prämio-Team schreiben")+needLogin("Damit wir antworten und Missbrauch verhindern können, brauchst du für Nachrichten ein Konto."));return;}
var o=oid?offer(oid):null;
var h=(back?backBtn("ask","Zurück",back):'')+H("Prämio-Team schreiben")+'<p class="note" style="margin-top:-8px">Deine Nachricht geht an das Prämio-Team. Es sieht deinen Namen, aber nicht deine E-Mail-Adresse oder deine Aktionen.</p>';
h+='<label>Zu welcher Aktion?</label><select data-f="oid"><option value="">Allgemein, keine bestimmte Aktion</option>'+pool().map(function(p){return'<option value="'+p.id+'"'+(p.id===oid?' selected':'')+'>'+esc(p.bank)+'</option>';}).join("")+'</select>';
h+='<label>Worum geht es?</label><select data-f="cat">'+CATS.map(function(c){return'<option'+(c===cat?' selected':'')+'>'+c+'</option>';}).join("")+'</select><label>Nachricht</label><textarea data-f="x" rows="4" maxlength="2000" placeholder="Was passt nicht? Je genauer, desto schneller geht es.">'+esc(text||"")+'</textarea><p class="note" id="err" style="color:var(--no)"></p><div class="btns"><button class="btn" data-a="close">Abbrechen</button><button class="btn pri" id="cbtn" data-a="docontact">Senden</button></div>';sheet(h);}

/* Profil-Daten bearbeiten */
function openProfile(){var P=S.profile;
var h=backBtn("settings","Zurück")+H("Daten ändern")+'<div class="row" style="gap:8px"><div>'+fld("Vorname","first","text","Vorname",P.first)+'</div><div>'+fld("Nachname","last","text","Nachname",P.last)+'</div></div>'+fld("Geburtsdatum","birth","date","",P.birth);
h+='<label>Verdienst du im Jahr mehr als 12.348 € (Grundfreibetrag 2026)?</label><select data-f="tax">'+[["yes","Ja"],["no","Nein"],["","Weiß nicht"]].map(function(o){return'<option value="'+o[0]+'"'+((P.tax||"")===o[0]?' selected':'')+'>'+o[1]+'</option>';}).join("")+'</select><p class="note">Nur wenn ja, ist die Freigrenze von 256 € für dich wichtig. Bei „Weiß nicht“ wird sie sicherheitshalber angezeigt.</p>';
h+=''+fld("Verschiebbares Kapital in € (freiwillig)","cap","number","5000",P.cap||"")+'<label>Wer sieht diese Angabe?</label><select data-f="capVis"><option value="me"'+(P.capVis!=="friends"?" selected":"")+'>Nur ich</option><option value="friends"'+(P.capVis==="friends"?" selected":"")+'>Meine Freunde (für Überweisungsbuddys)</option></select><p class="note">Nur für dich: Der Zinsrechner nutzt den Betrag. Für Freunde: Sie sehen, dass du bei Geldeingängen aushelfen kannst.</p>';
h+='<p class="note" id="perr" style="color:var(--no)"></p><div class="btns"><button class="btn" data-a="close">Abbrechen</button><button class="btn pri" data-a="profsave">Speichern</button></div>';sheet(h);}
function openBankAdd(){sheet(H("Bank hinzufügen")+bankFld("Bank","bank","z. B. DKB")+fld("Gekündigt am","closed","date")+'<p class="note">Leer lassen, wenn das Konto noch offen ist.</p><label>Was hattest du dort?</label>'+PRODS.map(function(x){return'<label class="ckl"><input type="checkbox" data-p="'+x[0]+'"'+(x[0]==="giro"?' checked':'')+'> '+x[1]+'</label>';}).join("")+'<p class="note">Manche Aktionen zählen nur ein früheres Girokonto, andere auch Depot oder Tagesgeld.</p><p class="note" id="err" style="color:var(--no)"></p><div class="btns"><button class="btn" data-a="close">Abbrechen</button><button class="btn pri" data-a="hadd">Hinzufügen</button></div>');}
/* Personen suchen und folgen: Fremde sehen nur den Namen */
function personRow(u){var r=u.rel||"none",b;
if(r==="friend")b='<span class="bdg ok"><i></i>Freund</span>';
else if(r==="outgoing")b='<button class="pill" data-a="unfollow" data-v="'+u.id+'">Angefragt</button>';
else if(r==="incoming")b='<span style="display:flex;gap:6px"><button class="pill" data-a="decline" data-v="'+u.id+'">Ablehnen</button><button class="pill ac" data-a="accept" data-v="'+u.id+'">Annehmen</button></span>';
else b='<button class="pill ac" data-a="follow" data-v="'+u.id+'">Folgen</button>';
return'<div class="it flat">'+(r==="friend"?av(u,40):av({name:u.name,color:"#8b8f9c"},40))+'<div class="m"><div class="t">'+esc(u.name)+(u.dev?'<span class="tg ac">Prämio-Team</span>':'')+'</div>'+(r==="incoming"?'<div class="s">möchte dir folgen</div>':'')+'</div>'+b+'</div>';}
/* Suche läuft in der Datenbank (mind. 2 Zeichen, max. 20 Treffer). Tippen wird kurz abgewartet. */
var SRCH={t:null,n:0,res:{}};
function searchInto(elId,q){var el=document.getElementById(elId);if(!el)return;q=String(q||"").trim();clearTimeout(SRCH.t);
if(!currentUser()){el.innerHTML='<div class="muted">Melde dich an, um Freunde zu finden.</div>';return;}
if(q.length<2){el.innerHTML='<div class="muted">Gib mindestens 2 Buchstaben ein.</div>';return;}
el.innerHTML='<div class="muted">Sucht …</div>';var n=++SRCH.n;
SRCH.t=setTimeout(async function(){try{var list=await CM.searchPeople(q);if(n!==SRCH.n)return;list.forEach(function(u){SRCH.res[u.id]=u;});
var e2=document.getElementById(elId);if(e2)e2.innerHTML=list.length?list.map(personRow).join(""):'<div class="muted">Niemand mit diesem Namen gefunden</div>';}
catch(e){var e3=document.getElementById(elId);if(e3)e3.innerHTML='<div class="muted">'+esc(niceError(e))+'</div>';}},300);}
var FRQ="";
function openFriends(keep){var inc=C.people.filter(function(u){return u.rel==="incoming";}),fr=friends(),pen=C.people.filter(function(u){return u.rel==="outgoing";});
if(!currentUser()){sheet(H("Leute, denen ich folge")+needLogin("Um Freunden zu folgen, brauchst du ein Konto. So finden sie dich über deinen Namen."));return;}
var h='<div id="frw">'+H("Leute, denen ich folge")+'<input id="frq" placeholder="Namen suchen" value="'+esc(FRQ)+'" aria-label="Namen suchen" autocomplete="off" maxlength="60"><div class="grp" id="frr" style="margin-top:10px'+(FRQ?'':';display:none')+'"></div>';
if(inc.length)h+=sec("Anfragen an dich",inc.length)+'<div class="grp">'+inc.map(personRow).join("")+'</div>';
h+=sec("Freunde",fr.length)+'<div class="grp">'+(fr.length?fr.map(function(u){return'<div class="it flat"><button class="itb" data-a="who" data-v="'+esc(u.id)+'">'+av(u,40)+'<div class="m"><div class="t">'+esc(u.name)+(u.dev?'<span class="tg ac">Prämio-Team</span>':'')+'</div>'+(u.liq?'<div class="s">Kann bis '+eur(u.liq)+' vorstrecken</div>':'<div class="s">Profil und Werbelinks</div>')+'</div></button><button class="pill" data-a="unfollow" data-v="'+u.id+'" data-confirm="1">Entfolgen</button></div>';}).join(""):'<div class="muted">Noch keine Freunde. Such oben nach Namen.</div>')+'</div>';
if(pen.length)h+=sec("Angefragt",pen.length)+'<div class="grp">'+pen.map(personRow).join("")+'</div>';
h+='<div class="btns"><button class="btn" data-a="invite">'+ic("link",18)+' Freunde zu Prämio einladen</button></div>';
h+='<p class="note">Andere sehen von dir nur deinen Namen. Deine Aktionen, dein Geburtsdatum und deine E-Mail sieht niemand. Freunde sehen deine geschafften Aktionen, deine Punkte und deine Werbelinks.</p></div>';sheet(h,keep);
if(FRQ)searchInto("frr",FRQ);}
async function refreshPeople(){try{await CM.loadMine();buildNav();}catch(e){console.warn(e);}
var q=document.getElementById("obq");if(q)searchInto("obr",q.value);
if(document.getElementById("frw")&&!document.getElementById("ov").classList.contains("hide"))openFriends(true);
else if(document.getElementById("ov").classList.contains("hide"))render();}
async function friendAct(fn,okMsg){try{var r=await fn();if(okMsg)toast(typeof okMsg==="function"?okMsg(r):okMsg);}catch(e){toast(niceError(e));}refreshPeople();}

/* Einrichtung beim ersten Öffnen */
var OB=0,OBN=7,OBD={};
/* Längste Neukunden-Frist, die wir in Bank-Bedingungen gefunden haben (Commerzbank: 24 Monate, Stand 12/2026). Meist sind es 6 oder 12. */
var NEU_MAX=24;
/* Eingaben im Banken-Schritt merken, bevor neu gezeichnet wird */
function obKeep(){var b=document.getElementById("obhb"),c=document.getElementById("obhc");if(b)OBD.hb=b.value;if(c)OBD.hc=c.value;}
function choice(key,val,title,sub){var on=String(OBD[key])===String(val);return'<button class="ch'+(on?' on':'')+'" data-a="obpick" data-v="'+key+'|'+val+'"><span class="chr"><i></i></span><span><span class="t">'+title+'</span>'+(sub?'<span class="s" style="display:block">'+sub+'</span>':'')+'</span></button>';}
/* Vorschau nur mit deinem eingetragenen Betrag und den gepflegten Zinsen aus der Datenbank, sonst ohne Zahl */
function obZinsPreview(){var el=document.getElementById("obzp");if(!el)return;var box=el.parentNode,cap=num(OBD.cap),t=C.rates.slice().sort(function(a,b){return zinsCalc(b,cap,6)-zinsCalc(a,cap,6);})[0];
if(!cap||!t){box.innerHTML='<div class="lab">Was bringt das?</div><div class="s" style="margin-top:4px">'+(!cap?'Trag im Schritt davor einen Betrag ein, dann rechnet die App hier mit den aktuellen Tagesgeld-Zinsen.':'Gerade sind keine Tagesgeld-Zinsen hinterlegt. Sobald sie da sind, rechnet die App sie im Zinshopping-Tab aus.')+'</div>';return;}
document.getElementById("obzl").textContent="Mit "+eur(cap)+" in 6 Monaten bei "+t.bank;var a=ratesAge();document.getElementById("obzs").textContent=pct(t.r)+(t.n?" für "+t.n+" Mon., danach "+pct(t.r2):" ohne Befristung")+(a?", Stand "+a:"")+". Ohne Gewähr, es gelten die Bedingungen der Bank.";countUp(el,zinsCalc(t,cap,6),1100);}
function renderOb(same0){var el=document.getElementById("ob"),P=S.profile;
if(OBD.tax==null)OBD={tax:P.tax||"",capVis:P.capVis||"me",cap:P.cap||"",zins:P.zins?"1":""};
var h='<div class="obin'+(same0?' still':'')+'">'+obProg(OB?OB+INTRO.length:0);
if(OB===0)h+=authHtml("ob");
if(OB===1)h+='<div class="obh">Dein Profil</div><p class="obp">Richte kurz dein Profil ein. Bitte mit deinem echten Namen, damit deine Freunde dich finden. Andere sehen nur deinen Namen.</p><div class="obpic"><div class="pw" id="obav">'+av(me(),72)+'</div><div><label class="btn obpb">'+ic("cam",16,2)+'<span>'+(P.photo?'Anderes Profilbild':'Profilbild hochladen')+'</span><input type="file" id="obphoto" accept="image/*" hidden></label><div class="s">Freiwillig. Deine Freunde erkennen dich so leichter.</div></div></div><div class="row" style="gap:8px"><div><label for="obf">Vorname</label><input id="obf" value="'+esc(P.first)+'" autocomplete="given-name"></div><div><label for="obl">Nachname</label><input id="obl" value="'+esc(P.last)+'" autocomplete="family-name"></div></div><label for="obbd">Geburtsdatum</label><input id="obbd" type="date" value="'+esc(P.birth)+'"><p class="note">Nur für dich sichtbar. Damit prüft die App, für welche Aktionen du alt genug bist.</p><p class="note" id="oberr" style="color:var(--no)"></p><div class="obsp"></div><div class="btns"><button class="btn" data-a="obback">Zurück</button><button class="btn pri" data-a="obnext">Weiter</button></div>';
if(OB===2){var hs=OBD.hst||"open";h+='<div class="obh">Deine Banken</div><p class="obp">Bei welchen Banken hast du ein Konto, oder hattest eins in den <b>letzten '+NEU_MAX+' Monaten</b>? Prämien gibt es meist nur für Neukunden, und je nach Bank musst du 6 bis '+NEU_MAX+' Monate weg gewesen sein. So zeigt dir Prämio nur Aktionen, bei denen du mitmachen kannst.</p>';
if(P.history.length)h+='<div class="grp" id="obhl">'+P.history.map(function(x,i){return'<div class="it flat">'+mono(x.bank,"#6b7280",34)+'<div class="m"><div class="t">'+esc(x.bank)+'</div><div class="s">'+(x.closed?'Gekündigt am '+fmt(x.closed):'Konto noch offen')+'</div></div><button class="nb" style="width:32px;height:32px" data-a="obhdel" data-v="'+i+'" aria-label="'+esc(x.bank)+' entfernen">'+ic("x",14)+'</button></div>';}).join("")+'</div>';
h+='<div class="box obadd"><label for="obhb">Bank</label>'+bankInp('id="obhb"',OBD.hb||"","z. B. DKB")+'<div class="chs" style="margin-top:10px">'+choice("hst","open","Konto ist noch offen","")+choice("hst","closed","Schon gekündigt","")+'</div>'+(hs==="closed"?'<label for="obhc">Gekündigt am</label><input id="obhc" type="date" max="'+iso(new Date())+'" value="'+esc(OBD.hc||"")+'"><p class="note">Ungefähr reicht. Ältere Konten als '+NEU_MAX+' Monate musst du nicht eintragen.</p>':'')+'<p class="note" id="obherr" style="color:var(--no)"></p><button class="btn" style="width:100%;margin-top:6px" data-a="obhadd">'+ic("plus",16,2.2)+' Bank hinzufügen</button></div>';
h+='<p class="note">Nur für dich sichtbar. Du kannst das später unter Konto → Deine Banken ändern.</p><div class="obsp"></div><div class="btns"><button class="btn" data-a="obback">Zurück</button><button class="btn pri" data-a="obnext">'+(P.history.length?'Weiter':'Keine Banken, weiter')+'</button></div>';}
if(OB===3)h+='<div class="obh">Dein Einkommen</div><p class="obp">Verdienst du im Jahr mehr als 12.348 € (Grundfreibetrag 2026)? Nur dann ist die Freigrenze von 256 € für Prämien wichtig.</p><div class="chs">'+choice("tax","yes","Ja","Die App behält die 256-€-Grenze für dich im Blick")+choice("tax","no","Nein","Die Grenze wird ausgeblendet")+choice("tax","","Weiß ich nicht","Die Grenze wird sicherheitshalber angezeigt")+'</div><div class="obsp"></div><div class="btns"><button class="btn" data-a="obback">Zurück</button><button class="btn pri" data-a="obnext">Weiter</button></div>';
if(OB===4)h+='<div class="obh">Verschiebbares Kapital</div><p class="obp">Wie viel Geld könntest du kurzfristig zwischen Konten bewegen? Freiwillig. Damit rechnet die App Zinsen aus und findet Überweisungsbuddys.</p><label for="obcap">Betrag in €</label><input id="obcap" type="number" inputmode="decimal" value="'+esc(OBD.cap)+'" placeholder="z. B. 5000"><div class="chips" style="margin-top:10px">'+[1000,2500,5000,10000].map(function(v){return'<button class="chip lt" style="border:0;cursor:pointer" data-a="obchip" data-v="'+v+'">'+eur(v)+'</button>';}).join("")+'</div><label>Wer sieht den Betrag?</label><div class="chs">'+choice("capVis","me","Nur ich","Nur für den Zinsrechner")+choice("capVis","friends","Meine Freunde","Sie sehen, dass du als Überweisungsbuddy aushelfen kannst")+'</div><div class="obsp"></div><div class="btns"><button class="btn" data-a="obback">Zurück</button><button class="btn pri" data-a="obnext">Weiter</button></div>';
if(OB===5)h+='<div class="obh">Zinshopping</div><p class="obp">Viele Banken zahlen Neukunden für ein paar Monate höhere Tagesgeldzinsen. Wer sein Geld dorthin verschiebt, verdient nebenbei mit. Die App ist in erster Linie für Prämien, Zinshopping kannst du dazuschalten.</p><div class="box zbig" style="text-align:left"><div class="lab" id="obzl">Beispiel</div><div class="zv" id="obzp">0,00 €</div><div class="s" id="obzs"></div></div><div class="chs">'+choice("zins","1","Zinshopping-Tab aktivieren","Vergleiche Tagesgeld und sieh die besten Gesamtangebote")+choice("zins","","Später","Jederzeit im Konto unter Einstellungen einschaltbar")+'</div><div class="obsp"></div><div class="btns"><button class="btn" data-a="obback">Zurück</button><button class="btn pri" data-a="obnext">Weiter</button></div>';
if(OB===6)h+='<div class="obh">Freunden folgen</div><p class="obp">Such nach den Namen deiner Freunde. Sie müssen deine Anfrage annehmen, dann seht ihr euch im Ranking, im Hilfe-Chat und bei den Werbelinks.</p>'+(currentUser()?'<input id="obq" placeholder="Namen suchen" aria-label="Namen suchen" autocomplete="off" maxlength="60"><div class="grp" id="obr" style="margin-top:10px"><div class="muted">Gib mindestens 2 Buchstaben ein.</div></div><div class="btns" style="margin-top:12px"><button class="btn" data-a="invite">'+ic("link",18)+' Freunde einladen</button></div>':'<div class="box"><div class="t">Ohne Konto geht das noch nicht</div><div class="s">Freunde, Ranking und Hilfe-Chat brauchen ein Konto. Du kannst es jederzeit unter Konto anlegen.</div></div>')+'<div class="obsp"></div><div class="btns"><button class="btn" data-a="obback">Zurück</button><button class="btn pri" data-a="obdone">Fertig</button></div>';
var y=el.scrollTop;el.innerHTML=glow()+h+'</div>';el.scrollTop=same0?y:0;if(!same0)stagger(el.querySelector(".obin"));if(OB===5&&!same0)obZinsPreview();}
/* Einführung: ein paar Seiten, die erklären, worum es geht. Beim ersten Start vor der Einrichtung,
   später jederzeit unter Konto → Mehr → „So funktioniert Prämio“. */
var IN=0,INMODE="";
/* Eine Schrittanzeige für die ganze Einrichtung: Anmelden, Einführung, dann die Fragen */
function obProg(i){var n=OBN+INTRO.length;return'<div class="obbar"><i style="width:'+((i+1)/n*100)+'%"></i></div><div class="obstep">Schritt '+(i+1)+' von '+n+'</div>';}
var INTRO=[
{i:"trophy",v:"deck",h:"Willkommen bei Prämio",p:"Banken zahlen neuen Kundinnen und Kunden oft eine Prämie dafür, dass sie ein Konto eröffnen. Und wirbst du Freunde, gibt es bei vielen Banken noch etwas obendrauf. Prämio hilft dir, diese Prämien mitzunehmen, ohne eine Frist zu verpassen.",note:"<b>Bitte lies jede Seite in Ruhe durch.</b> Hier steht, wie die App funktioniert und wie du keine Prämie verlierst. Es dauert nur zwei Minuten."},
{i:"todo",v:"none",h:"So geht’s",x:"flow"},
{i:"shield",v:"pulse",h:"Steuern und Schufa",l:["Prämien unter 256 € im Jahr sind <u>immer steuerfrei</u>. Darüber zahlst du nur Steuern, wenn dein Einkommen über dem Grundfreibetrag liegt. Prämio behält die Grenze im Blick.","Für ein neues Konto fragt die Bank meist bei der Schufa an. Das ist <u>kein negativer Eintrag</u>. Der Score sinkt etwas, nach 12 Monaten sind die Punkte wieder da."]},
{i:"alert",v:"pulse",h:"Bevor du startest",l:["Wer das Konto zu früh kündigt, <u>muss die Prämie oft zurückzahlen</u>. Prämio zeigt dir, ab wann du kündigen kannst.","Prämio ist keine Bank und berät nicht. <u>Es gelten immer die Bedingungen der Bank.</u> Mach bei der Eröffnung nur wahre Angaben."],more:1}];
function introEl(){var el=document.getElementById(INMODE==="first"?"ob":"intro");if(!el&&INMODE!=="first"){el=document.createElement("div");el.id="intro";el.setAttribute("role","dialog");el.setAttribute("aria-modal","true");el.setAttribute("aria-label","So funktioniert Prämio");document.body.appendChild(el);bindSwipe(el);}return el;}
function renderIntro(){flowStop();var el=introEl(),S0=INTRO[IN],last=IN===INTRO.length-1;
var h='<div class="obin intro">'+glow()+(INMODE==="first"?obProg(IN+1):'<div class="obd" aria-label="Seite '+(IN+1)+' von '+INTRO.length+'">'+INTRO.map(function(_,k){return'<i'+(k<=IN?' class="on"':'')+'><b></b></i>';}).join("")+'</div>');
h+='<div class="inbody'+(S0.x==="flow"?' flowp':'')+'"><div class="obsp"></div>'+introVis(S0)+'<div class="obh" style="text-align:center">'+S0.h+'</div>';
if(S0.p)h+='<p class="obp" style="text-align:center">'+S0.p+'</p>';
if(S0.note)h+='<div class="innote">'+ic("alert",20,2)+'<span>'+S0.note+'</span></div>';
if(S0.x==="flow")h+=flowDemo();
if(S0.l)h+='<ol class="inl'+(S0.p?'':' bul')+'">'+S0.l.map(function(t,j){return'<li style="--j:'+j+'"><span>'+t+'</span></li>';}).join("")+'</ol>';
if(S0.more)h+='<button class="lnk2 inmore" data-a="faq">Mehr erfahren: Häufige Fragen '+ic("chev",14)+'</button>';
h+='<div class="obsp"></div></div>';
/* Unten immer zwei Knöpfe: Zurück (auf der ersten Seite beim erneuten Ansehen: Schließen) und Weiter */
h+='<div class="btns'+(S0.x==="flow"&&!FLOWD?' wait':'')+'">'+(IN>0||INMODE==="first"?'<button class="btn" data-a="introback">Zurück</button>':'<button class="btn" data-a="introskip">Schließen</button>')+'<button class="btn pri" data-a="intronext">'+(last&&INMODE!=="first"?"Fertig":"Weiter")+'</button></div></div>';
el.innerHTML=h;el.scrollTop=0;var b=el.querySelector(".inbody");if(b){b.scrollTop=0;stagger(b);}if(S0.x==="flow"){var fv=el.querySelector(".ivid");if(fv)fv.addEventListener("click",flowTap);flowShow(0);flowFit(true);}}
/* Farbschimmer im Hintergrund von Einführung und Einrichtung */
function glow(){return'<div class="glow" aria-hidden="true"><i></i><i></i><i></i></div>';}
/* Kinder nacheinander einblenden */
function stagger(el){Array.prototype.forEach.call(el.children,function(c,i){c.style.setProperty("--i",i);});}
/* Bild oben auf jeder Seite der Einführung. Zahlen nur aus echten Daten (Aktionen im Pool), sonst ein Symbol. */
function introVis(S0){if(S0.v==="none")return'';
if(S0.v==="deck"){var po=pool().filter(function(o){return Number(o.amount)>0;}).sort(function(a,b){return b.amount-a.amount;});
if(po.length>=3){return'<div class="ivis ideck" aria-hidden="true">'+po.slice(0,3).reverse().map(function(o,i){return'<div class="dcw" style="--k:'+i+'"><div class="dc"><div class="dct"><b>'+esc(o.bank)+'</b><span>Prämie</span></div><div class="dca">'+eur(o.amount)+'</div></div></div>';}).join("")+'</div>';}}
if(S0.v==="cal")return'<div class="ivis ical" aria-hidden="true"><div class="icg">'+Array.apply(null,Array(14)).map(function(_,k){return'<i'+([3,8,12].indexOf(k)>=0?' class="hit" style="--k:'+[3,8,12].indexOf(k)+'"':'')+'></i>';}).join("")+'</div><span class="ibell">'+ic("bell",26,2)+'</span></div>';
if(S0.v==="orbit")return'<div class="ivis iorb" aria-hidden="true"><span class="ioc">'+ic("trophy",34,1.8)+'</span><span class="iod" style="--k:0">'+ic("link",18,2)+'</span><span class="iod" style="--k:1">'+ic("chat",18,2)+'</span><span class="iod" style="--k:2">'+ic("com",18,2)+'</span></div>';
return'<div class="ivis ipulse'+(S0.v==="pulse"&&S0.i==="alert"?' warn':'')+'" aria-hidden="true"><i></i><i></i><span class="inico">'+ic(S0.i,44,1.6)+'</span></div>';}
/* Kleines Video für die Einführung: einmal durch die ganze App, vom Fokus über eine Aktion bis zum Konto.
   Banken, Beträge und Bedingungen nur aus dem Pool, sonst graue Balken. */
var FLOW=["<b>Fokus</b>: Hier behältst du den Überblick. Im <b>Kalender</b> siehst du, was ansteht","Mit <b>Weitermachen</b> gehst du nacheinander alles durch, was du gerade tun kannst","Unter <b>Aktionen</b> tippst du auf <b>+</b>","Such dir eine Aktion aus und tipp auf <b>Aktion starten</b>","Wähl den <b>Werbelink eines Freundes</b>","Eröffne dein Konto über diesen Link","Konto eröffnet? <b>Nach rechts wischen</b>","Bedingung erfüllt? Auf <b>+</b> tippen","Alles erfüllt? <b>Wieder nach rechts wischen</b>","Aus Versehen? <b>Nach links</b> geht es einen Schritt zurück","Dann heißt es <b>warten</b>: auf die Prämie, aufs Kündigen und bis du wieder Neukunde bist","In der <b>Community</b> folgst du Freunden, nutzt ihre Werbelinks und fragt euch im Chat","Unter <b>Konto</b> siehst du, womit du wie viel verdient hast, und behältst deine Konten im Blick"],FLOWT=null,FLOWS=[],FLOWI=0,FLOWP=false,FLOWD=false;
function flowDemo(){var po=pool().filter(function(o){return Number(o.amount)>0;}).sort(function(a,b){return b.amount-a.amount;}).slice(0,3),o0=po[0],bk=o0?esc(o0.bank):"Deine Aktion",bar='<i class="vbar"></i>',dot='<span class="vic">'+ic("todo",14,2)+'</span>',chev=ic("chev",12,2.4),me=o0?mono(o0.bank,COLORS[0],28):dot;
var hs=o0&&Number(o0.sn)>0&&o0.su,nst=hs?Math.min(Number(o0.sn),30):2,ntp=Math.min(nst,5),cond=hs?esc(o0.sn+" "+o0.su):"Bedingung";
var row=function(icon,t,sub,cls,rt){return'<div class="vrow'+(cls?' '+cls:'')+'">'+icon+'<div class="vm"><div class="vt">'+t+'</div>'+(sub?'<div class="vs2">'+sub+'</div>':'')+'</div>'+(rt||'')+'</div>';};
var nav=function(t){return'<div class="vnav">'+[["cal","search","Fokus"],["todo","todo","Aktionen"],["com","com","Community"],["acc","acc","Konto"]].map(function(x){return'<span'+(x[0]===t?' class="on"':'')+'>'+ic(x[1],15,1.8)+'<i>'+x[2]+'</i></span>';}).join("")+'</div>';};
var amt=o0?'<b class="vamt">'+eur(o0.amount)+'</b>':'';
var sw=function(fwd,a,b){return'<div class="vsec">'+a+'</div><div class="vsw'+(fwd?' fwd':' bwd')+'"><div class="vbg">'+(fwd?'<span>'+ic("check",15,2.4)+(a==="Konto eröffnen"?'Konto eröffnet':'Bedingungen erfüllt')+'</span>':'<span></span><span>Zurück'+ic("reset",15,2)+'</span>')+'</div><div class="vcard">'+row(me,bk,bar,'',amt)+'</div></div><div class="vnext"><span>'+a+'</span>'+chev+'<b>'+b+'</b></div>'+row(dot,bar,bar)+nav("todo");};
/* Kalender des aktuellen Monats, ein paar Punkte als Termine */
var d0=new Date(),y=d0.getFullYear(),m=d0.getMonth(),off=(new Date(y,m,1).getDay()+6)%7,nd=new Date(y,m+1,0).getDate(),cells="";
for(var i=0;i<off;i++)cells+='<i></i>';
for(var k=1;k<=nd;k++)cells+='<i'+(k===d0.getDate()?' class="td"':'')+'>'+k+([3,9,16,23].indexOf((k-d0.getDate()+31)%31)>=0?'<u></u>':'')+'</i>';
var sc=[
'<div class="vq">'+bar+'</div><div class="vcal"><div class="vmh">'+d0.toLocaleDateString("de-DE",{month:"long",year:"numeric"})+'</div><div class="vcg">'+cells+'</div></div><div class="vcta">Weitermachen</div>'+nav("cal"),
'<div class="vq">'+bar+'</div><div class="vcal still"><div class="vmh">'+d0.toLocaleDateString("de-DE",{month:"long",year:"numeric"})+'</div><div class="vcg">'+cells+'</div></div><div class="vcta">Weitermachen</div>'+nav("cal")+'<span class="vtap" style="left:50%;margin-left:-22px;top:236px"></span><div class="vsh late"><div class="vhd">Weitermachen</div><div class="vdk">'+'<div class="vkc"><div class="vbk">'+me+'<div><b>'+bk+'</b>'+(o0?'<small>Prämie '+eur(o0.amount)+'</small>':'')+'</div></div><b class="vkt">Bedingungen erfüllen</b>'+bar+'<span class="vkf">Details öffnen '+chev+'</span></div>'+'<div class="vkc k2"><div class="vbk">'+me+'<div><b>'+bk+'</b>'+(o0?'<small>Prämie '+eur(o0.amount)+'</small>':'')+'</div></div><b class="vkt">Konto-Eröffnung abschließen</b>'+bar+'<span class="vkf">Details öffnen '+chev+'</span></div>'+'</div></div>',
'<span class="vplus">'+ic("plus",22,2.4)+'</span><div class="vsec">Konto eröffnen</div>'+row(dot,bar,bar)+'<div class="vsec">Bedingungen erfüllen</div>'+row(dot,bar,bar)+nav("todo")+'<span class="vtap" style="left:50%;margin-left:-22px;top:12px"></span>',
nav("todo")+'<div class="vsh"><div class="vhd">Aktion wählen</div>'+(po.length?po:[0,1,2]).map(function(o,i){return row(o?mono(o.bank,COLORS[i%COLORS.length],28):'<span class="vic"></span>',o?esc(o.bank):bar,o?eur(o.amount)+' Prämie':bar,i===0?'hl':'');}).join("")+'<div class="vbtn">Aktion starten</div></div><span class="vtap" style="left:50%;margin-left:-22px;top:64px"></span><span class="vtap t2" style="left:50%;margin-left:-22px;bottom:12px"></span>',
nav("todo")+'<div class="vsh"><div class="vhd">Werbelink wählen</div>'+row('<span class="vav">'+ic("com",14,2)+'</span>','Werbelink deines Freundes','',"hl")+row('<span class="vav"></span>',bar,bar)+'<div class="vbtn ghost">Ohne Werbelink weiter</div></div><span class="vtap" style="left:50%;margin-left:-22px;top:64px"></span>',
nav("todo")+'<div class="vsh"><div class="vhd">'+bk+'</div><div class="vcode">'+ic("link",16,2)+'<span>Werbelink deines Freundes</span></div><div class="vbtn">Zur Bank</div></div><span class="vtap" style="left:50%;margin-left:-22px;bottom:12px"></span>',
sw(true,"Konto eröffnen","Bedingungen erfüllen"),
nav("todo")+'<div class="vsh"><div class="vbk">'+me+'<div><b>'+bk+'</b>'+(o0?'<small>Prämie '+eur(o0.amount)+'</small>':'')+'</div></div><div class="vcd"><small>Schritt 2 von 4</small><b>Bedingungen erfüllen</b><div class="vcr" data-n="'+nst+'"><span>'+cond+'</span><span class="vcnt">0/'+nst+'</span><span class="vmin">–</span><span class="vstp">'+ic("plus",14,2.4)+'</span></div><p>Hake jede Bedingung ab, sobald sie erfüllt ist.</p></div></div><span class="vtap" style="right:18px;top:142px;animation-iteration-count:'+ntp+';animation-duration:'+(1.8/ntp).toFixed(2)+'s"></span>',
sw(true,"Bedingungen erfüllen","Auf Prämie warten"),
sw(false,"Bedingungen erfüllen","Konto eröffnen"),
'<div class="vwait"><span class="vclk"><i class="hh"></i><i class="mh"></i><b></b></span><div class="vws">'+[["Bis zur Prämie",""],["Bis zur Kündigung","falls die Bank es verlangt"],["Bis du wieder Neukunde bist",""]].map(function(x,i){return'<div class="vwr" style="--d:'+i+'"><span class="vck">'+ic("check",12,3)+'</span><div><b>'+x[0]+'</b>'+(x[1]?'<small>'+x[1]+'</small>':'')+'</div>'+(i===0&&o0?'<em>+ '+eur(o0.amount)+'</em>':'')+'</div>';}).join("")+'</div></div>'+nav("todo"),
'<div class="vhd big">Community</div><div class="vpop" style="--d:0">'+row('<span class="vav">'+ic("trophy",14,2)+'</span>','Prämien-Absahner des Monats',bar)+'</div><div class="vpop" style="--d:1"><div class="vsec">Meine Freunde</div><div class="vfr"><span class="vav"></span><span class="vav"></span><span class="vav"></span><span class="vav">'+ic("plus",14,2.4)+'</span></div></div><div class="vpop" style="--d:2">'+row('<span class="vav">'+ic("chat",14,2)+'</span>','Chat',bar)+'</div>'+nav("com"),
'<div class="vpop vme" style="--d:0"><span class="vav big">'+ic("acc",20,2)+'</span>'+bar+'</div><div class="vpop vbox hl2" style="--d:1"><div class="vsec">Deine Prämien</div><div class="vkv"><span>Neukundenprämien</span>'+bar+'</div><div class="vkv"><span>Werber-Prämien</span>'+bar+'</div><div class="vkv"><b>Mit Prämio verdient</b>'+bar+'</div></div><div class="vpop vbox hl3" style="--d:2"><div class="vsec">Deine Banken</div><div class="vkv"><span>Aktion läuft</span>'+chev+'</div><div class="vkv"><span>Warten bis Kündigung</span>'+chev+'</div><div class="vkv"><span>Alltagskonten</span>'+chev+'</div></div>'+nav("acc")];
return'<div class="vwrap"><div class="vstage"><div class="ivid" aria-hidden="true"><span class="vpz"><i></i><i></i></span>'+sc.map(function(x,i){return'<div class="vsc" data-k="'+i+'">'+x+'</div>';}).join("")+'</div></div><div class="vcap"></div><div class="vdots" aria-hidden="true">'+FLOW.map(function(){return'<i></i>';}).join("")+'</div></div>';}
function flowStop(){clearTimeout(FLOWT);FLOWS.forEach(clearTimeout);FLOWS=[];}
function flowShow(k){flowStop();var v=document.querySelector(".ivid");if(!v)return;FLOWI=(k+FLOW.length)%FLOW.length;
v.classList.remove("paused");FLOWP=false;v.querySelectorAll(".vsc").forEach(function(x){x.classList.remove("on");});void v.offsetWidth;v.querySelectorAll(".vsc")[FLOWI].classList.add("on");
var c=document.querySelector(".vcap");if(c)c.innerHTML='<i class="vnum">'+(FLOWI+1)+'</i><span>'+FLOW[FLOWI]+'</span>';
document.querySelectorAll(".vdots i").forEach(function(d,i){d.classList.toggle("on",i===FLOWI);});
/* Bedingung abhaken: Zähler läuft hoch, bis alles erfüllt ist */
var pt=v.querySelector(".vcr"),cn=pt&&pt.querySelector(".vcnt"),n=pt?Number(pt.getAttribute("data-n")):0;if(cn){cn.textContent="0/"+n;pt.classList.remove("done");
if(FLOWI===7)for(var j=1;j<=n;j++)(function(j){FLOWS.push(setTimeout(function(){cn.textContent=j+"/"+n;if(j===n)pt.classList.add("done");},500+j*1800/n));})(j);}
var slow=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches,D=slow?1500:FLOWI===10?6300:FLOWI===12?4800:3600;
/* Nach der letzten Szene erscheint „Weiter“; jede Szene startet nach einer kurzen Pause von vorn */
if(FLOWI===FLOW.length-1&&!FLOWD)FLOWS.push(setTimeout(flowDone,D));
if(!slow)FLOWT=setTimeout(function(){flowShow(FLOWI);},D+1200);}
/* Erst ist das ganze Video durch, dann macht es Platz für „Weiter“: Es wird etwas kleiner, danach blendet der Knopf ein */
function flowDone(){FLOWD=true;var b=document.querySelector(".btns.wait");if(!b)return;b.classList.add("go");flowFit();setTimeout(function(){b.classList.remove("wait","go");},450);}
/* Das Video so groß machen, wie der Platz zwischen Überschrift und Knopf es zulässt */
function flowFit(now){var st=document.querySelector(".vstage"),bd=st&&st.closest(".inbody");if(!bd)return;var sp=bd.querySelector(".obsp:last-child"),s0=Number(st.getAttribute("data-s"))||1,
free=(sp?sp.offsetHeight-24:0)+bd.clientHeight-bd.scrollHeight,w=Math.min(bd.clientWidth-28,420),s=Math.max(.8,Math.min(w/300,(340*s0+free)/340,1.6));
st.classList.toggle("now",!!now);st.setAttribute("data-s",s);st.style.width=300*s+"px";st.style.height=340*s+"px";st.style.setProperty("--s",s);}
window.addEventListener("resize",function(){flowFit(true);});
/* Video antippen: links zurück, rechts weiter, Mitte anhalten bzw. weiterlaufen lassen */
function flowTap(e){var v=e.currentTarget,r=v.getBoundingClientRect(),x=(e.clientX-r.left)/r.width;if(x<1/3){flowShow(FLOWI-1);return;}if(x>2/3){flowShow(FLOWI+1);return;}
if(FLOWP){flowShow(FLOWI);return;}flowStop();FLOWP=true;v.classList.add("paused");}
function startIntro(mode){INMODE=mode;IN=0;FLOWD=false;renderIntro();}
function endIntro(){flowStop();if(INMODE==="first"){INMODE="";OB=1;renderOb();return;}var el=document.getElementById("intro");INMODE="";if(el){el.classList.add("out");setTimeout(function(){el.remove();},400);}}
function introGo(d){var n=IN+d;if(n<0){if(INMODE==="first"){flowStop();INMODE="";OB=0;renderOb();}return;}if(d>0&&INTRO[IN].x==="flow"&&!FLOWD)return;if(n>=INTRO.length){endIntro();return;}IN=n;renderIntro();}
/* Wischen nach links/rechts blättert in der Einführung, auf der Video-Seite durch die Szenen */
function bindSwipe(el){var x0=null,y0=0;el.addEventListener("touchstart",function(e){if(!INMODE)return;x0=e.touches[0].clientX;y0=e.touches[0].clientY;},{passive:true});
el.addEventListener("touchend",function(e){if(!INMODE||x0==null)return;var dx=e.changedTouches[0].clientX-x0,dy=e.changedTouches[0].clientY-y0;x0=null;if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.5){if(INTRO[IN].x==="flow"){var k=FLOWI+(dx<0?1:-1);if(k>=0&&k<FLOW.length)flowShow(k);}else introGo(dx<0?1:-1);}},{passive:true});}
/* Aktion bearbeiten */
function itemById(id){return S.items.filter(function(x){return x.id===id;})[0];}
function openForm(id){
var a=itemById(id);if(!a)return;var st=STAGES[a.stage],dt=st.k?a[st.k]:"",sd=a.sd||0,r=refOf(a);
var h=(FROMDECK?backBtn("deck","Weitermachen"):'')+'<div style="display:flex;align-items:center;gap:14px;margin:10px 4px 14px">'+mono(a.bank,a.color,52)+'<div><div style="font-size:24px;font-weight:700;letter-spacing:-.02em">'+esc(a.bank)+'</div><div class="s">Prämie '+eur(a.amount)+'</div></div></div>';
var T=["Konto eröffnen","Bedingungen erfüllen","Auf Prämie warten","Bis zur Kündigungsmöglichkeit warten","Erledigt"][a.stage],txt="";
if(a.stage===0)txt=r?'Eröffne dein Konto über den Werbelink von <b style="color:var(--ink)">'+esc(r.name)+'</b>.':'Eröffne dein Konto bei '+esc(a.bank)+(a.poolId&&offer(a.poolId)&&safe(offer(a.poolId).link)?' direkt auf der Website der Bank':'')+'. Wenn du über jemanden geworben werden willst, wähl ihn vorher aus.';
if(a.stage===0&&a.poolId&&offer(a.poolId)&&offer(a.poolId).until&&a.open&&a.open<offer(a.poolId).until)txt+=' Die Aktion läuft bis '+fmt(offer(a.poolId).until)+'. Damit nichts am letzten Tag schiefgeht, ist deine Frist '+daysBetween(offer(a.poolId).until,a.open)+(daysBetween(offer(a.poolId).until,a.open)===1?' Tag':' Tage')+' früher.';
else if(a.stage===1)txt=esc(a.cond);
else if(a.stage===2)txt=a.payout?'Die Prämie kommt voraussichtlich am '+fmt(a.payout)+'.':'Die Prämie ist unterwegs.';
else if(a.stage===3)txt=a.cancel?(a.cancel<=todayIso?'Du kannst das Konto jetzt kündigen.':'Kündigen ist ab '+fmt(a.cancel)+' möglich.'):'Warte, bis du kündigen kannst.';
else txt='Diese Aktion ist abgeschlossen.';
h+='<div class="box" style="padding:20px"><div class="lab">'+(a.stage<4?'Schritt '+(a.stage+1)+' von 4':'Fertig')+'</div><div style="font-size:24px;font-weight:700;letter-spacing:-.02em;margin:4px 0 6px">'+T+'</div><div style="font-size:15px;color:var(--mu)">'+txt+'</div>';
if(dt&&a.stage<4){var d0=dd(dt);h+='<div style="margin-top:8px"><span class="due '+dueCls(d0)+'">'+st.h+' '+fmt(dt)+'</span>'+(a.stage<2?'<span class="s"> · '+dueTxt(d0)+'</span>':'')+'</div>';}
if(dt&&a.stage<4&&isEst(a,st.k))h+='<p class="s" style="margin:8px 0 0">Geschätzt: '+(a.poolId?'Die Bedingungen der Aktion sagen dazu nichts Genaues.':'Bei eigenen Aktionen kennt die App die Bedingungen nicht.')+' Prüf das Datum bei der Bank und pass es unter „Daten bearbeiten“ an.</p>';
var olk=a.stage===0&&(!r||r.kind==="nachtraeglich"||r.kind==="angabe")&&a.poolId&&offer(a.poolId)?safe(offer(a.poolId).link):"";
if(olk)h+='<div class="codebox" style="background:var(--fill);margin:16px 0 0;padding:16px"><div class="lab">Offizielle Seite der Bank</div><div class="s" style="margin:2px 0 12px">Führt zu <b>'+esc(host(olk))+'</b>.</div><a class="btn" style="display:block;background:var(--glass)" href="'+esc(olk)+'" target="_blank" rel="noopener noreferrer">Zur Bank</a></div>';
h+=cancelBox(a)+pauseBox(a);
if(a.stage===0&&r)h+=refBox(r,false);
var po0=a.stage===0&&a.poolId?offer(a.poolId):null;
if(po0&&po0.code)h+='<div class="codebox" style="background:var(--fill);margin:16px 0 0;padding:16px"><div class="lab">Aktionscode</div><div class="s" style="margin:2px 0 12px">Gib ihn beim Antrag ein, sonst gibt es keine Prämie.</div><button class="btn" style="display:block;width:100%;background:var(--glass)" data-a="copy" data-v="'+esc(po0.code)+'"><b>'+esc(po0.code)+'</b> · Kopieren</button></div>';
if(po0&&viaTxt(po0))h+='<p class="s" style="margin:12px 0 0">Wichtig: Eröffne '+esc(viaTxt(po0))+', sonst zählt die Aktion nicht.</p>';
if(po0&&r&&po0.refCombo===false)h+=comboHint(po0);
if(a.stage===1&&a.parts&&a.parts.length)h+=partsList(a);else if(a.stage===1&&a.sn)h+=progBar(a,'margin:14px 0 0').replace('</span></div>','</span>'+((a.sd||0)<a.sn?'<button class="stp" data-a="step" data-v="'+a.id+'" aria-label="Einen Schritt abhaken">'+ic("plus",14,2.4)+'</button>':'')+'</div>');
if(condOpen(a))h+='<p class="note" style="text-align:center;margin:14px 0 0">'+(a.parts&&a.parts.length?'Hake jede Bedingung ab, sobald sie erfüllt ist. Sind alle Pflicht-Bedingungen geschafft, ':'Tippe bei jedem erfüllten Schritt auf das Plus. Sind alle '+a.sn+' geschafft, ')+(FROMDECK?'kannst du weiter':'kannst du die Aktion nach rechts wischen')+'.'+(FROMDECK?'':' Nach links: einen Schritt zurück.')+'</p>';
else if(a.stage<4&&FROMDECK)h+='<div class="btns" style="margin-top:16px"><button class="btn pri" data-a="adv" data-v="'+a.id+'">'+ic("check",18,2.2).replace('class="i"','class="i" style="display:inline-block;vertical-align:-3px;margin-right:6px"')+st.b+'</button></div>';
if(!FROMDECK&&!condOpen(a))h+='<p class="note" style="text-align:center;margin:14px 0 0">'+(a.stage<4?'In der Liste nach rechts wischen: „'+st.b+'“.':'')+(a.stage>0?' Nach links: einen Schritt zurück.':(a.poolId?' Nach links: zurück in die Aktionsliste.':' Nach links: entfernen.'))+'</p>';
var links=[];
if(a.stage===0&&a.poolId&&offer(a.poolId)&&currentUser())links.push(['pickfor',r?'Werbende Person ändern':'Werbende Person wählen']);
if(a.stage===1&&(needsMoney(a)||a.buddy))links.push(['bpanel',a.buddy?'Geld-Partner: '+esc(a.buddy.name||"?")+' · '+BST[a.buddy.st]:'Geld-Partner finden']);
if(r&&a.stage>0)links.push(['showcode','Geworben von '+esc(r.name)]);
if(a.stage>=1&&a.poolId&&offer(a.poolId))links.push(['mypanel',C.myRefs[a.poolId]?'Dein Werbelink':'Eigenen Werbelink teilen']);
if(a.stage>=3&&spendeBetrag(a.amount)&&!C.admin)links.push(['spende','Prämio unterstützen']);
links.push(['editdata','Daten bearbeiten']);
if(links.length)h+='<div class="tl">'+links.map(function(l){return'<button class="inl" data-a="'+l[0]+'" data-v="'+a.id+'">'+l[1]+'</button>';}).join('<span>·</span>')+'</div>';h+='</div>';
if(a.poolId&&offer(a.poolId)&&a.stage<4)h+='<div class="grp" style="margin-top:12px">'+feeRow(offer(a.poolId))+'</div>';
sheet(h,KEEP);KEEP=false;}
var DRAFT=null;
/* Feste Angaben einer Pool-Aktion: aktuelle Werte aus dem Pool, sonst der beim Start gespeicherte Stand */
function poolFields(a){var o=offer(a.poolId);return o?{bank:o.bank,amount:o.amount,cond:o.cond,sn:Number(o.sn)||0,su:o.su||"",lock:Number(o.lock)||0}:{bank:a.bank,amount:a.amount,cond:a.cond,sn:Number(a.sn)||0,su:a.su||"",lock:Number(a.lock)||0};}
function openEdit(id){var a=id==="new"?DRAFT:itemById(id);if(!a)return;
var lockd=id!=="new"&&!!a.poolId;
var h=(id==="new"?backBtn("offers","Zurück"):backBtn("edit","Zurück",id))+H(id==="new"?"Eigene Aktion":"Bearbeiten");
if(lockd){var po=poolFields(a);h+='<div class="grp" id="lockd"><div class="kv"><span>Bank</span><span>'+esc(po.bank)+'</span></div><div class="kv"><span>Prämie</span><span>'+eur(po.amount)+'</span></div><div class="kv"><span>Bedingung</span><span>'+esc(po.cond)+'</span></div>'+(po.sn?'<div class="kv"><span>Schritte</span><span>'+po.sn+' '+esc(po.su||'')+'</span></div>':'')+'<div class="kv"><span>Neukunden-Sperre</span><span>'+(po.lock?po.lock+' Monate':'keine')+'</span></div></div><p class="note" style="margin:-4px 4px 10px">Diese Angaben kommen aus der geprüften Aktion und kann nur das Prämio-Team ändern. Stimmt etwas nicht? <button class="inl" data-a="contact" data-v="'+esc(a.poolId)+'">Melden</button></p>'+(a.parts&&a.parts.length?'':fld("Erledigt"+(po.sn?" (von "+po.sn+")":""),"sd","number","0",a.sd||0));}
else h+=bankFld("Bank","bank","z. B. comdirect",a.bank)+fld("Prämie in €","amount","number","200",a.amount)+fld("Bedingung","cond","text","",a.cond)+'<div class="row" style="gap:8px"><div>'+fld("Erledigt","sd","number","0",a.sd||0)+'</div><div>'+fld("von","sn","number","5",a.sn||"")+'</div><div>'+fld("Einheit","su","text","Zahlungen",a.su)+'</div></div>';
h+='<label>Phase</label><select data-f="stage">'+STAGES.map(function(s0,i){return'<option value="'+i+'"'+(Number(a.stage)===i?' selected':'')+'>'+s0.t+'</option>';}).join("")+'</select>';
h+=fld("Konto eröffnet am","opened","date","",a.opened||"")+'<p class="note" style="margin-top:-4px">Ändern sich die berechneten Fristen dadurch, passt Prämio sie an. Selbst eingetragene Daten bleiben.</p>';
h+=fld("Antrag abschließen bis","open","date","",a.open)+fld("Bedingungen erfüllen bis","frist","date","",a.frist)+fld("Prämie erwartet am","payout","date","",a.payout)+fld("Prämie erhalten am","recv","date","",a.recv)+fld("Kündigung möglich ab","cancel","date","",a.cancel)+(lockd?'':fld("Neukunden-Sperre nach Kündigung (Monate)","lock","number","12",a.lock));
h+='<p class="note" id="err" style="color:var(--no)"></p><div class="btns">'+(id==="new"?'':'<button class="btn del" data-a="del" data-v="'+id+'" data-confirm="1">Löschen</button>')+'<button class="btn pri" data-a="save" data-v="'+id+'">Speichern</button></div>';sheet(h);}
function openPanel(id,kind){var a=itemById(id);if(!a)return;var h=backBtn("edit","Zurück",id);
h+=kind==="b"?H("Geld-Partner")+buddyBox(a).replace(sec("Geld-Partner"),''):H("Dein Werbelink")+myRefBox(a).replace(sec("Dein Werbelink"),'');sheet(h);}
var KEEP=false;
/* Geld-Partner: jemand überweist Geld für die Bedingung und bekommt es zurück */
function buddyBox(a){if(!a.buddy&&(!needsMoney(a)||a.stage>=3))return'';var h=sec("Geld-Partner");
if(a.buddy){var b=a.buddy,u={id:b.u,name:b.name||"?"};h+='<div class="grp"><div class="it flat">'+av(u,40)+'<div class="m"><div class="t">'+esc(u.name)+'</div><div class="s">'+eur(b.amt)+' hin und zurück</div></div><span class="bdg '+BCL[b.st]+'"><i></i>'+BST[b.st]+'</span></div><div class="kv"><span>'+(b.st<3?'Nächster Schritt':'Abgeschlossen')+'</span><span style="display:flex;gap:8px">'+(b.st<3?'<button class="pill ac" data-a="bnext" data-v="'+a.id+'">'+BST[b.st+1]+'</button>':'')+'<button class="pill" data-a="bdel" data-v="'+a.id+'" data-confirm="1">Entfernen</button></span></div></div>';}
else h+='<button class="cta" style="margin-top:0" data-a="buddy" data-v="'+a.id+'">'+ic("com",19)+'Geld-Partner finden</button><p class="note">Für Geldeingänge: Jemand überweist dir den Betrag, du überweist ihn zurück.</p>';
return h;}
function openBuddy(iid){var a=itemById(iid);if(!a)return;var need=needAmt(a);
if(!currentUser()){sheet(backBtn("bpanel","Zurück",iid)+H("Geld-Partner finden")+needLogin("Geld-Partner findest du unter deinen Freunden. Dafür brauchst du ein Konto."));return;}
var list=friends().map(function(u){return{u:u,k:!!S.known[u.id],ok:need?(Number(u.liq)||0)>=need:!!u.liq};});
list.sort(function(x,y){return (y.k-x.k)||(y.ok-x.ok)||((Number(y.u.liq)||0)-(Number(x.u.liq)||0));});
var h=backBtn("bpanel","Zurück",iid)+H("Geld-Partner finden");
h+='<div class="hint">'+ic("alert",20)+'<div><div class="t">Nur mit Leuten, denen du vertraust</div><div class="s" style="color:var(--ink);opacity:.8">Das Geld wird hin und zurück überwiesen, das ist reine Vertrauenssache. Wähl am besten jemanden, den du persönlich kennst. Prüf vorher, ob die Bank Überweisungen von Privatpersonen als Geldeingang anerkennt.</div></div></div>';
if(need)h+='<div class="grp"><div class="kv"><span>Benötigt für '+esc(a.bank)+'</span><span>'+eur(need)+'</span></div></div>';
function row(x){var u=x.u,l=Number(u.liq)||0;return'<div class="it flat">'+av(u,42)+'<div class="m"><div class="t">'+esc(u.name)+(x.k?'<span class="tg ac">Kenne ich</span>':'')+'</div><div class="s">'+(l?'Kann bis '+eur(l)+' vorstrecken'+(x.ok?' · <span class="okt">reicht</span>':need?' · <span style="color:var(--no)">reicht nicht</span>':''):'Keine Angabe')+'</div></div><button class="pill ac" data-a="breq" data-v="'+u.id+'|'+iid+'">Anfragen</button></div>';}
var kn=list.filter(function(x){return x.k;}),ot=list.filter(function(x){return !x.k;});
if(!list.length)h+='<div class="grp"><div class="muted">Du folgst noch niemandem. Unter Konto, Freunde findest du deine Leute.</div></div>';
if(kn.length)h+=sec("Deine Kontakte")+'<div class="grp">'+kn.map(row).join("")+'</div>';
if(ot.length)h+=sec("Deine Freunde","wer genug hat, zuerst")+'<div class="grp">'+ot.map(row).join("")+'</div>';
h+='<p class="note">Wie viel jemand vorstrecken kann, gibt jede Person freiwillig unter „Daten ändern“ an. Nur Freunde sehen das.</p>';sheet(h);}
function openBreq(uid,iid){var a=itemById(iid),u=person(uid),need=needAmt(a)||"";
var h=backBtn("buddy","Zurück",iid)+'<div style="display:flex;align-items:center;gap:14px;margin:10px 4px 6px">'+av(u,48)+'<h1 style="margin:0">Anfrage an '+esc(u.name)+'</h1></div>'+fld("Betrag in €","amt","number","700",need);
h+='<label>Nachricht</label><textarea data-f="x" rows="4">Hi '+esc(u.name.split(" ")[0])+', kannst du mir für meine '+esc(a.bank)+'-Aktion '+(need?eur(need):'den Betrag')+' überweisen? Ich überweise es dir direkt zurück, sobald es angekommen ist. Danke!</textarea>';
h+='<p class="note">Die Nachricht schickst du selbst, zum Beispiel per WhatsApp. Prämio merkt sich, wen du gefragt hast, und hilft dir beim Nachverfolgen.</p><div class="btns"><button class="btn pri" data-a="bsend" data-v="'+uid+'|'+iid+'">Nachricht teilen</button></div>';sheet(h);}
/* Eigenen Werbelink teilen, sobald das Konto eröffnet ist. Die Datenbank prüft, dass ich eröffnet (openings) oder geschafft habe. */
function myRefBox(a){if(!a.poolId||a.stage<1)return'';var mine=C.myRefs[a.poolId];
var h=sec("Dein Werbelink");
if(!currentUser())return h+needLogin("Mit Konto erscheint dein Werbelink bei deinen Freunden in der Werber-Auswahl.");
if(mine)h+='<div class="grp"><div class="kv"><span style="word-break:break-all">'+esc(mine.code)+'</span><span style="display:flex;gap:8px;align-items:center"><button class="pill" data-a="unref" data-v="'+a.id+'" data-confirm="1">Entfernen</button></span></div></div><p class="note">Deine Freunde sehen den Link, wenn sie diese Aktion starten.</p>';
else h+='<div class="row" style="gap:8px;align-items:center"><div><input id="myref" placeholder="Werbelink oder Code" aria-label="Werbelink oder Code" maxlength="300" autocapitalize="off"></div><button class="btn pri" style="flex:none;padding:14px 18px" data-a="addref" data-v="'+a.id+'">Teilen</button></div><p class="note">Dein Link erscheint dann bei deinen Freunden in der Werber-Auswahl, sortiert nach Ranking. Den Link findest du meist in der App deiner Bank unter „Freunde werben“.</p>';
return h;}
function saveForm(id){var v=vals(),cur=id==="new"?DRAFT:itemById(id);
if(cur&&cur.poolId&&id!=="new"){var po=poolFields(cur);["bank","amount","cond","sn","su","lock"].forEach(function(k){v[k]=po[k];});v.sd=Math.min(num(v.sd),po.sn||num(v.sd));v.stage=Number(v.stage);}
else{if(!String(v.bank||"").trim()){document.getElementById("err").textContent="Bitte trag eine Bank ein.";return;}
v.sn=num(v.sn);v.sd=Math.min(num(v.sd),v.sn||num(v.sd));v.amount=num(v.amount);v.stage=Number(v.stage);v.lock=num(v.lock);v.bank=bankName(v.bank);}
if(v.opened&&v.opened>todayIso){document.getElementById("err").textContent="Das Eröffnungsdatum kann nicht in der Zukunft liegen.";return;}
if(id==="new"){if(!DRAFT)return;S.items.push(DRAFT);id=DRAFT.id;DRAFT=null;}
var hit=null;S.items.forEach(function(a){if(a.id===id){if(a.stage<3&&v.stage>=3)hit=a;var op0=a.opened||"",k0=STK[v.stage],typed=k0&&v[k0]!==undefined&&v[k0]!==(a[k0]||"");["frist","payout","cancel"].forEach(function(k){if(a.est&&v[k]!==undefined&&v[k]!==a[k])delete a.est[k];});for(var k in v)a[k]=v[k];if(!a.opened)delete a.opened;if(a.opened!==(op0||undefined)||!op0)replan(a,op0,typed);}});save();closeSheet();if(hit)markDone(hit);}
/* Prämie erhalten: in der Community als geschafft melden und um freiwillige Unterstützung bitten */
function markDone(a){if(a.doneSent)return;a.doneSent=true;save();
if(a.poolId&&currentUser())CM.markCompleted(a.poolId).then(function(){return CM.loadMine();}).catch(function(e){console.warn(e);a.doneSent=false;save();});
var tot=S.items.filter(function(x){return x.stage>=3;}).reduce(function(n,x){return n+(Number(x.amount)||0);},0);
var h='<div style="text-align:center;padding:10px 8px 0"><span class="ico ac" style="width:68px;height:68px;margin:0 auto">'+ic("trophy",32,2)+'</span><h1 style="margin:16px 0 6px">Prämie erhalten</h1><p style="color:var(--mu);margin:0">'+esc(a.bank)+' hat dir '+eur(a.amount)+' gebracht. Insgesamt hast du mit Prämio schon '+eur(tot)+' gesammelt.'+(a.poolId&&currentUser()?' Das bringt dir 3 Punkte im Ranking.':'')+'</p></div>';
var sp=a.sp==="ja"||C.admin?'':spendeBox(a);h+=sp;if(sp){a.sp="nein";save();}
h+='<div class="btns"><button class="btn" data-a="close">'+(sp?'Diesmal nicht':'Fertig')+'</button></div>';sheet(h);}
/* 1 % der Prämie für Prämio: Betrag ausgerechnet, PayPal-Link mit Betrag, sonst Überweisung. Admins (Prämio-Team) werden nie gefragt. */
function spendeBox(a){var b=spendeBetrag(a.amount);if(!b)return'';return sec("Prämio unterstützen")+'<p class="note" style="margin-top:0">Prämio ist kostenlos und ohne Werbung, hat aber laufende Kosten. Hat dir die App geholfen? Dann gib 1 % deiner Prämie an den Entwickler weiter: <b>'+esc(eurC(b))+'</b>. Das ist freiwillig.</p>'+spendeWege(b,a.id);}
function eurC(b){return b.toLocaleString("de-DE",{style:"currency",currency:"EUR"});}
/* PayPal mit Betrag oder Überweisung. ids: Aktionen, die danach als „gespendet“ gelten */
function spendeWege(b,ids){var kv=function(k,v){return'<div class="kv"><span>'+k+'</span><span>'+v+'</span></div>';};var bt=eurC(b);
return'<a class="btn pri" style="display:block;text-align:center" id="paypal" data-a="spja" data-v="'+esc(ids)+'" href="'+esc(paypalLink(b))+'" target="_blank" rel="noopener noreferrer">'+esc(bt)+' mit PayPal senden</a>'+
'<div class="grp" style="margin-top:12px">'+kv("Oder per Überweisung an",esc(OWNER.name))+kv("IBAN",'<button class="inl" data-a="copy" data-v="'+esc(SPENDE_IBAN.replace(/ /g,""))+'" aria-label="IBAN kopieren"><b>'+esc(SPENDE_IBAN)+'</b> · Kopieren</button>')+kv("Betrag",esc(bt))+kv("Verwendungszweck","Prämio")+'</div>'+
'<button class="btn" style="display:block;width:100%;margin-top:10px" data-a="spja" data-v="'+esc(ids)+'" data-close="1">Hab ich überwiesen</button>'+
'<p class="note">Das Geld geht direkt an '+esc(OWNER.name)+', den Entwickler von Prämio. Es ist keine steuerlich absetzbare Spende.</p>';}
/* Alle 6 Monate: Ab 400 € Prämien ohne Spende noch einmal fragen (spendeFaellig). Wer wieder nicht spendet, bleibt gemerkt. */
function spendeErinnerung(){if(C.admin||!S.profile.onboarded||!document.getElementById("ov").classList.contains("hide"))return false;var o=spendeFaellig(spendItems(),S.spAsk,todayIso);if(!o)return false;
S.spAsk=todayIso;save();
var h='<div style="text-align:center;padding:10px 8px 0"><span class="ico ac" style="width:68px;height:68px;margin:0 auto">'+ic("trophy",32,2)+'</span><h1 style="margin:16px 0 6px">Prämio unterstützen</h1><p style="color:var(--mu);margin:0">Bei '+(o.n===1?'einer Aktion':o.n+' Aktionen')+' hast du noch nicht gespendet. Zusammen haben sie dir '+eur(o.sum)+' gebracht. 1 % davon sind <b style="color:var(--ink)">'+esc(eurC(o.betrag))+'</b>.</p></div>';
h+='<p class="note">Prämio ist kostenlos und ohne Werbung, hat aber laufende Kosten. Das ist freiwillig. Dabei waren: '+esc(o.items.map(function(a){return a.bank;}).join(", "))+'.</p>'+spendeWege(o.betrag,o.items.map(function(a){return a.id;}).join(","));
h+='<div class="btns"><button class="btn" data-a="close">Diesmal nicht</button></div>';sheet(h);return true;}
/* ---------- Werber-Prämie (lib/werber.js, Migration 0013) ---------- */
function werberTxt(o){if(!o||!known(o.refBonus)&&!o.refWhen)return"";var t=known(o.refBonus)?eur(o.refBonus):"Prämie";if(o.refWhen)t+=", "+REF_WHEN[o.refWhen];if(known(o.refDays))t+=", etwa "+o.refDays+" Tage danach";
if(o.refParts&&o.refParts.length)t+=". Dafür muss die geworbene Person zusätzlich: "+o.refParts.map(partLabel).join(", ");return t;}
/* Geworben und Konto eröffnet: zusätzliche Bedingungen für die Werber-Prämie an die eigenen anhängen (nur wenn es eigene Bausteine gibt) */
function addRefParts(a){var o=a.poolId&&offer(a.poolId);if(!a.parts||!a.parts.length)return;var old=a.pd||[];
a.parts=withRefParts(a.parts,a.ref&&o?o.refParts:[]);a.pd=a.parts.map(function(p,i){return Math.min(Number(old[i])||0,p.n);});}
/* Geworben: der Datenbank melden, ab wann alles für die Werber-Prämie erfüllt ist (oder wieder nicht) */
function syncRefOk(a){var o=a.poolId&&offer(a.poolId);if(!a.ref||!o||!o.refWhen||!currentUser())return;var want=refMet(a,o)?(a.refOk||todayIso):"";
if(want===(a.refOk||""))return;a.refOk=want;CM.refOk(a.poolId,want||null).catch(function(e){console.warn(e);});}
/* Erhaltene Werber-Prämien liegen in S.wp: {id, bank, name, amount, recv, sp} */
function wpKey(x){return"r-"+x.user+"-"+x.offer;}
/* ---------- Werben pausieren vor der Kündigung (lib/werber.js, Migration 0014) ----------
   Meine Links für eine Bank kommen rechtzeitig vor „Kündigen ab“ aus der Auswahl meiner Freunde, sonst eröffnet
   jemand über mich und ich bekomme die Werber-Prämie nicht mehr. „Ich behalte das Konto“ hält sie drin. */
function pauseFor(bank){var k=bankKey(bank);return pauseDate(S.items.filter(function(a){return bankKey(a.bank)===k;}),pauseLead(C.pool.filter(function(o){return bankKey(o.bank)===k;})));}
function refBanks(){var b={};Object.keys(C.bankRefs||{}).forEach(function(k){b[k]=C.bankRefs[k].bank;});Object.keys(C.myRefs||{}).forEach(function(id){var o=offer(id);if(o)b[bankKey(o.bank)]=o.bank;});Object.keys(C.pauses||{}).forEach(function(k){if(!b[k])b[k]=C.pauses[k].bank;});return b;}
var PSYNC=false;
function syncPauses(){if(!CM.HAS_PAUSE||!currentUser()||PSYNC)return;var b=refBanks(),jobs=[];
Object.keys(b).forEach(function(k){var want=pauseFor(b[k]),cur=((C.pauses||{})[k]||{}).from||"";if(want!==cur)jobs.push(function(){return CM.setPause(b[k],want);});});
if(!jobs.length)return;PSYNC=true;jobs.reduce(function(p,j){return p.then(j);},Promise.resolve()).catch(function(e){console.warn(e);}).then(function(){PSYNC=false;});}
function pauseBox(a){if(!CM.HAS_PAUSE||!currentUser()||a.stage<1||a.stage>3||!refBanks()[bankKey(a.bank)])return'';var d=pauseFor(a.bank),bx='<div class="codebox" style="background:var(--fill);margin:16px 0 0;padding:16px"><div class="lab">Dein Werbelink</div>';
if(a.keep)return bx+'<div class="s" style="margin:2px 0 12px">Du behältst dein Konto bei '+esc(a.bank)+'. Dein Werbelink bleibt deshalb in der Auswahl deiner Freunde.</div><button class="btn" style="display:block;width:100%;background:var(--glass)" data-a="keep" data-v="'+a.id+'">Ich kündige doch</button></div>';
if(!d)return'';
return bx+'<div class="s" style="margin:2px 0 12px">'+(d<=todayIso?'Deine Freunde sehen deinen Werbelink für '+esc(a.bank)+' nicht mehr':'Ab '+fmt(d)+' sehen deine Freunde deinen Werbelink für '+esc(a.bank)+' nicht mehr')+'. So eröffnet niemand über dich, kurz bevor du kündigst, und du verlierst keine Werber-Prämie. Wer ihn schon gewählt hat, behält ihn.</div><button class="btn" style="display:block;width:100%;background:var(--glass)" data-a="keep" data-v="'+a.id+'">Ich behalte das Konto</button></div>';}
/* Kündigen: offizielle Seite der Bank (bank_info.cancel_url), nur wenn es eine gibt */
function cancelBox(a){var u=a.stage===3?safe(((C.bankInfo||{})[bankKey(a.bank)]||{}).cancelUrl):"";if(!u)return'';
return'<div class="codebox" style="background:var(--fill);margin:16px 0 0;padding:16px"><div class="lab">Konto kündigen</div><div class="s" style="margin:2px 0 12px">'+(a.cancel&&a.cancel>todayIso?'Ab '+fmt(a.cancel)+' kündigst du hier. ':'')+'Führt zur Kündigung bei '+esc(a.bank)+' auf <b>'+esc(host(u))+'</b>.</div><a class="btn" style="display:block;background:var(--glass)" href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">Zur Kündigung</a></div>';}
/* Vor „Konto gekündigt“: Hat jemand vor kurzem über mich eröffnet und meine Werber-Prämie ist noch nicht da? */
var CANCELOK=null;
function cancelWarn(a){var l=openReferrals(C.referrals,bankKey,a.bank,function(x){return !!wpById(wpKey(x));},todayIso);if(!l.length)return false;
var h='<div style="text-align:center;padding:10px 8px 0"><span class="ico" style="width:68px;height:68px;margin:0 auto;background:var(--fill);color:var(--wa)">'+ic("bell",30,2)+'</span><h1 style="margin:16px 0 6px">Noch nicht kündigen?</h1><p style="color:var(--mu);margin:0 0 16px">Über dich '+(l.length===1?'hat jemand':'haben '+l.length+' Leute')+' vor kurzem ein Konto bei '+esc(a.bank)+' eröffnet. Deine Werber-Prämie ist noch nicht da. Kündigst du jetzt, bekommst du sie vielleicht nicht.</p></div><div class="grp">';
l.forEach(function(x){var due=refDue(x.refOk,x.refDays);h+='<div class="it flat">'+av({id:x.user,name:x.name},36)+'<div class="m"><div class="t">'+esc(x.name)+'</div><div class="s">'+(x.opened?'Eröffnet am '+fmt(x.opened):'Hat dich als Werber gewählt')+(due?' · Prämie erwartet am '+fmt(due):'')+'</div></div></div>';});
h+='</div><div class="btns"><button class="btn" data-a="close">Noch warten</button><button class="btn pri" data-a="cancelok" data-v="'+a.id+'">Trotzdem gekündigt</button></div>';sheet(h);return true;}
function wpById(id){return(S.wp||[]).filter(function(w){return w.id===id;})[0];}
function prById(id){return(S.pr||[]).filter(function(w){return w.id===id;})[0];}
/* Für die Spenden: erhaltene Werber-Prämien wie Aktionen mit erhaltener Prämie behandeln */
function spendItems(){return S.items.concat((S.wp||[]).map(function(w){return{id:w.id,bank:"Werbung "+w.bank,amount:w.amount,stage:3,recv:w.recv,sp:w.sp};}),(S.pr||[]).map(function(w){return{id:w.id,bank:w.bank,amount:w.amount,stage:3,recv:w.recv,sp:w.sp};}));}
function openWp(key){var x=(C.referrals||[]).filter(function(r){return wpKey(r)===key;})[0],w=wpById(key);
var h=H(x?"Werber-Prämie für "+esc(x.name):"Werber-Prämie eintragen");
if(x)h+='<p class="note" style="margin-top:-8px">'+esc(x.bank)+(known(x.refBonus)?' · laut Bedingungen '+eur(x.refBonus):'')+'</p>';
else h+='<p class="note" style="margin-top:-8px">Zum Beispiel, wenn du jemanden außerhalb der App geworben hast.</p>'+bankFld("Bank","wbank","z. B. DKB",w?w.bank:"")+fld("Wen hast du geworben? (freiwillig, nur für dich)","wname","text","",w?w.name:"");
h+=fld("Betrag in €","wamt","number","50",w?w.amount:(x&&known(x.refBonus)?x.refBonus:""))+fld("Erhalten am","wrecv","date","",w?w.recv:todayIso);
h+='<p class="note" id="err" style="color:var(--no)"></p><div class="btns">'+(w?'<button class="btn" data-a="wpdel" data-v="'+esc(key)+'" data-confirm="1"><span data-lbl>Löschen</span></button>':'')+'<button class="btn pri" data-a="wpsave" data-v="'+esc(key||"")+'">Speichern</button></div>';sheet(h);}
function saveWp(key){var v=vals(),x=(C.referrals||[]).filter(function(r){return wpKey(r)===key;})[0],w=wpById(key),amt=num(v.wamt),bank=x?x.bank:bankName(String(v.wbank||"").trim());
if(!bank){document.getElementById("err").textContent="Bitte trag die Bank ein.";return;}if(!(amt>0)){document.getElementById("err").textContent="Bitte trag den Betrag ein.";return;}
S.wp=S.wp||[];var fresh=!w;if(!w){w={id:key||("w"+Date.now()),sp:""};S.wp.push(w);}
w.bank=bank.slice(0,60);w.name=x?x.name:String(v.wname||"").trim().slice(0,60);w.amount=amt;w.recv=v.wrecv||todayIso;save();render();
if(!fresh||w.sp==="ja"){closeSheet();toast("Gespeichert.");return;}
gotSheet(w,"Werber-Prämie erhalten");}
function gotSheet(w,title){var b=C.admin?0:spendeBetrag(w.amount),h='<div style="text-align:center;padding:10px 8px 0"><span class="ico ac" style="width:68px;height:68px;margin:0 auto">'+ic("trophy",32,2)+'</span><h1 style="margin:16px 0 6px">'+title+'</h1><p style="color:var(--mu);margin:0">'+eur(w.amount)+' von '+esc(w.bank)+'. Mit Prämio hast du schon '+eur(verdient().sum)+' verdient.</p></div>';
if(b){w.sp="nein";save();h+=sec("Prämio unterstützen")+'<p class="note" style="margin-top:0">Prämio ist kostenlos und ohne Werbung, hat aber laufende Kosten. Hat dir die App geholfen? Dann gib 1 % an den Entwickler weiter: <b>'+esc(eurC(b))+'</b>. Das ist freiwillig.</p>'+spendeWege(b,w.id);}
h+='<div class="btns"><button class="btn" data-a="close">'+(b?'Diesmal nicht':'Fertig')+'</button></div>';sheet(h);}
/* Ist die Werber-Prämie da? Beim Öffnen fragen (Regel: wpAskDate, gleich wie die Push-Nachricht aus Migration 0016).
   Ja: eintragen (Betrag aus den Bedingungen, sonst kurz nachfragen). Nein: in drei Tagen wieder, höchstens dreimal. */
var WPSEEN={};
function wpErinnerung(){if(!S.profile.onboarded||!currentUser()||!document.getElementById("ov").classList.contains("hide"))return false;
var x=(C.referrals||[]).filter(function(r){var k=wpKey(r),d=wpAskDate(refDue(r.refOk,r.refDays),(S.wpAsk||{})[k]);return !WPSEEN[k]&&!wpById(k)&&d&&d<=todayIso;})[0];if(!x)return false;
var k=wpKey(x);WPSEEN[k]=1;
var h='<div style="text-align:center;padding:10px 8px 0"><span class="ico ac" style="width:68px;height:68px;margin:0 auto">'+ic("trophy",32,2)+'</span><h1 style="margin:16px 0 6px">Ist deine Werber-Prämie da?</h1><p style="color:var(--mu);margin:0">Du hast '+esc(x.name)+' für '+esc(x.bank)+' geworben. Deine Werber-Prämie'+(known(x.refBonus)&&Number(x.refBonus)>0?' von <b style="color:var(--ink)">'+eur(x.refBonus)+'</b>':'')+' sollte jetzt auf deinem Konto sein.</p></div>';
h+='<div class="btns"><button class="btn" data-a="wpnein" data-v="'+esc(k)+'">Noch nicht</button><button class="btn pri" data-a="wpja" data-v="'+esc(k)+'">Ja, ist da</button></div>';sheet(h);return true;}
function wpJa(k){var x=(C.referrals||[]).filter(function(r){return wpKey(r)===k;})[0];if(!x){closeSheet();return;}
if(!(known(x.refBonus)&&Number(x.refBonus)>0)){openWp(k);return;}
var w=wpById(k);if(w){closeSheet();return;}
S.wp=S.wp||[];w={id:k,sp:"",bank:String(x.bank||"").slice(0,60),name:String(x.name||"").slice(0,60),amount:Number(x.refBonus),recv:todayIso};S.wp.push(w);
if(S.wpAsk)delete S.wpAsk[k];save();render();confetti();gotSheet(w,"Werber-Prämie eingetragen");}
function wpNein(k){S.wpAsk=S.wpAsk||{};var a=S.wpAsk[k]||{n:0,last:""};a={n:Math.min(WP_ASKS,(Number(a.n)||0)+1),last:todayIso};S.wpAsk[k]=a;save();closeSheet();render();
toast(a.n<WP_ASKS?"Okay, ich frag in drei Tagen nochmal.":"Okay, ich frag nicht mehr. Kommt sie noch, trag sie im Konto unter „Werber-Prämien“ ein.");}
/* Eigene Prämien von außerhalb der App liegen in S.pr: {id, bank, amount, recv, sp} */
function openPr(id){var w=prById(id);
var h=H(w?"Prämie ändern":"Prämie eintragen")+'<p class="note" style="margin-top:-8px">Zum Beispiel eine Prämie von einer Aktion, die du nicht über Prämio gemacht hast. Sie zählt zur Freigrenze und zu deinem Verdienst.</p>'+bankFld("Bank","pbank","z. B. DKB",w?w.bank:"");
h+=fld("Betrag in €","pamt","number","50",w?w.amount:"")+fld("Erhalten am","precv","date","",w?w.recv:todayIso);
h+='<p class="note" id="err" style="color:var(--no)"></p><div class="btns">'+(w?'<button class="btn" data-a="prdel" data-v="'+esc(w.id)+'" data-confirm="1"><span data-lbl>Löschen</span></button>':'')+'<button class="btn pri" data-a="prsave" data-v="'+esc(w?w.id:"")+'">Speichern</button></div>';sheet(h);}
function savePr(id){var v=vals(),w=prById(id),amt=num(v.pamt),bank=bankName(String(v.pbank||"").trim());
if(!bank){document.getElementById("err").textContent="Bitte trag die Bank ein.";return;}if(!(amt>0)){document.getElementById("err").textContent="Bitte trag den Betrag ein.";return;}
if(v.precv&&v.precv>todayIso){document.getElementById("err").textContent="Das Datum liegt in der Zukunft. Trag die Prämie ein, wenn sie da ist.";return;}
S.pr=S.pr||[];var fresh=!w;if(!w){w={id:"p"+Date.now(),sp:""};S.pr.push(w);}
w.bank=bank.slice(0,60);w.amount=amt;w.recv=v.precv||todayIso;save();render();
if(!fresh||w.sp==="ja"){closeSheet();toast("Gespeichert.");return;}
gotSheet(w,"Prämie eingetragen");}
/* Alles, was du mit Prämio bekommen hast: eigene Prämien (aus Aktionen und eingetragen) und Werber-Prämien */
function sumAmt(l){return l.reduce(function(n,x){return n+(Number(x.amount)||0);},0);}
function verdient(){var own=sumAmt(S.items.filter(function(x){return x.stage>=3;}))+sumAmt(S.pr||[]),wp=sumAmt(S.wp||[]);return{own:own,wp:wp,sum:own+wp};}
/* Konto: ausklappbare Liste aller erhaltenen Prämien */
function foldRow(key,title,right,body){return'<details class="kfold" data-fold="'+key+'"'+(FOLD[key]?' open':'')+'><summary class="kv"><span>'+title+ic("chev",16,2.4)+'</span><span>'+right+'</span></summary><div class="kin">'+body+'</div></details>';}
function praemienHtml(){var l=S.items.filter(function(x){return x.stage>=3;}).map(function(x){return{a:x,recv:x.recv||""};}).concat((S.pr||[]).map(function(w){return{w:w,recv:w.recv||""};}));
l.sort(function(p,q){return q.recv<p.recv?-1:q.recv>p.recv?1:0;});
var h='';l.forEach(function(x){if(x.a){var a=x.a;h+='<button class="it" data-a="edit" data-v="'+a.id+'">'+mono(a.bank,a.color,36)+'<div class="m"><div class="t">'+esc(a.bank)+'</div><div class="s"><span class="okt">'+eur(a.amount)+'</span>'+(a.recv?' am '+fmt(a.recv):'')+'</div></div></button>';}
else{var w=x.w;h+='<button class="it" data-a="prgot" data-v="'+esc(w.id)+'">'+mono(w.bank,"",36)+'<div class="m"><div class="t">'+esc(w.bank)+'</div><div class="s"><span class="okt">'+eur(w.amount)+'</span> am '+fmt(w.recv)+' · selbst eingetragen</div></div></button>';}});
h+='<button class="it" data-a="prnew"><span class="ico ac" style="width:36px;height:36px">'+ic("plus",18,2.2)+'</span><div class="m"><div class="t" style="color:var(--ac)">Prämie eintragen</div><div class="s">Zum Beispiel von einer Aktion außerhalb der App</div></div></button>';
return h;}
function verdientHtml(){var v=verdient(),wo=(C.referrals||[]).filter(function(x){return !wpById(wpKey(x));}).length;
return sec("Deine Prämien")+'<div class="grp verd">'+foldRow("pr","Neukundenprämien",eur(v.own),praemienHtml())+foldRow("wb","Werber-Prämien"+(wo?' <span class="kn">'+wo+' offen</span>':''),eur(v.wp),werbungenHtml())+'<div class="kv tot"><span>Mit Prämio verdient</span><span>'+eur(v.sum)+'</span></div></div>';}
/* Konto: Wen hast du geworben, und wann kommt deine Werber-Prämie? */
function werbungenHtml(){var rs=(C.referrals||[]),man=(S.wp||[]).filter(function(w){return w.id.indexOf("r-")!==0;});if(!rs.length&&!man.length&&!(S.wp||[]).length)return'<button class="it" data-a="wpnew"><span class="ico ac" style="width:36px;height:36px">'+ic("plus",18,2.2)+'</span><div class="m"><div class="t" style="color:var(--ac)">Werber-Prämie eintragen</div><div class="s">Zum Beispiel, wenn du außerhalb der App geworben hast</div></div></button>';
var h='';
rs.forEach(function(x){var k=wpKey(x),w=wpById(k),d=refDue(x.refOk,x.refDays),st;
if(w)st='<span class="okt">Werber-Prämie erhalten: '+eur(w.amount)+'</span>';
else if(d&&d<=todayIso&&!wpAskDate(d,(S.wpAsk||{})[k]))st='Werber-Prämie noch nicht da. Frag am besten bei '+esc(x.bank)+' nach';
else if(d)st='Werber-Prämie'+(known(x.refBonus)?' ('+eur(x.refBonus)+')':'')+' erwartet am <b>'+fmt(d)+'</b>';
else if(x.refOk)st='Hat alles für deine Werber-Prämie erfüllt';
else if(x.status==="done")st='Hat die eigene Prämie bekommen';
else if(x.opened)st='Konto eröffnet am '+fmt(x.opened);else st='Hat dich als Werber gewählt';
h+='<div class="it flat">'+av({id:x.user,name:x.name},36)+'<div class="m"><div class="t">'+esc(x.name)+' · '+esc(x.bank)+'</div><div class="s">'+st+'</div></div>'+(w?'<button class="pill" data-a="wpgot" data-v="'+esc(k)+'">Ändern</button>':(x.refOk||x.status==="done"||x.opened)?'<button class="pill ac" data-a="wpgot" data-v="'+esc(k)+'">Ist da</button>':'')+'</div>';});
man.forEach(function(w){h+='<button class="it" data-a="wpgot" data-v="'+esc(w.id)+'"><span class="ico ac" style="width:36px;height:36px">'+ic("link",16)+'</span><div class="m"><div class="t">'+esc(w.bank)+(w.name?' · '+esc(w.name):'')+'</div><div class="s"><span class="okt">Werber-Prämie '+eur(w.amount)+'</span> am '+fmt(w.recv)+'</div></div></button>';});
h+='<button class="it" data-a="wpnew"><span class="ico ac" style="width:36px;height:36px">'+ic("plus",18,2.2)+'</span><div class="m"><div class="t" style="color:var(--ac)">Werber-Prämie eintragen</div></div></button>';
return h+'<p class="note kno">Sobald die geworbene Person alles erfüllt hat, rechnet Prämio aus, wann deine Werber-Prämie kommen sollte. Am Tag danach fragt Prämio dich, ob sie da ist: per Benachrichtigung und beim Öffnen der App. Sagst du ja, trägt Prämio sie ein. Sonst fragt Prämio noch zweimal, jeweils drei Tage später.</p>';}
/* Konto eröffnet: gleich die Seite „Werben bei …“ öffnen (dieselbe wie unter Konto → Deine Banken),
   solange es für die Bank noch keinen Werbelink gibt. Auch bei eigenen Aktionen. Einmal je Eröffnung (refAsked). */
function askRef(a){if(!currentUser()||a.refAsked||(a.poolId&&C.myRefs[a.poolId]))return false;
if(CM.HAS_KINDS){if(C.bankRefs[bankKey(a.bank)])return false;a.refAsked=true;save();BREF=null;openBankRef(a.bank,false,true);return true;}
if(!a.poolId||!offer(a.poolId))return false;a.refAsked=true;save();
var h='<div style="text-align:center;padding:10px 8px 0"><span class="ico ac" style="width:68px;height:68px;margin:0 auto">'+ic("check",32,2)+'</span><h1 style="margin:16px 0 6px">Konto eröffnet</h1><p style="color:var(--mu);margin:0">Ab jetzt kannst du selbst Freunde für '+esc(a.bank)+' werben.</p></div>';
h+=myRefBox(a).replace(sec("Dein Werbelink"),sec("Jetzt selbst werben"));
h+='<div class="btns"><button class="btn" data-a="close">Später</button></div>';sheet(h);return true;}
/* Einen Schritt zurück. Nimmt „Prämie erhalten“ zurück, zählt die Aktion nicht mehr als geschafft. */
function stepBack(id){var a=itemById(id);if(!a||a.stage<1)return false;var was=a.stage;a.stage--;if(was===1){a.sd=0;if(a.parts)a.pd=a.parts.map(function(){return 0;});delete a.pdt;delete a.refAsked;if(a.ref&&a.poolId)CM.refOpened(a.poolId,null).catch(function(e){console.warn(e);});}if(was===3){delete a.recv;unDone(a);}syncRefOk(a);save();render();return true;}
/* Ganz vorne nach links gewischt: Die Aktion kommt zurück in die Aktionsliste (Pool) und lässt sich dort neu starten.
   Ein gewählter Werbelink wird freigegeben. „Rückgängig“ stellt alles wieder her. */
function unstart(a){var i=S.items.indexOf(a);if(i<0)return;S.items.splice(i,1);releaseRef(a);save();render();
toastAct(a.poolId?a.bank+" ist wieder in der Aktionsliste":"„"+a.bank+"“ entfernt",function(){if(itemById(a.id))return;S.items.splice(Math.min(i,S.items.length),0,a);
if(a.poolId&&a.ref&&currentUser())CM.useRef(a.poolId,a.ref).catch(function(e){console.warn(e);});save();render();});}
function releaseRef(a){if(a.poolId&&a.ref&&a.stage<3&&currentUser())CM.useRef(a.poolId,null).catch(function(e){console.warn(e);});}
/* Gewischt: Schritt ausführen und mit „Rückgängig“ bestätigen */
function swipeDo(id,fwd){var a=itemById(id);if(!a)return;var was=a.stage;
if(fwd){if(was>=4)return;A.adv(id);if(was===2||was===3)return;/* Prämie: eigenes Fenster; Erledigt: eigene Meldung */
toastAct(a.bank+": „"+STAGES[was].b+"“",function(){stepBack(id);});}
else if(was===0)unstart(a);
else{var sd0=a.sd,pd0=(a.pd||[]).slice(),pdt0=a.pdt,ra0=a.refAsked;if(!stepBack(id))return;toastAct(a.bank+": zurück auf „"+STAGES[a.stage].t+"“",function(){if(was===1){a.sd=sd0;if(a.parts)a.pd=pd0;if(pdt0)a.pdt=pdt0;if(ra0)a.refAsked=true;}A.adv(id);});}}
/* Bedingungs-Bausteine einer Aktion: abhaken bzw. hochzählen */
function partRows(parts,opened){return parts.map(function(p){var w=partWhen(p,opened);return'<div class="t" style="font-size:15px">'+esc(partLabel(p))+(p.opt?' <span class="tg">freiwillig</span>':'')+(p.w?' <span class="tg">für deinen Werber</span>':'')+(p.amt?' <span class="tg ac">+'+eur(p.amt)+'</span>':'')+'</div>'+(w||p.txt&&p.t!=="sonst"?'<div class="s">'+esc([w,p.t!=="sonst"?p.txt:""].filter(Boolean).join(" · "))+'</div>':'');});}
function partsList(a){var rows=partRows(a.parts,a.opened);
return'<div class="grp" style="margin:14px 0 0;background:var(--fill)">'+a.parts.map(function(p,i){var d=Math.min(Number((a.pd||[])[i])||0,p.n),done=d>=p.n;
return'<div class="it flat part'+(done?' done':'')+'"><div class="m">'+rows[i]+'</div>'+(isCheck(p)||p.n===1?'<button class="pck'+(done?' on':'')+'" data-a="pstep" data-v="'+a.id+'|'+i+'|'+(done?-1:1)+'" aria-label="'+(done?'Nicht erledigt':'Erledigt')+'">'+(done?ic("check",16,2.6):'')+'</button>':'<span class="pcnt">'+d+'/'+p.n+'</span><button class="stp" data-a="pstep" data-v="'+a.id+'|'+i+'|-1" aria-label="Eins zurück"'+(d?'':' disabled')+'>−</button><button class="stp" data-a="pstep" data-v="'+a.id+'|'+i+'|1" aria-label="Eins abhaken"'+(done?' disabled':'')+'>'+ic("plus",14,2.4)+'</button>')+'</div>';}).join("")+'</div>';}
/* Bei „Bedingungen erfüllen“ geht es erst weiter, wenn alle Schritte abgehakt sind */
function condOpen(a){if(a.stage!==1)return false;if(a.parts&&a.parts.length)return partsState(a.parts,a.pd).open>0;return a.sn>0&&(a.sd||0)<a.sn;}
/* Fortschrittsbalken in der Liste und in „Weitermachen“ */
function progBar(a,style){if(a.stage!==1)return'';if(a.parts&&a.parts.length){var q=partsState(a.parts,a.pd);return'<div class="pg"'+(style?' style="'+style+'"':'')+'><div class="pgb"><i style="width:'+Math.round(q.frac*100)+'%'+(q.open?'':';background:var(--ok)')+'"></i></div><span>'+q.full+'/'+q.req+' Bedingungen</span></div>';}
if(!a.sn)return'';var sd=a.sd||0;return'<div class="pg"'+(style?' style="'+style+'"':'')+'><div class="pgb"><i style="width:'+Math.min(100,sd/a.sn*100)+'%'+(sd>=a.sn?';background:var(--ok)':'')+'"></i></div><span>'+sd+'/'+a.sn+' '+esc(a.su||'')+'</span></div>';}
function toastAct(m,fn){var d=document.getElementById("toast");d.textContent=m+" ";var b=document.createElement("button");b.textContent="Rückgängig";b.className="tact";b.onclick=function(){d.classList.add("hide");fn();};d.appendChild(b);d.classList.remove("hide");clearTimeout(toast.t);toast.t=setTimeout(function(){d.classList.add("hide");},4500);}
/* Prämie doch nicht erhalten (Schritt zurück oder Aktion gelöscht): „geschafft“ in der Community zurücknehmen,
   außer eine andere eigene Aktion derselben Bank ist noch geschafft */
function unDone(a){a.doneSent=false;if(!a.poolId||!currentUser())return;
if(S.items.some(function(x){return x!==a&&x.poolId===a.poolId&&x.stage>=3;}))return;
CM.unmarkCompleted(a.poolId).catch(function(e){console.warn(e);});}
/* Was offline oder vor dem Login geschafft wurde, nachmelden */
function catchUpDone(){if(!currentUser())return;S.items.forEach(function(a){if(a.stage>=3&&a.poolId&&offer(a.poolId)&&!C.done[a.poolId])CM.markCompleted(a.poolId).catch(function(e){console.warn(e);});});}

/* ---------- Aktionen ---------- */
var A={
tab:show,offers:openOffers,offer:openOffer,submit:openSubmit,dosubmit:doSubmit,subdrop:function(){SUBDRAFT=null;SUBP=[];SUBW=[];openSubmit();},close:closeSheet,admin:openAdmin,
edit:openForm,save:saveForm,helplist:function(){openHelpList();},ask:function(v){openAsk(v);},askto:function(v){var p=v.split("|");if(p[0]==="t"){openContact(p[1]===CM.OTHER?"":p[1],p[1]===CM.OTHER?"Frage zur App":"","",p[1]);return;}SCOPE=p[0];openCom(p[1]);},cscope:function(v){SCOPE=v;openCom(cur);},who:openWho,
help:openHelp,
choose:function(v){openPick(v,null);},late:function(v){openLate(v);},latesave:function(v){saveLate(v);},
latest:function(v,b){document.querySelectorAll("#sheet .lst .ch").forEach(function(x){x.classList.toggle("on",x===b);});document.querySelector('#sheet [data-f="stage"]').value=v;},
adv:function(v){var got=null,fin=null,op=null,a0=itemById(v);if(a0&&condOpen(a0)){toast("Erst alle Bedingungen erfüllen: "+(a0.sd||0)+" von "+a0.sn+" geschafft.");return;}if(a0&&a0.stage===3&&CANCELOK!==v&&cancelWarn(a0))return;CANCELOK=null;S.items.forEach(function(a){if(a.id===v&&a.stage<4){if(a.stage===0){op=a;if(!a.opened)a.opened=todayIso;addRefParts(a);if(a.ref&&a.poolId)CM.refOpened(a.poolId,a.opened).catch(function(e){console.warn(e);});if(a.poolId&&currentUser())CM.markOpened(a.poolId).catch(function(e){console.warn(e);});}if(a.stage===1&&a.sn)a.sd=a.sn;if(a.stage===2){got=a;if(!a.recv)a.recv=todayIso;}if(a.stage===3)a.cancelled=todayIso;a.stage++;planStage(a);syncRefOk(a);if(a.stage===4)fin=a;}});save();render();
if(got){markDone(got);return;}if(op&&askRef(op))return;if(fin){closeSheet();toast(fin.bank+" ist erledigt. Gut gemacht!");return;}if(!document.getElementById("ov").classList.contains("hide")){KEEP=true;openForm(v);}},
pstep:function(v){var p=v.split("|"),a=itemById(p[0]),i=Number(p[1]),d=Number(p[2]);if(!a||!a.parts||!a.parts[i])return;a.pd=a.parts.map(function(x,k){return Number((a.pd||[])[k])||0;});
var was=condOpen(a),pd0=a.pd[i];a.pd[i]=Math.max(0,Math.min(a.parts[i].n,a.pd[i]+d));if(a.pd[i]!==pd0){a.pdt=a.parts.map(function(x,k){return(a.pdt||[])[k]||"";});a.pdt[i]=d>0?todayIso:"";}syncRefOk(a);save();if(was&&!condOpen(a))toast("Alle Bedingungen erfüllt. Jetzt kannst du weiter.");render();KEEP=true;openForm(a.id);},
step:function(v){S.items.forEach(function(a){if(a.id===v&&a.sn){a.sd=Math.min(a.sn,(a.sd||0)+1);if(a.sd>=a.sn)toast("Alle Bedingungen erfüllt. Jetzt kannst du weiter.");}});save();render();if(!document.getElementById("ov").classList.contains("hide")){KEEP=true;openForm(v);}},
del:function(v){var a=S.items.filter(function(x){return x.id===v;})[0];S.items=S.items.filter(function(x){return x.id!==v;});if(a&&a.stage>=3)unDone(a);if(a)releaseRef(a);save();closeSheet();},

cm:function(v){calM.setMonth(calM.getMonth()+Number(v));renderCal();},
day:function(v){selDay=v;renderCal();},
approve:function(v){adminDo(function(){return CM.setOfferStatus(v,"ok");},"Freigegeben. Die Aktion steht jetzt im Pool.");},
reject:function(v){adminDo(function(){return CM.setOfferStatus(v,"rejected");},"Abgelehnt.");},
archive:function(v){adminDo(function(){return CM.setOfferStatus(v,"archived");},"Archiviert. Die Aktion ist nicht mehr im Pool.");},
cancelok:function(v){CANCELOK=v;closeSheet();A.adv(v);},
keep:function(v){var a=itemById(v);if(!a)return;a.keep=!a.keep;save();render();toast(a.keep?"Dein Werbelink bleibt drin.":"Dein Werbelink kommt vor der Kündigung raus.");KEEP=true;openForm(v);},
bidel:function(v){adminDo(function(){return CM.deleteBankInfo(v);},"Entfernt.");},
biadd:function(){var f=vals(),e=document.getElementById("ierr");if(!String(f.ibank||"").trim()){e.textContent="Bitte eine Bank eintragen.";return;}
var src=String(f.isrc||"").trim();if(src&&!/^https:\/\//i.test(src)){e.textContent="Die Quelle muss mit https:// beginnen.";return;}
var cu=String(f.icancel||"").trim();if(cu&&!/^https:\/\/[^\s"'<>]+$/i.test(cu)){e.textContent="Die Kündigungsseite muss mit https:// beginnen.";return;}
adminDo(function(){return CM.saveBankInfo({bank:f.ibank,kind:f.ikind,max:f.imax,period:f.iper,claimM:f.iclaim,note:f.inote,source:src,cancelUrl:cu});},"Gespeichert.");},
padd:function(){var q=function(k){var e=document.querySelector('#sheet [data-f="'+k+'"]');return e?(e.type==="checkbox"?e.checked:e.value):"";},er=document.getElementById("perr");
var L=q("pfor")==="w"?SUBW:SUBP;if(L.length>=12){er.textContent="Höchstens 12 Bausteine.";return;}
var p=normParts([{t:q("pt"),n:q("pn"),min:q("pmin"),sum:q("psum"),fremd:q("pfremd"),mon:q("pmon"),je:q("pje"),folge:q("pfolge"),ab_m:q("pab"),bis_m:q("pbis"),bis:q("pdate"),txt:q("ptxt"),opt:q("popt"),amt:q("pamt")}])[0];
if(!p){er.textContent=q("pt")==="sonst"?"Bei „Sonstiges“ bitte die Bedingung als Hinweis eintragen.":"Bitte die Angaben prüfen.";return;}
L.push(p);er.textContent="";["pn","pje","pmin","psum","pab","pbis","pdate","ptxt","pamt"].forEach(function(k){var e=document.querySelector('#sheet [data-f="'+k+'"]');if(e)e.value="";});["pmon","pfolge","popt","pfremd"].forEach(function(k){var e=document.querySelector('#sheet [data-f="'+k+'"]');if(e)e.checked=false;});renderSubParts();},
pdel:function(v){SUBP.splice(Number(v),1);renderSubParts();},
wpgot:function(v){openWp(v);},wpja:function(v){wpJa(v);},wpnein:function(v){wpNein(v);},wpnew:function(){openWp("");},wpsave:function(v){saveWp(v);},
prgot:function(v){openPr(v);},prnew:function(){openPr("");},prsave:function(v){savePr(v);},
prdel:function(v){S.pr=(S.pr||[]).filter(function(w){return w.id!==v;});save();closeSheet();render();},
wpdel:function(v){S.wp=(S.wp||[]).filter(function(w){return w.id!==v;});save();closeSheet();render();},
pwdel:function(v){SUBW.splice(Number(v),1);renderSubParts();},
ratedel:function(v){adminDo(function(){return CM.deleteRate(v);},"Entfernt.");},
rateadd:function(){var f=vals(),e=document.getElementById("rerr"),r=Number(String(f.rr).replace(",","."));if(!f.rbank.trim()||!(r>0)||r>20){e.textContent="Bitte Bank und einen Zins zwischen 0 und 20 % eintragen.";return;}
adminDo(function(){return CM.addRate({bank:f.rbank,r:r,n:num(f.rn),r2:Number(String(f.rr2).replace(",","."))||0,max:num(f.rmax)});},"Zins eingetragen.");},
com:function(v){openCom(v);},
send:async function(){var t=document.getElementById("cmsg"),x=t.value.trim(),b=document.querySelector('[data-a="send"]');if(!x||b.disabled)return;
if(/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}/i.test(x.replace(/\s+/g," "))&&!confirm("Sieht aus, als stünde eine IBAN in deiner Nachricht. Trotzdem senden?"))return;
b.disabled=true;try{await CM.sendMessage(cur,SCOPE==="p"?"public":"friends",x);t.value="";t.style.height="";await openCom(cur,true);var el=document.getElementById("sheet");el.scrollTop=el.scrollHeight;CM.loadMine().catch(function(){});}catch(e){toast(niceError(e));b.disabled=false;}},
like:async function(v){var m=CHAT[Number(v)];if(!m||m.liked)return;try{await CM.thank(m.id);m.liked=true;await openCom(cur,true);toast("Danke ist angekommen. Das zählt fürs Ranking.");}catch(e){toast(niceError(e));}},
msgdel:async function(v){var m=CHAT[Number(v)];if(!m)return;try{await CM.deleteMessage(m.id);await openCom(cur,true);toast("Gelöscht.");}catch(e){toast(niceError(e));}},
msgreport:function(v){var m=CHAT[Number(v)];if(!m)return;openContact(cur===CM.OTHER?"":cur,"Unangemessener Beitrag im Chat","Beitrag von "+m.name+" vom "+when(m.t)+":\n„"+m.x.slice(0,300)+"“\n\nWas ist daran nicht in Ordnung?\n");},
pick:function(v){var c=pickCtx;if(!c)return;var r=v?PICKS[v]:null;
if(c.iid){var a=itemById(c.iid);if(a){setRef(a,r);save();}openForm(c.iid);toast(r?"Werber gespeichert.":"Kein Werber gewählt.");}
else startOffer(c.oid,r);},
pickfor:function(v){var a=S.items.filter(function(x){return x.id===v;})[0];if(a)openPick(a.poolId,v);},
showcode:function(v){var r=refOf(itemById(v));if(r)codeSheet(r,false);},
copy:function(v){try{navigator.clipboard.writeText(v).then(function(){toast("Kopiert.");},function(){toast("Kopieren nicht möglich. Bitte markieren und kopieren.");});}catch(e){toast("Kopieren nicht möglich.");}},
addref:async function(v){var a=itemById(v),x=document.getElementById("myref").value.trim();if(!a)return;if(!x){toast("Bitte Link oder Code einfügen.");return;}
if(/^[a-z]+:/i.test(x)&&!safe(x)){toast("Bitte einen normalen https-Link oder einen Code eintragen.");return;}
try{if(a.stage>=3){if(!C.done[a.poolId])await CM.markCompleted(a.poolId);}else await CM.markOpened(a.poolId);await CM.shareRef(a.poolId,x);openPanel(v,"m");toast("Dein Werbelink ist jetzt bei deinen Freunden in der Auswahl.");}catch(e){toast(e&&e.code==="42501"&&a.stage<3?"Deinen Werbelink kannst du hier teilen, sobald die Prämie da ist.":niceError(e));}},
unref:async function(v){var a=itemById(v);if(!a)return;try{await CM.unshareRef(a.poolId);openPanel(v,"m");}catch(e){toast(niceError(e));}},
contact:function(v){openContact(v);},
docontact:async function(){var f=vals(),b=document.getElementById("cbtn");if(!f.x.trim()){document.getElementById("err").textContent="Bitte beschreib kurz dein Anliegen.";return;}
b.disabled=true;b.textContent="Wird gesendet …";
try{await CM.sendReport(f.oid,f.cat,f.x);}catch(e){document.getElementById("err").textContent=niceError(e);b.disabled=false;b.textContent="Senden";return;}
sheet('<div style="text-align:center;padding:20px 8px"><span class="ico ac" style="width:64px;height:64px;margin:0 auto">'+ic("check",30,2.2)+'</span><h1 style="margin-top:16px">Nachricht gesendet</h1><p style="color:var(--mu);margin:0">Danke! Das Prämio-Team schaut sich das an.</p></div><div class="btns"><button class="btn pri" data-a="close">Fertig</button></div>');},
msgdone:function(v){adminDo(function(){return CM.reportDone(v);},"Erledigt.");},
tax:function(v){S.profile.tax=v||"";save();var y=window.scrollY;renderAcc();window.scrollTo(0,y);},
hnew:function(){openBankAdd();},
bref:function(v){openBankRef(v);},
prehint:function(){var ru=BREF&&CM.bankRule(BREF.bank),h=ru&&safe(ru.pre.source)?host(safe(ru.pre.source)):"";toast("Hat Prämio aus den Bedingungen der Bank vorausgefüllt"+(h?" ("+h+")":"")+". Du kannst es ändern.");},
brefkind:function(v){brefKeep();var was=BREF.opt,po=preOpt(CM.bankRule(BREF.bank));BREF.opt=v;BREF.kind=optKind(v);BREF.preK=!!po&&v===po;openBankRef(BREF.bank,true);if(po&&was===po&&v!==po)toast("Achtung: Laut den Bedingungen von "+BREF.bank+" ist es „"+optName(po)+"“. Prämio hat das für dich vorausgewählt.");},
brefsave:async function(v,b){brefKeep();var ru=CM.HAS_KINDS?CM.bankRule(v):{kind:"link"},k=BREF&&CM.HAS_KINDS?BREF.kind:"link",x=String(CM.HAS_KINDS?(BREF.code||""):(vals().bcode||"")).trim(),er=document.getElementById("err");
var cod=CM.HAS_KINDS&&BREF.opt==="code";
if(k==="link"&&!x){er.textContent=cod?"Bitte deinen Werbecode eingeben.":CM.HAS_KINDS?"Bitte deinen Werbelink eingeben.":"Bitte einen Link oder Code eingeben.";return;}
if(k==="link"&&cod&&/^[a-z]+:|^www\./i.test(x)){er.textContent="Das ist ein Link. Wähl oben „Link für alle“.";return;}
if(k==="link"&&!cod&&(CM.HAS_KINDS||/^[a-z]+:/i.test(x))&&!safe(x)){er.textContent="Links müssen mit https:// beginnen.";return;}
var f={code:k==="link"||k==="angabe"?x:""};if(CM.HAS_KINDS){var ow=brefOwn(ru,k);f.own_kind=ow.own_kind;f.own_max=ow.own_max;f.own_period=ow.own_period;f.ext_used=BREF.ext;}
var add=k==="einzeln"?addList():[];if(add.length){var ae=addErr(add);if(ae){er.textContent=ae;return;}}
b.disabled=true;try{await CM.saveBankRef(v,f);if(add.length){await CM.addRefCodes(v,add);BREF.add="";}closeSheet();toast(add.length?(add.length===1?"1 "+(BREF.opt==="einzelnc"?"Code":"Link"):add.length+" "+(BREF.opt==="einzelnc"?"Codes":"Links"))+" für "+v+" gespeichert.":k==="link"?(cod?"Werbecode":"Werbelink")+" für "+v+" gespeichert.":"Gespeichert: "+v+".");}catch(e){b.disabled=false;er.textContent=niceError(e);}},
bcdel:async function(v){brefKeep();try{await CM.deleteRefCode(v);openBankRef(BREF.bank,true);}catch(e){toast(niceError(e));}},
refmenu:function(v){var p=v.split("|"),x=(C.referrals||[]).filter(function(r){return r.user===p[0]&&r.offer===p[1];})[0];if(!x)return;
sheet(H(esc(x.name)+' · '+esc(x.bank))+'<p class="note" style="margin-top:-8px">'+(x.opened?'Eröffnet am '+fmt(x.opened):'Noch nicht eröffnet')+(x.claimUntil?' · melden bis '+fmt(x.claimUntil):'')+'</p><p>Bei der '+esc(x.bank)+' gibt es keinen Link: Du meldest '+esc(x.name)+' selbst bei der Bank, meist mit einem Formular. Hast du das erledigt, hak es hier ab. Dann verschwindet '+esc(x.name)+' aus „Zu melden“.</p><div class="btns"><button class="btn" data-a="close">Noch nicht</button><button class="btn pri" data-a="refrep" data-v="'+esc(x.user)+'|'+esc(x.offer)+'|1">Formular abgeschickt</button></div>');},
refrep:async function(v,b){var p=v.split("|");b.disabled=true;try{await CM.markReported(p[0],p[1],p[2]==="1");if(!document.getElementById("ov").classList.contains("hide"))closeSheet();renderAcc();toast(p[2]==="1"?"Als gemeldet abgehakt.":"Zurückgenommen.");}catch(e){b.disabled=false;toast(niceError(e));}},
brefdel:async function(v){try{await CM.deleteBankRef(v);closeSheet();toast("Werbelink für "+v+" entfernt.");}catch(e){toast(niceError(e));}},
hadd:function(){var v=vals();v.bank=bankName(v.bank);if(!v.bank.trim()){document.getElementById("err").textContent="Bitte einen Banknamen eintragen.";return;}var pr=[];document.querySelectorAll('#sheet [data-p]').forEach(function(e){if(e.checked)pr.push(e.dataset.p);});var he={bank:v.bank.trim(),closed:v.closed};if(pr.length)he.prod=pr;S.profile.history.push(he);save();closeSheet();toast(v.bank.trim()+" hinzugefügt.");},
hdel:function(v){var i=Number(v),x=S.profile.history[i];if(!x)return;
if(!x.closed)sheet(H('Konto bei '+esc(x.bank)+' gekündigt?')+'<p>Bestätige, dass du dein Konto bei '+esc(x.bank)+' gekündigt hast. Prämio merkt sich dann, ab wann du dort wieder Neukunde bist.</p><label for="hdc">Gekündigt am</label><input id="hdc" type="date" max="'+todayIso+'" value="'+todayIso+'"><p class="note" id="err" style="color:var(--no)"></p><div class="btns"><button class="btn" data-a="close">Abbrechen</button><button class="btn pri" data-a="hclose" data-v="'+i+'">Ja, gekündigt</button></div><button class="btn" style="width:100%;margin-top:8px" data-a="hrm" data-v="'+i+'">Falsch eingetragen? Nur entfernen</button>');
else sheet(H(esc(x.bank)+' entfernen?')+'<p>Dann weiß Prämio nicht mehr, dass du dein Konto bei '+esc(x.bank)+' am '+fmt(x.closed)+' gekündigt hast und dort vielleicht noch gesperrt bist.</p><div class="btns"><button class="btn" data-a="close">Abbrechen</button><button class="btn pri" data-a="hrm" data-v="'+i+'">Entfernen</button></div>');},
hclose:function(v){var x=S.profile.history[Number(v)],d=(document.getElementById("hdc")||{}).value||"";if(!x)return;if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||d>todayIso){document.getElementById("err").textContent="Bitte ein Datum bis heute eintragen.";return;}x.closed=d;save();closeSheet();toast("Gekündigt am "+fmt(d)+" eingetragen.");},
hrm:function(v){var x=S.profile.history[Number(v)];if(!x)return;S.profile.history.splice(Number(v),1);save();closeSheet();toast(x.bank+" entfernt.");},
profedit:function(){openProfile();},
profsave:async function(v0,b){var v=vals(),P=S.profile,er=document.getElementById("perr"),f=v.first.trim().slice(0,50),l=v.last.trim().slice(0,50),e0=profErr(f,l,v.birth);if(e0){er.innerHTML=e0;return;}
if((f+" "+l).toLowerCase()!==(P.first+" "+P.last).toLowerCase()){b.disabled=true;var ok=await nameFree(f,l);b.disabled=false;if(!ok){er.innerHTML=nameTakenMsg(f,l);return;}}
P.first=f;P.last=l;P.name=(P.first+' '+P.last).trim();P.birth=v.birth;P.tax=v.tax;P.cap=num(v.cap);P.capVis=v.capVis;P.liq=P.capVis==="friends"?P.cap:0;if(P.cap)P.zcap=P.cap;save();renderAcc();openSettings();toast("Gespeichert.");pushProfile();},
buddy:function(v){openBuddy(v);},
known:function(v){var p=v.split("|");if(S.known[p[0]])delete S.known[p[0]];else S.known[p[0]]=true;save();openBuddy(p[1]);},
breq:function(v){var p=v.split("|");openBreq(p[0],p[1]);},
bsend:function(v){var p=v.split("|"),f=vals(),amt=num(f.amt),u=person(p[0]);if(!amt){toast("Bitte einen Betrag eintragen.");return;}
var a=itemById(p[1]);if(a)a.buddy={u:p[0],name:u.name,amt:amt,st:0,t:Date.now()};save();shareText(f.x,"Nachricht kopiert. Schick sie "+u.name.split(" ")[0]+", zum Beispiel per WhatsApp.");openPanel(p[1],"b");},
bnext:function(v){S.items.forEach(function(a){if(a.id===v&&a.buddy&&a.buddy.st<3)a.buddy.st++;});save();openPanel(v,"b");},
bdel:function(v){S.items.forEach(function(a){if(a.id===v)delete a.buddy;});save();openPanel(v,"b");},
deck:function(){FROMDECK=false;openDeck();},
deckitem:function(v){FROMDECK=true;openForm(v);},
dmove:function(v){var dk=document.getElementById("deck");if(!dk)return;var i=Math.max(0,Math.min(dk.children.length-1,deckIdx()+Number(v)));dk.children[i].scrollIntoView({behavior:"smooth",inline:"center",block:"nearest"});},
bpanel:function(v){openPanel(v,"b");},
mypanel:function(v){openPanel(v,"m");},
spja:function(v,t){(v||"").split(",").forEach(function(id){var a=itemById(id)||wpById(id)||prById(id);if(a)a.sp="ja";});save();toast("Danke für deine Unterstützung!");if(t&&t.dataset.close)closeSheet();},
spende:function(v){var a=itemById(v);if(!a)return;sheet(backBtn("edit","Zurück",v)+H("Prämio unterstützen")+spendeBox(a).replace(sec("Prämio unterstützen"),""));},
editdata:function(v){openEdit(v);},
forgot:function(){openForgot();},authhelp:function(){openAuthHelp();},
dofgt:function(){doForgot();},
newpw:function(){openNewPw(false);},
donewpw:function(){doNewPw();},
offeredit:function(v){if(C.admin)openSubmit(v);},
custom:function(){DRAFT={id:"x"+Date.now(),poolId:"",ref:"",bank:"",amount:"",cond:"",sn:0,sd:0,su:"",stage:0,open:"",frist:"",payout:"",cancel:"",lock:12,color:COLORS[S.items.length%COLORS.length]};openEdit("new");},
startnew:function(v){if(offer(v))startOffer(v,null);},
friends:function(){FRQ="";openFriends();},
follow:function(v){friendAct(function(){return CM.requestFriend(v);},function(r){return r==="accepted"?"Ihr seid jetzt befreundet.":"Anfrage gesendet. Sobald sie angenommen wird, seht ihr euch.";});},
unfollow:function(v){friendAct(function(){return CM.removeFriend(v);},"");},
accept:function(v){friendAct(function(){return CM.respondFriend(v,true);},"Ihr seid jetzt befreundet.");},
decline:function(v){friendAct(function(){return CM.respondFriend(v,false);},"");},
invite:function(){shareText("Ich sammle Bankprämien mit Prämio und behalte damit alle Fristen im Blick. Komm dazu, dann sehen wir uns im Ranking und helfen uns mit Werbelinks: "+location.origin+"/","Einladung kopiert. Schick sie deinen Freunden.");},
legal:function(v){openLegal(v);},
obnext:function(){var P=S.profile;
if(OB===0){if(currentUser())startIntro("first");return;}
if(OB===1){var f=document.getElementById("obf").value.trim().slice(0,50),l=document.getElementById("obl").value.trim().slice(0,50),bd=document.getElementById("obbd").value,er=document.getElementById("oberr"),e0=profErr(f,l,bd);if(e0){er.innerHTML=e0;return;}
var bt=document.querySelector('#ob [data-a="obnext"]');bt.disabled=true;nameFree(f,l).then(function(ok){bt.disabled=false;if(!ok){er.innerHTML=nameTakenMsg(f,l);return;}P.first=f;P.last=l;P.name=f+" "+l;P.birth=bd;save();OB++;renderOb();});return;}
if(OB===3)P.tax=OBD.tax||"";
if(OB===4){OBD.cap=document.getElementById("obcap").value;P.cap=num(OBD.cap);P.capVis=OBD.capVis||"me";P.liq=P.capVis==="friends"?P.cap:0;if(P.cap)P.zcap=P.cap;}
if(OB===5){P.zins=OBD.zins==="1";buildNav();}
save();OB++;renderOb();},
obback:function(){if(OB===1){INMODE="first";IN=INTRO.length-1;FLOWD=true;renderIntro();return;}OB=Math.max(0,OB-1);renderOb();},
obdone:function(){finishOb();},
intronext:function(){introGo(1);},
introback:function(){introGo(-1);},
introskip:function(){endIntro();},
intro:function(){if(!document.getElementById("ov").classList.contains("hide"))closeSheet();startIntro("replay");},faq:openFaq,
auth:function(v){doAuth(v);},
authm:function(v){var e=document.getElementById("aem");if(e)AUTHE=e.value;AUTHM=v;if(document.getElementById("ob")&&!document.getElementById("ob").classList.contains("hide")&&OB===0)renderOb(true);else sheet(authHtml("sheet"),true);},
login:function(){sheet(authHtml("sheet"));},
logout:function(){doLogout();},
delacc:function(){openDelAcc();},dodelacc:function(){checkDelAcc();},
pushask:async function(v,b){if(b.disabled)return;b.disabled=true;try{await pushOn();}catch(e){console.warn(e);toast("Hat nicht geklappt: "+niceError(e));}finally{b.disabled=false;closeSheet();}},
pushtoggle:async function(v,b){if(b.disabled)return;b.disabled=true;try{if(await pushSub()){await pushOff();toast("Benachrichtigungen sind aus.");}else await pushOn();}catch(e){console.warn(e);toast("Hat nicht geklappt: "+niceError(e));}finally{b.disabled=false;pushShow();}},
zinstoggle:function(){S.profile.zins=!S.profile.zins;save();buildNav();renderAcc();if(setOpen())openSettings(true);toast(S.profile.zins?"Zinshopping-Tab ist jetzt in der Leiste.":"Zinshopping-Tab ausgeblendet.");},
tgopen:function(v){openTg(v);},
obpick:function(v){obKeep();var p=v.split("|");OBD[p[0]]=p[1];renderOb(true);},
obhadd:function(){obKeep();var b=String(OBD.hb||"").trim(),cl=OBD.hst==="closed"?(OBD.hc||""):"",e=document.getElementById("obherr");
if(!b){e.textContent="Bitte einen Banknamen eintragen.";return;}
if(OBD.hst==="closed"&&!cl){e.textContent="Bitte das Kündigungsdatum eintragen, ungefähr reicht.";return;}
if(cl&&cl>iso(new Date())){e.textContent="Das Datum liegt in der Zukunft.";return;}
S.profile.history.push({bank:bankName(b),closed:cl});save();OBD.hb="";OBD.hc="";OBD.hst="open";renderOb(true);},
bpick:function(v,t){var w=t.closest(".bwrap"),i=w&&w.querySelector("input");if(!i)return;i.value=v;if(i.id==="obhb")OBD.hb=v;bankSug(i);},
obhdel:function(v){S.profile.history.splice(Number(v),1);save();renderOb(true);},

obchip:function(v){var el=document.getElementById("obcap");el.value=v;OBD.cap=v;obZinsPreview();},

rmphoto:function(){S.profile.photo="";save();closeSheet();toast("Profilbild entfernt.");},
settings:function(){openSettings();},photomenu:function(){openPhoto();}
};
/* Wischen in der Aktionsliste (Finger und Maus) */
var SW=null,SWCLICK=false;
document.addEventListener("pointerdown",function(e){var r=e.target.closest&&e.target.closest(".swr");if(!r||e.button>0||e.target.closest(".swb"))return;SW={r:r,it:r.querySelector(".it"),x:e.clientX,y:e.clientY,dx:0,on:false,id:r.dataset.id,p:e.pointerId};});
document.addEventListener("pointermove",function(e){if(!SW||e.pointerId!==SW.p)return;var dx=e.clientX-SW.x,dy=e.clientY-SW.y;
if(!SW.on){if(Math.abs(dy)>10&&Math.abs(dy)>=Math.abs(dx)){SW=null;return;}if(Math.abs(dx)<10)return;SW.on=true;SW.r.classList.add("drag");try{SW.r.setPointerCapture(e.pointerId);}catch(x){}}
var a=itemById(SW.id),can=a&&(dx>0?a.stage<4&&!condOpen(a):true);if(!can)dx*=.25;
SW.dx=dx;SW.it.style.transform="translateX("+dx+"px)";SW.r.classList.toggle("fwd",dx>0);SW.r.classList.toggle("arm",!!can&&Math.abs(dx)>Math.min(120,SW.r.offsetWidth*.3));});
function swEnd(){var s=SW;SW=null;if(!s||!s.on)return;SWCLICK=true;setTimeout(function(){SWCLICK=false;},350);s.r.classList.remove("drag");
if(s.r.classList.contains("arm")){s.it.style.transform="translateX("+(s.dx>0?"100%":"-100%")+")";setTimeout(function(){swipeDo(s.id,s.dx>0);},180);}
else{s.it.style.transform="";var a=itemById(s.id);if(a&&s.dx>25&&condOpen(a))toast("Erst alle Bedingungen erfüllen: "+(a.sd||0)+" von "+a.sn+" geschafft.");}}
document.addEventListener("pointerup",swEnd);document.addEventListener("pointercancel",function(){if(SW&&SW.on){SW.dx=0;SW.r.classList.remove("arm");}swEnd();});
document.addEventListener("click",function(e){if(SWCLICK){SWCLICK=false;e.stopPropagation();e.preventDefault();}},true);
document.addEventListener("click",function(e){
var t=e.target.closest("[data-a]");
if(!t){if(e.target.id==="ov")closeSheet();return;}
if(t.dataset.confirm&&t.dataset.sure!=="1"){t.dataset.sure="1";var l=t.querySelector("[data-lbl]")||t;l.textContent="Sicher? Nochmal tippen";return;}
var f=A[t.dataset.a];if(f)f(t.dataset.v,t);});
document.addEventListener("keydown",function(e){if(document.getElementById("deck")&&!document.getElementById("ov").classList.contains("hide")&&(e.key==="ArrowRight"||e.key==="ArrowLeft"))A.dmove(e.key==="ArrowRight"?1:-1);});
document.addEventListener("toggle",function(e){var f=e.target&&e.target.dataset&&e.target.dataset.fold;if(f)FOLD[f]=e.target.open;},true);
document.addEventListener("input",function(e){if(e.target.hasAttribute&&e.target.hasAttribute("data-bank"))bankSug(e.target);if(e.target.id==="obcap"){OBD.cap=e.target.value;}if(e.target.id==="zc"){S.profile.zcap=num(e.target.value);save();zinsResults(false);}if(e.target.id==="obq"){searchInto("obr",e.target.value);}if(e.target.id==="frq"){FRQ=e.target.value;var r=document.getElementById("frr");r.style.display=FRQ?"":"none";if(FRQ)searchInto("frr",FRQ);}});
document.addEventListener("change",function(e){if(e.target.id==="zm"){S.profile.zmon=Number(e.target.value);save();zinsResults(true);}
if(e.target.id==="bd"){S.profile.birth=e.target.value;save();renderAcc();}
if((e.target.id==="photo"||e.target.id==="obphoto")&&e.target.files&&e.target.files[0]){var obp=e.target.id==="obphoto";{var rd=new FileReader();rd.onload=function(){var img=new Image();img.onload=function(){
var c=document.createElement("canvas"),s=160,m=Math.min(img.width,img.height);c.width=c.height=s;
c.getContext("2d").drawImage(img,(img.width-m)/2,(img.height-m)/2,m,m,0,0,s,s);S.profile.photo=c.toDataURL("image/jpeg",.82);save();if(obp){var w=document.getElementById("obav");if(w)w.innerHTML=av(me(),72);var lb=document.querySelector(".obpb span");if(lb)lb.textContent="Anderes Profilbild";}else{closeSheet();toast("Profilbild gespeichert.");}};img.src=rd.result;};rd.readAsDataURL(e.target.files[0]);}}});
/* ---------- Konto und Abgleich ---------- */
var AUTHM="up",AUTHE="";
function authHtml(ctx){var u=currentUser(),up=AUTHM==="up",ob=ctx==="ob";
var top=ob?'<div class="obh">Willkommen bei Prämio</div>':H(u?"Konto":(up?"Konto erstellen":"Anmelden"));
if(u)return top+'<p class="'+(ob?'obp':'note')+'">Angemeldet als <b style="color:var(--ink)">'+esc(u.email)+'</b>.</p>'+(ob?'<div class="obsp"></div><div class="btns"><button class="btn pri" data-a="obnext">Weiter</button></div>':'');
var h=top+'<p class="'+(ob?'obp':'note')+'"'+(ob?'':' style="margin-top:-8px"')+'>'+(ob&&S.profile.onboarded?'Prämio gibt es jetzt nur noch mit Konto. Melde dich an oder erstell ein Konto, deine Daten auf diesem Gerät werden übernommen.':'Mit einem Konto sind deine Aktionen auf all deinen Geräten gleich und gehen nicht verloren. Darüber finden dich auch deine Freunde.')+'</p>';
h+='<div class="seg"><button data-a="authm" data-v="up" class="'+(up?'on':'')+'">Neu hier</button><button data-a="authm" data-v="in" class="'+(up?'':'on')+'">Ich habe ein Konto</button></div>';
h+='<label for="aem">E-Mail</label><input id="aem" type="email" autocomplete="email" inputmode="email" autocapitalize="off" value="'+esc(AUTHE)+'"><label for="apw">Passwort</label><input id="apw" type="password" autocomplete="'+(up?'new-password':'current-password')+'"'+(up?' placeholder="mindestens 8 Zeichen"':'')+'>';
h+='<div style="text-align:right;margin-top:8px"><button class="inl" style="font-weight:500;font-size:14px" data-a="forgot">Passwort vergessen?</button></div>';
h+='<p class="note" id="aerr" style="color:var(--no)" role="alert"></p>'+(ob?'<div class="obsp"></div>':'')+'<div class="btns"><button class="btn pri" id="abtn" data-a="auth" data-v="'+ctx+'">'+(up?'Konto erstellen':'Anmelden')+'</button></div>';
h+='<div style="text-align:center;margin-top:'+(ob?'10':'18')+'px"><button class="inl" style="color:var(--mu);font-weight:500;font-size:14px" data-a="authhelp">'+ic("help",15).replace('class="i"','class="i" style="display:inline-block;vertical-align:-3px;margin-right:5px"')+'Probleme beim Anmelden? Schreib uns</button></div>';
/* Impressum und Datenschutz müssen ohne Konto erreichbar sein (Impressumspflicht, Info vor dem Erheben der Daten). */
h+='<div class="legall"><button class="inl" data-a="legal" data-v="impressum">Impressum</button><span>·</span><button class="inl" data-a="legal" data-v="datenschutz">Datenschutz</button></div>';
return h;}
/* Hilfe vor dem Anmelden: ohne Konto geht der Chat mit dem Team nicht, deshalb per E-Mail */
function openAuthHelp(){var em=(document.getElementById("aem")||{}).value||AUTHE;
var mail="mailto:"+OWNER.email+"?subject="+encodeURIComponent("Prämio: Hilfe bei der Anmeldung")+"&body="+encodeURIComponent("Hallo Prämio-Team,\n\nmein Problem:\n\n"+(em?"(Meine E-Mail bei Prämio: "+em+")\n":""));
sheet(H("Hilfe bei der Anmeldung")+'<p class="note" style="margin-top:-8px">Kein Zugang, keine E-Mail bekommen oder etwas klappt nicht? Schreib uns, wir helfen dir.</p>'+
'<div class="grp"><button class="it" data-a="forgot"><span class="ico">'+ic("lock")+'</span><div class="m"><div class="t">Passwort vergessen</div><div class="s">Link zum Zurücksetzen per E-Mail</div></div><span class="chev">'+ic("chev",18)+'</span></button>'+
'<a class="it" href="'+esc(mail)+'"><span class="ico ac">'+ic("mail")+'</span><div class="m"><div class="t">E-Mail ans Prämio-Team</div><div class="s">'+esc(OWNER.email)+'</div></div><span class="chev">'+ic("chev",18)+'</span></a></div>'+
'<p class="note">Schreib nie dein Passwort in eine Nachricht. Wir fragen nie danach.</p>');}
function openForgot(){var em=(document.getElementById("aem")||{}).value||AUTHE;
sheet(H("Passwort vergessen")+'<p class="note" style="margin-top:-8px">Wir schicken dir eine E-Mail mit einem Link. Darüber legst du ein neues Passwort fest.</p><label for="fem">E-Mail</label><input id="fem" type="email" autocomplete="email" inputmode="email" autocapitalize="off" value="'+esc(em)+'"><p class="note" id="ferr" style="color:var(--no)" role="alert"></p><div class="btns"><button class="btn" data-a="login">Zurück</button><button class="btn pri" id="fbtn" data-a="dofgt">Link schicken</button></div>');}
function openNewPw(recovery){sheet(H(recovery?"Neues Passwort festlegen":"Passwort ändern")+(recovery?'<p class="note" style="margin-top:-8px">Du bist über den Link aus der E-Mail angemeldet. Leg jetzt ein neues Passwort fest.</p>':'')+'<label for="npw">Neues Passwort</label><input id="npw" type="password" autocomplete="new-password" placeholder="mindestens 8 Zeichen"><label for="npw2">Neues Passwort wiederholen</label><input id="npw2" type="password" autocomplete="new-password" placeholder="noch einmal dasselbe"><p class="note" id="nerr" style="color:var(--no)" role="alert"></p><div class="btns">'+(recovery?'':'<button class="btn" data-a="close">Abbrechen</button>')+'<button class="btn pri" id="nbtn" data-a="donewpw">Speichern</button></div>');}
async function doAuth(ctx){var em=document.getElementById("aem").value.trim(),pw=document.getElementById("apw").value,err=document.getElementById("aerr"),b=document.getElementById("abtn");AUTHE=em;
if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)){err.textContent="Bitte gib eine gültige E-Mail-Adresse ein.";return;}
if(!pw){err.textContent="Bitte gib ein Passwort ein.";return;}
if(AUTHM==="up"&&pw.length<8){err.textContent="Das Passwort braucht mindestens 8 Zeichen.";return;}
b.disabled=true;b.textContent="Einen Moment …";err.textContent="";
try{if(AUTHM==="up")await signUp(em,pw);else await signIn(em,pw);
var r=await syncAfterLogin();CM.initCache();syncCommunity();
if(ctx==="ob"){if(S.profile.onboarded){finishOb();toast(r==="remote"?"Willkommen zurück! Deine Daten sind da.":"Angemeldet. Deine Daten sind jetzt in deinem Konto gesichert.");}else startIntro("first");}
else{closeSheet();toast(r==="remote"?"Angemeldet. Deine Daten aus dem Konto sind jetzt da.":"Angemeldet. Deine Daten sind jetzt in deinem Konto gesichert.");pushProfile();}
}catch(e){err.textContent=niceError(e);b.disabled=false;b.textContent=AUTHM==="up"?"Konto erstellen":"Anmelden";}}
function finishOb(){var first=!S.profile.onboarded;S.profile.onboarded=true;save();if(first)confetti();var el=document.getElementById("ob");if(el){el.classList.add("out");setTimeout(function(){el.remove();},400);}buildNav();render();pushProfile();}
/* Kurzer Konfetti-Regen, wenn die Einrichtung fertig ist */
function confetti(){if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;var cs=getComputedStyle(document.documentElement),cols=["--apr","--ac","--ok","--gold","--ink"].map(function(v){return cs.getPropertyValue(v).trim()||"#b9552f";});
var c=document.createElement("canvas"),x=c.getContext("2d"),W=innerWidth,Hh=innerHeight,r=Math.min(2,devicePixelRatio||1);c.width=W*r;c.height=Hh*r;c.setAttribute("aria-hidden","true");c.style.cssText="position:fixed;inset:0;width:100%;height:100%;z-index:70;pointer-events:none";document.body.appendChild(c);x.scale(r,r);
var ps=[];for(var i=0;i<150;i++){var a=-Math.PI/2+(Math.random()-.5)*1.7,v=9+Math.random()*10;ps.push({x:W/2,y:Hh*.85,vx:Math.cos(a)*v,vy:Math.sin(a)*v,a:Math.random()*6.3,va:(Math.random()-.5)*.4,w:6+Math.random()*6,h:4+Math.random()*4,c:cols[i%cols.length]});}
var t0=performance.now();(function f(t){var k=(t-t0)/1800;x.clearRect(0,0,W,Hh);ps.forEach(function(p){p.vy+=.3;p.vx*=.99;p.x+=p.vx;p.y+=p.vy;p.a+=p.va;x.save();x.globalAlpha=Math.max(0,1-k*k);x.translate(p.x,p.y);x.rotate(p.a);x.fillStyle=p.c;x.fillRect(-p.w/2,-p.h/2,p.w,p.h);x.restore();});if(k<1)requestAnimationFrame(f);else c.remove();})(t0);}
/* Öffentlichen Namen und (freiwillig) den Vorstreck-Betrag für Freunde in die Datenbank schreiben */
function pushProfile(){if(!currentUser()||!S.profile.first)return;var P=S.profile;
saveProfile(P.first,P.last).then(function(){return CM.setFriendInfo(P.capVis==="friends"?P.cap:0);}).catch(function(e){console.warn("Profil",e);if(e&&e.nameTaken)toast("„"+P.name+"“ gibt es bei Prämio schon. Ergänze deinen Namen unter Konto → Profil und Einstellungen.");});}
/* Name und Alter prüfen (Einrichtung und „Daten ändern“) */
function profErr(f,l,bd){if(!f||!l)return"Bitte Vor- und Nachnamen eintragen.";if(!bd)return"Bitte dein Geburtsdatum eintragen.";var a=age(bd,todayIso);if(a===null||bd>todayIso)return"Bitte ein gültiges Geburtsdatum eintragen.";if(a<18)return"Prämio ist erst ab 18 Jahren. Banken zahlen Neukunden-Prämien fast nur an Volljährige.";return"";}
function nameTakenMsg(f,l){return"„"+esc(f+" "+l)+"“ gibt es bei Prämio schon. Damit dich deine Freunde unterscheiden können, ergänze deinen zweiten Vornamen oder seinen Anfangsbuchstaben, z. B. „"+esc(f)+" J. "+esc(l)+"“.";}
async function doForgot(){var em=document.getElementById("fem").value.trim(),err=document.getElementById("ferr"),b=document.getElementById("fbtn");
if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)){err.textContent="Bitte gib eine gültige E-Mail-Adresse ein.";return;}
b.disabled=true;b.textContent="Wird gesendet …";
try{await resetPassword(em);sheet(H("E-Mail ist unterwegs")+'<p class="note">Falls es für <b>'+esc(em)+'</b> ein Konto gibt, kommt gleich eine E-Mail mit einem Link. Schau auch im Spam-Ordner nach.</p><div class="btns"><button class="btn pri" data-a="close">Okay</button></div>');}
catch(e){err.textContent=niceError(e);b.disabled=false;b.textContent="Link schicken";}}
async function doNewPw(){var pw=document.getElementById("npw").value,err=document.getElementById("nerr"),b=document.getElementById("nbtn");
if(pw.length<8){err.textContent="Das Passwort braucht mindestens 8 Zeichen.";return;}
if(pw!==document.getElementById("npw2").value){err.textContent="Die beiden Passwörter sind nicht gleich. Bitte gib zweimal dasselbe ein.";return;}
b.disabled=true;try{await changePassword(pw);closeSheet();toast("Neues Passwort gespeichert.");}catch(e){err.textContent=niceError(e);b.disabled=false;}}
/* Stand des Abgleichs unter der E-Mail. Wird nach jedem Hochladen aktualisiert, auch wenn das Blatt offen ist. */
var SYNC_ERR=false;
function syncTxt(){var sy=S._sync||{};return !sy.dirty?"Mit deinem Konto abgeglichen":!navigator.onLine?"Offline, wird später abgeglichen":SYNC_ERR?"Abgleich klappt gerade nicht, die App versucht es weiter":"Wird gespeichert …";}
function syncShow(){var e=document.getElementById("synst");if(e)e.textContent=syncTxt();}
function accountHtml(){var cu=currentUser(),h=sec("Konto")+'<div class="grp">';
if(!cu)return h+'<button class="it" data-a="login"><span class="ico ac">'+ic("acc")+'</span><div class="m"><div class="t">Anmelden oder Konto erstellen</div><div class="s">Damit deine Aktionen auf allen Geräten gleich sind</div></div><span class="chev">'+ic("chev",18)+'</span></button></div>';
return h+'<div class="it flat"><span class="ico ac">'+ic("acc")+'</span><div class="m"><div class="t">'+esc(cu.email)+'</div><div class="s" id="synst">'+syncTxt()+'</div></div></div>'+
'<button class="it" data-a="newpw"><span class="ico">'+ic("lock")+'</span><div class="m"><div class="t">Passwort ändern</div></div><span class="chev">'+ic("chev",18)+'</span></button>'+
'<button class="it" data-a="logout" data-confirm="1"><span class="ico">'+ic("arrow")+'</span><div class="m"><div class="t" data-lbl>Abmelden</div><div class="s">Deine Daten bleiben im Konto und verschwinden von diesem Gerät</div></div></button>'+
'<button class="it" data-a="delacc"><span class="ico danger">'+ic("x")+'</span><div class="m"><div class="t danger">Konto löschen</div><div class="s">Löscht dein Konto und alles darin endgültig</div></div></button></div>';}
function backupLocal(why){try{localStorage.setItem(KEY+"-"+why+"-"+Date.now(),JSON.stringify(S));}catch(e){}}
/* Zwei Stände zusammenführen: der aus der Cloud gewinnt, Aktionen, die nur hier existieren, bleiben erhalten */
function mergeRemote(rem){var loc=pickPrivate(S),d=rem.data||{},added=0;applyRemote(rem);
var ids={};S.items.forEach(function(i){ids[i.id]=1;});(loc.items||[]).forEach(function(i){if(!ids[i.id]){S.items.push(i);added++;}});
["wp","pr"].forEach(function(k){var have={};(S[k]||[]).forEach(function(w){have[w.id]=1;});(loc[k]||[]).forEach(function(w){if(!have[w.id]){S[k]=S[k]||[];S[k].push(w);added++;}});});
var hk={};S.profile.history.forEach(function(x){hk[(x.bank||"").toLowerCase()+"|"+x.closed]=1;});((loc.profile||{}).history||[]).forEach(function(x){if(!hk[(x.bank||"").toLowerCase()+"|"+x.closed]){S.profile.history.push(x);added++;}});
if(added){S._sync.dirty=true;writeJSON(KEY,S);schedulePush();}return added;}
function applyRemote(rem){var d=rem.data||{};PRIVATE_KEYS.forEach(function(k){if(d[k]!==undefined)S[k]=d[k];});
S=upgrade(S);
S._sync={uid:currentUser().id,version:rem.version,dirty:false};writeJSON(KEY,S);buildNav();}
async function syncAfterLogin(){var u=currentUser();if(!u)return null;var rem=await pull(),sy=S._sync||{};
if(rem&&rem.data){if(sy.uid===u.id&&sy.version===rem.version){if(sy.dirty)await pushNow();return "same";}
if(sy.uid&&sy.uid!==u.id){backupLocal("anderes-konto");applyRemote(rem);}else{backupLocal("vor-abgleich");mergeRemote(rem);}return "remote";}
S._sync={uid:u.id,version:0,dirty:true};writeJSON(KEY,S);await pushNow();return "local";}
/* CHANGES zählt jede Änderung. Nur wenn sich während des Hochladens nichts geändert hat, gilt der Stand als abgeglichen. */
var PUSH_T=null,PUSH_BUSY=false,CHANGES=0;
function schedulePush(){clearTimeout(PUSH_T);PUSH_T=setTimeout(pushNow,1200);}
async function pushNow(){var u=currentUser();if(!u||!S._sync||S._sync.uid!==u.id||!S._sync.dirty)return;if(PUSH_BUSY){schedulePush();return;}if(!navigator.onLine)return;
var gen=CHANGES;PUSH_BUSY=true;try{var up=JSON.parse(JSON.stringify(pickPrivate(S)));up.pushRem=pushReminders(up.items,iso(new Date()));var r=await push(up,S._sync.version);
if(r.conflict){var rem=await pull();if(rem){backupLocal("konflikt");mergeRemote(rem);if(document.getElementById("ov").classList.contains("hide"))render();toast("Auf einem anderen Gerät wurde inzwischen etwas geändert. Die Stände wurden zusammengeführt.");}}
else if(r.ok){SYNC_ERR=false;S._sync.version=r.version;if(CHANGES===gen)S._sync.dirty=false;else schedulePush();writeJSON(KEY,S);if(tab==="acc"&&document.getElementById("ov").classList.contains("hide"))renderAcc();}}
catch(e){console.warn("Abgleich fehlgeschlagen",e);SYNC_ERR=true;clearTimeout(PUSH_T);PUSH_T=setTimeout(pushNow,30000);}
finally{PUSH_BUSY=false;syncShow();}}
/* Nach Rückkehr in die App: neueren Stand aus der Cloud holen */
async function refreshFromCloud(){var u=currentUser();if(!u||!S._sync||S._sync.dirty||!navigator.onLine)return;
try{var rem=await pull();if(rem&&rem.version!==S._sync.version){applyRemote(rem);if(document.getElementById("ov").classList.contains("hide"))render();}}catch(e){console.warn(e);}}
function wipeLocal(){try{Object.keys(localStorage).forEach(function(k){if(k===KEY||k.indexOf(KEY+"-")===0)localStorage.removeItem(k);});}catch(e){}}
async function doLogout(){try{await pushOff();}catch(e){}try{if(S._sync&&S._sync.dirty)await pushNow();}catch(e){}
if(S._sync&&S._sync.dirty&&!confirm("Ein paar Änderungen konnten noch nicht hochgeladen werden und gehen beim Abmelden verloren. Trotzdem abmelden?"))return;
await signOut().catch(function(){});CM.clearCache();wipeLocal();location.reload();}
/* Konto löschen nur mit Passwort: Es wird bei der Anmeldung nachgeprüft. Wer es vergessen hat, schreibt dem Team. */
function openDelAcc(){var cu=currentUser();if(!cu)return;
var mail="mailto:"+OWNER.email+"?subject="+encodeURIComponent("Prämio: Konto löschen")+"&body="+encodeURIComponent("Hallo Prämio-Team,\n\nich möchte mein Konto löschen, habe aber mein Passwort vergessen.\n\n(Meine E-Mail bei Prämio: "+cu.email+")\n");
sheet(H("Konto löschen")+'<p class="note" style="margin-top:-8px">Dein Konto, deine Aktionen, Freundschaften, Werbelinks und Chat-Beiträge werden endgültig gelöscht. Das lässt sich nicht rückgängig machen.</p><label for="dpw">Dein Passwort zur Bestätigung</label><input id="dpw" type="password" autocomplete="current-password"><p class="note" id="derr" style="color:var(--no)" role="alert"></p><div class="btns"><button class="btn" data-a="close">Abbrechen</button><button class="btn del" data-a="dodelacc">Endgültig löschen</button></div>'+
'<p class="note" style="text-align:center;margin-top:14px">Passwort vergessen? <a class="inl" style="color:var(--mu);text-decoration:underline" href="'+esc(mail)+'">Schreib dem Prämio-Team</a></p>');}
function checkDelAcc(){var cu=currentUser(),i=document.getElementById("dpw"),er=document.getElementById("derr"),b=document.querySelector('#sheet [data-a="dodelacc"]');if(!cu||!i)return;
if(!i.value){er.textContent="Gib dein Passwort ein.";return;}b.disabled=true;er.textContent="";
signIn(cu.email,i.value).then(function(){return doDelete().then(function(){b.disabled=false;});},function(e){b.disabled=false;er.textContent=/invalid|credentials/i.test(e&&e.message||"")?"Das Passwort stimmt nicht.":niceError(e);});}
async function doDelete(){try{await pushSub().then(function(x){if(x)return x.unsubscribe();}).catch(function(){});await deleteAccount();CM.clearCache();wipeLocal();location.reload();}catch(e){toast(niceError(e));}}
/* Community-Daten (Pool, Zinsen, Freunde, Ranking) neu laden. Höchstens einmal pro halbe Minute. */
var COMM_AT=0,COMM_BUSY=false;
async function syncCommunity(force){if(COMM_BUSY||!navigator.onLine)return;if(!force&&Date.now()-COMM_AT<30000)return;COMM_BUSY=true;
try{await CM.refreshAll();COMM_AT=Date.now();catchUpDone();syncPauses();buildNav();if(document.getElementById("ov").classList.contains("hide"))render();setTimeout(function(){if(!wpErinnerung())setTimeout(pushErinnerung,2500);},1200);if(QADM){QADM=false;if(C.admin)openAdmin();}}
catch(e){console.warn("Community",e);}finally{COMM_BUSY=false;}}
function adminDo(fn,msg){fn().then(function(){toast(msg);return CM.loadPublic();}).then(openAdmin).catch(function(e){toast(niceError(e));});}
/* Text teilen (Handy: Teilen-Menü), sonst in die Zwischenablage */
function shareText(t,okMsg){if(navigator.share){navigator.share({text:t}).catch(function(){});return;}
try{navigator.clipboard.writeText(t).then(function(){toast(okMsg);},function(){toast("Kopieren nicht möglich.");});}catch(e){toast("Kopieren nicht möglich.");}}
function openLegal(v){sheet(H(v==="impressum"?"Impressum":"Datenschutz")+'<div class="box legal" style="font-size:14px;line-height:1.55">'+(v==="impressum"?IMPRESSUM:DATENSCHUTZ)+'</div>');}

/* ---------- Stabilität ---------- */
/* Unerwartete Fehler: nicht still kaputtgehen, sondern Bescheid geben */
var ERRN=0;function onErr(m){console.error(m);if(ERRN++<3)toast("Da ist etwas schiefgelaufen. Deine Daten sind gespeichert. Lade die Seite neu, falls etwas hakt.");}
window.addEventListener("error",function(e){onErr(e.error||e.message);});
window.addEventListener("unhandledrejection",function(e){onErr(e.reason);});
/* Neuer Tag, während die App offen ist (als installierte App läuft sie oft tagelang im Hintergrund) */
function refreshDay(){var t=iso(new Date());if(t!==todayIso){todayIso=t;MONTH=t.slice(0,7);if(document.getElementById("ov").classList.contains("hide"))render();}}
document.addEventListener("visibilitychange",function(){if(!document.hidden)refreshDay();});setInterval(refreshDay,60000);
/* Zweiter Tab hat gespeichert: Stand übernehmen statt ihn später zu überschreiben */
window.addEventListener("storage",function(e){if(e.key!==KEY||!e.newValue)return;var st=null;try{st=JSON.parse(e.newValue);}catch(x){}if(validState(st)){S=upgrade(st);buildNav();if(document.getElementById("ov").classList.contains("hide"))render();}});
if(LOAD_WARN)setTimeout(function(){toast(LOAD_WARN);},1500);
CM.initCache();
initAuth(function(ev){if(ev==="SIGNED_OUT"&&S._sync&&S._sync.uid){CM.clearCache();wipeLocal();location.reload();}}).then(function(u){CM.initCache();if(document.getElementById("ov").classList.contains("hide"))render();syncCommunity(true);
if(LINK_ERROR)setTimeout(function(){toast(niceError(LINK_ERROR));},800);
if(RECOVERY||LINK_ERROR)try{history.replaceState(null,"",location.pathname+location.search);}catch(e){}
/* Ohne Konto geht es nicht mehr: Wer die App bisher ohne Konto genutzt hat, meldet sich an, die Daten werden übernommen */
if(!u&&S.profile.onboarded&&!RECOVERY){var obE=document.getElementById("ob");if(obE&&obE.classList.contains("hide")){OB=0;OBD={};obE.classList.remove("hide");bindSwipe(obE);renderOb();}}
if(u)return syncAfterLogin().then(function(r){
/* Neues Gerät über den Mail-Link: Einrichtung überspringen, wenn das Konto schon ein Profil hat */
if(S.profile.onboarded&&document.getElementById("ob")&&!document.getElementById("ob").classList.contains("hide"))finishOb();
if(RECOVERY)openNewPw(true);
else if(r==="remote"&&document.getElementById("ov").classList.contains("hide"))render();});}).catch(function(e){console.warn("Konto",e);});
window.addEventListener("online",function(){pushNow();syncCommunity(true);syncShow();});window.addEventListener("offline",syncShow);
document.addEventListener("visibilitychange",function(){if(!document.hidden){refreshFromCloud();syncCommunity();}});
/* Zum Aktualisieren nach unten ziehen: oben auf der Seite, wenn kein Blatt offen ist.
   Beim Loslassen kurzes Vibrieren (Android: vibrate; iPhone: Umschalter-Trick, ab iOS 18),
   danach Haken und Hinweis. */
(function(){var el=document.createElement("div");el.id="ptr";el.setAttribute("aria-hidden","true");el.innerHTML='<span>'+ic("reset",20,2)+'</span>';document.body.appendChild(el);
var sp=el.firstChild,y0=null,x0=0,d=0,busy=false,MAX=96,TH=64;
function set(v,back){el.classList.toggle("back",!!back);el.style.opacity=Math.min(1,v/TH);el.style.transform="translate(-50%,"+(v-52)+"px)";sp.style.transform="rotate("+Math.round(v*4)+"deg)";el.classList.toggle("on",v>=TH);}
function blocked(t){return busy||document.documentElement.classList.contains("lock")||window.scrollY>0||!!(t.closest&&t.closest("input,textarea,select,#ob,#intro,#ov"));}
function haptic(){try{if(navigator.vibrate&&navigator.vibrate(12))return;var l=document.createElement("label"),i=document.createElement("input");i.type="checkbox";i.setAttribute("switch","");l.style.display="none";l.appendChild(i);document.body.appendChild(l);l.click();l.remove();}catch(e){}}
async function go(){busy=true;set(TH,true);el.classList.add("spin");
if(!navigator.onLine){toast("Offline. Aktualisieren geht, sobald du wieder online bist.");}
else{try{await Promise.all([pushNow(),refreshFromCloud(),syncCommunity(true)]);}catch(e){console.warn(e);}refreshDay();if(document.getElementById("ov").classList.contains("hide"))render();toast("Aktualisiert");}
el.classList.remove("spin");sp.innerHTML=ic("check",20,2.2);el.classList.add("ok");
setTimeout(function(){set(0,true);setTimeout(function(){el.classList.remove("ok");sp.innerHTML=ic("reset",20,2);busy=false;},260);},500);}
document.addEventListener("touchstart",function(e){if(e.touches.length!==1||blocked(e.target)){y0=null;return;}y0=e.touches[0].clientY;x0=e.touches[0].clientX;d=0;},{passive:true});
document.addEventListener("touchmove",function(e){if(y0===null)return;var dy=e.touches[0].clientY-y0,dx=e.touches[0].clientX-x0;
if(d===0&&(dy<=4||Math.abs(dx)>Math.abs(dy))){if(dy<0||Math.abs(dx)>8)y0=null;return;}
if(window.scrollY>0){y0=null;set(0,true);return;}d=Math.min(MAX,(dy-4)*.5);set(d);if(e.cancelable)e.preventDefault();},{passive:false});
function end(){if(y0===null)return;y0=null;if(d>=TH){haptic();go();}else set(0,true);d=0;}
document.addEventListener("touchend",end);document.addEventListener("touchcancel",function(){y0=null;d=0;set(0,true);});})();

/* Aus einer Benachrichtigung geöffnet: passenden Tab zeigen (?tab=com) */
var QT=(/[?&]tab=(todo|cal|com|acc)\b/.exec(location.search)||[])[1],QADM=/[?&]admin=1\b/.test(location.search);if(QT&&history.replaceState)history.replaceState(null,"",location.pathname+location.hash);
show(QT||"cal");if(S.profile.onboarded)setTimeout(spendeErinnerung,2500);if(!S.profile.onboarded){OB=0;OBD={};var obEl=document.getElementById("ob");obEl.classList.remove("hide");bindSwipe(obEl);renderOb();dock();}
/* Spruch beim Start: erst groß in der Mitte, dann dockt er oben im Kalender an */
function dock(){if(DOCKED)return;DOCKED=true;var sp=document.getElementById("splash"),src=document.getElementById("sq"),dst=document.querySelector("#p-cal .qt");
if(!S.profile.onboarded){if(dst)dst.classList.remove("wait");if(sp)sp.remove();return;}if(!sp)return;if(!dst||tab!=="cal"||matchMedia("(prefers-reduced-motion: reduce)").matches){if(dst)dst.classList.remove("wait");sp.remove();return;}
window.scrollTo(0,0);var a=src.getBoundingClientRect(),b=dst.getBoundingClientRect(),k=Math.min(b.width/a.width,b.height/a.height);
var dx=(b.left+b.width/2)-(a.left+a.width/2),dy=(b.top+b.height/2)-(a.top+a.height/2);
src.style.animation="none";src.style.transition="transform .75s cubic-bezier(.65,0,.25,1)";
requestAnimationFrame(function(){sp.classList.add("go");src.style.transform="translate("+dx+"px,"+dy+"px) scale("+k+")";});
setTimeout(function(){dst.classList.remove("wait");src.style.transition="opacity .25s";src.style.opacity="0";},760);
setTimeout(function(){sp.remove();},1050);}
function ready(){var wait=Math.max(0,1300-(Date.now()-T0));setTimeout(dock,wait);}
if(document.fonts&&document.fonts.ready)Promise.race([document.fonts.ready,new Promise(function(r){setTimeout(r,2500);})]).then(ready);else ready();
/* Knöpfe reagieren auf Berührung: Welle ab der Fingerstelle (bei „Bewegung reduzieren“ aus) */
document.addEventListener("pointerdown",function(e){var b=e.target.closest&&e.target.closest(".btn,.cta,.pill,.ch,.seg button,nav button");if(!b||b.disabled||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
var r=b.getBoundingClientRect(),d=Math.max(r.width,r.height)*2.2,w=document.createElement("span");w.className="rip";w.setAttribute("aria-hidden","true");w.style.width=w.style.height=d+"px";w.style.left=(e.clientX-r.left-d/2)+"px";w.style.top=(e.clientY-r.top-d/2)+"px";
b.appendChild(w);setTimeout(function(){w.remove();},650);},{passive:true});
