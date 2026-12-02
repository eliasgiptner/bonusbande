import { iso, esc, color, imgSrc, fmt, eur, eur2, pct, addM, num, same, safe, dd as daysBetween, age as ageAt } from "./lib/util.js";
import { checkEligibility, ageTxt, schufa } from "./lib/eligibility.js";
import { zinsCalc } from "./lib/zins.js";
import { readJSON, writeJSON, keepBackup, validState, downloadJSON } from "./lib/storage.js";
import { initAuth, currentUser, signUp, signIn, signOut, deleteAccount, saveProfile, pull, push, pickPrivate, PRIVATE_KEYS, niceError } from "./lib/cloud.js";

/* Spruch beim Start */
var QUOTES=["The sky’s the limit.","Geduld ist eine Tugend.","Kleinvieh macht auch Mist.","Wer plant, kassiert.","Small steps, big rewards.","Ordnung ist das halbe Geld.","Jede Frist im Blick.","Stay patient, stay paid.","Langsam, aber sicher zum nächsten Bonus.","Fristen sind auch nur Termine."];
var QUOTE=QUOTES[Math.floor(Math.random()*QUOTES.length)];
document.getElementById("sq").textContent=QUOTE;var T0=Date.now();

/* ---------- Grundlagen ---------- */
var KEY="praemien-planer-v2",OLD="praemien-planer-v1";
var COLORS=["#2f7de1","#e8590c","#2b9348","#9c36b5","#d6336c","#0c8599","#c9a227","#6741d9"];
var STAGES=[
{t:"Eröffnung begonnen",k:"open",h:"Antrag abschließen bis",b:"Konto eröffnet"},
{t:"Bedingungen erfüllen",k:"frist",h:"Bedingungen erfüllen bis",b:"Bedingungen erfüllt"},
{t:"Warten auf Prämie",k:"payout",h:"Prämie erwartet am",b:"Prämie erhalten"},
{t:"Warten bis Kündigung möglich",k:"cancel",h:"Kündigung möglich ab",b:"Konto gekündigt"},
{t:"Erledigt",k:null,h:"",b:""}];
var EV={open:"Eröffnung abschließen",frist:"Bedingungen erfüllen (letzter Tag)",payout:"Prämie wird erwartet",cancel:"Konto kann gekündigt werden"};
/* Ranking-Gewichtung: vorläufig, später feinjustieren */
var W={done:3,helped:2,added:3,donated:0.5,active:1};
var todayIso=iso(new Date()),MONTH=todayIso.slice(0,7);
function dd(x){return daysBetween(x,todayIso);}
function age(b){return ageAt(b,todayIso);}
function when(t){return new Date(t).toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"});}
function monthName(){return new Date().toLocaleDateString("de-DE",{month:"long",year:"numeric"});}

/* ---------- Beispieldaten ---------- */
function sample(){
function mo(n){var o={};if(n)o[MONTH]=n;return o;}
var day=86400000,now=Date.now();
return {v:2,seedV:8,
profile:{onboarded:false,cap:0,capVis:"me",zins:false,zcap:5000,zmon:6,first:"",last:"",name:"",birth:"",photo:"",tax:"",history:[],helped:{},done:{},added:{},donated:{},active:{}},
items:[],
pool:[
{id:"p1",sn:2,su:"Geldeingänge",refLimit:0,bank:"1822direkt",amount:200,cond:"2 Geldeingänge à 700 € aus Lohn oder BAföG",link:"https://www.1822direkt.de",until:"2027-03-31",minAge:18,maxAge:0,lock:12,status:"ok",by:"dev"},
{id:"p2",sn:5,su:"Transaktionen",refLimit:3,bank:"comdirect",amount:250,cond:"5 Transaktionen à 25 € in 3 Monaten",link:"https://www.comdirect.de",until:"2027-02-28",minAge:18,maxAge:0,lock:6,status:"ok",by:"dev"},
{id:"p3",sn:1,su:"Überweisung",refLimit:0,bank:"Consorsbank",amount:100,cond:"700 € Überweisung von einer Fremdbank",link:"https://www.consorsbank.de",until:"",minAge:18,maxAge:0,lock:6,status:"ok",by:"u2"},
{id:"p4",sn:2,su:"Geldeingänge",refLimit:0,bank:"ING",amount:200,cond:"2 Monate Geldeingang",link:"https://www.ing.de",until:"",minAge:18,maxAge:0,lock:12,status:"ok",by:"dev"},
{id:"p5",sn:3,su:"Geldeingänge",refLimit:0,bank:"DKB",amount:150,cond:"3 Monate Geldeingang ab 700 €",link:"https://www.dkb.de",until:"2027-01-31",minAge:18,maxAge:0,lock:12,status:"ok",by:"u1"},
{id:"p6",sn:3,su:"Kartenzahlungen",refLimit:0,bank:"Sparkasse",amount:50,cond:"Junges Girokonto, 3 Kartenzahlungen",link:"",until:"",minAge:18,maxAge:27,lock:0,status:"ok",by:"u5"},
{id:"p8",sn:1,su:"Gehaltseingang",refLimit:3,bank:"Norisbank",amount:100,cond:"Gehaltseingang ab 1.000 €",link:"https://www.norisbank.de",until:"2027-04-30",minAge:18,maxAge:0,lock:24,status:"ok",by:"u4"},
{id:"p9",sn:5,su:"Kartenzahlungen",refLimit:0,bank:"Santander",amount:75,cond:"Kreditkarte 5× in 2 Monaten nutzen",link:"",until:"",minAge:18,maxAge:0,lock:12,status:"ok",by:"u2"},
{id:"p7",sn:3,su:"Gehaltseingänge",refLimit:0,bank:"Commerzbank",amount:100,cond:"3 Monate Gehaltseingang",link:"https://www.commerzbank.de",until:"2027-06-30",minAge:18,maxAge:0,lock:24,status:"review",by:"u3"}],
users:[
{id:"dev",rel:"friend",name:"Elias Hoffmann",dev:true,color:"#1d64d8",helped:{},done:{},added:{},donated:{},active:{},completed:["p1","p2","p4","p5","p8","p9"]},
{id:"u1",rel:"friend",liq:2500,name:"Lena K.",color:"#d6336c",helped:mo(7),done:mo(3),added:mo(1),donated:mo(5),active:mo(12),completed:["p1","p2","p4","p5"]},
{id:"u2",rel:"friend",liq:1000,name:"Murat Y.",color:"#2b9348",helped:mo(4),done:mo(2),added:mo(2),donated:{},active:mo(8),completed:["p1","p3","p8","p9"]},
{id:"u3",rel:"friend",liq:500,name:"Sophie R.",color:"#9c36b5",helped:mo(1),done:mo(1),added:mo(1),donated:mo(10),active:mo(3),completed:["p2","p4","p9"]},
{id:"u4",rel:"friend",name:"Jonas B.",color:"#e8590c",helped:{},done:mo(1),added:mo(1),donated:mo(2),active:mo(2),completed:["p1","p8"]},
{id:"u5",rel:"friend",liq:5000,name:"Anna T.",color:"#0c8599",helped:mo(2),done:{},added:mo(1),donated:{},active:mo(5),completed:["p3","p4","p6"]},
{id:"x1",rel:"none",name:"Max Weber",color:"#475569",helped:{},done:{},added:{},donated:{},active:{},completed:["p1","p4"]},
{id:"x2",rel:"none",name:"Laura Schmidt",color:"#0891b2",helped:{},done:{},added:{},donated:{},active:{},completed:["p2"]},
{id:"x3",rel:"none",name:"Tim Becker",color:"#65a30d",helped:{},done:{},added:{},donated:{},active:{},completed:[]},
{id:"x4",rel:"incoming",name:"Paul Richter",color:"#b45309",helped:{},done:{},added:{},donated:{},active:{},completed:["p5"]},
{id:"x5",rel:"none",name:"Sarah Klein",color:"#be185d",helped:{},done:{},added:{},donated:{},active:{},completed:["p1"]}],
refs:[
{id:"r1",offer:"p1",user:"dev",code:"ELIAS-1822",count:5,started:0,t:1},{id:"r2",offer:"p1",user:"u1",code:"LENA-1822",count:6,started:0,t:2},
{id:"r3",offer:"p1",user:"u2",code:"MURAT22",count:2,started:0,t:3},{id:"r4",offer:"p1",user:"u4",code:"JONAS1822",count:0,started:0,t:4},
{id:"r5",offer:"p2",user:"dev",code:"ELIAS-CD",count:3,started:1,t:5},{id:"r6",offer:"p2",user:"u1",code:"LENA-CD",count:2,started:3,t:6},
{id:"r7",offer:"p2",user:"u3",code:"SOPHIE-CD",count:0,started:0,t:7},{id:"r8",offer:"p3",user:"u2",code:"MURAT-CB",count:1,started:0,t:8},
{id:"r9",offer:"p3",user:"u5",code:"ANNA-CB",count:0,started:0,t:9},{id:"r10",offer:"p4",user:"dev",code:"ELIAS-ING",count:2,started:0,t:10},
{id:"r11",offer:"p4",user:"u1",code:"LENA-ING",count:1,started:0,t:11},{id:"r12",offer:"p4",user:"u3",code:"SOPHIE-ING",count:3,started:0,t:12},
{id:"r13",offer:"p4",user:"u5",code:"ANNA-ING",count:0,started:0,t:13},
{id:"r14",offer:"p5",user:"dev",code:"ELIAS-DKB",count:0,started:0,t:14},{id:"r15",offer:"p5",user:"u1",code:"LENA-DKB",count:0,started:0,t:15},
{id:"r16",offer:"p6",user:"u5",code:"ANNA-SPK",count:0,started:0,t:16},{id:"r17",offer:"p8",user:"dev",code:"ELIAS-NORIS",count:0,started:0,t:17},
{id:"r18",offer:"p8",user:"u2",code:"MURAT-NORIS",count:0,started:3,t:18},{id:"r19",offer:"p8",user:"u4",code:"JONAS-NORIS",count:0,started:2,t:19},
{id:"r20",offer:"p9",user:"dev",code:"ELIAS-SAN",count:0,started:0,t:20},{id:"r21",offer:"p9",user:"u3",code:"SOPHIE-SAN",count:0,started:0,t:21},
{id:"r22",offer:"p9",user:"u2",code:"MURAT-SAN",count:0,started:0,t:22},{id:"r23",offer:"p1",user:"x1",code:"MAX-1822",count:0,started:0,t:23}],
chats:{
p1:[{u:"u5",x:"Zählt eine Überweisung von meinem eigenen Tagesgeldkonto als Geldeingang?",t:now-3*day},
{u:"u1",x:"Bei mir hat nur der echte Lohneingang gezählt. Ich würde es nicht riskieren.",t:now-3*day+3600000},
{u:"u2",x:"Kann ich bestätigen, die Umbuchung vom eigenen Konto wurde bei mir nicht anerkannt.",t:now-2*day}],
p4:[{u:"u3",x:"Tipp: Den Geldeingang am Monatsanfang machen, dann zählt er sicher für den Monat.",t:now-5*day}]},
tg:[
{id:"t1",bank:"Consorsbank",r:3.0,n:6,r2:1.0,max:100000},
{id:"t2",bank:"Santander",r:2.9,n:3,r2:0.75,max:50000},
{id:"t3",bank:"1822direkt",r:2.8,n:4,r2:0.75,max:100000},
{id:"t4",bank:"comdirect",r:2.75,n:6,r2:0.5,max:50000},
{id:"t5",bank:"DKB",r:2.6,n:6,r2:1.25,max:100000},
{id:"t6",bank:"ING",r:2.5,n:4,r2:0.75,max:250000},
{id:"t7",bank:"Renault Bank",r:2.4,n:0,r2:2.4,max:0},
{id:"t8",bank:"Norisbank",r:2.2,n:3,r2:0.5,max:100000},
{id:"t9",bank:"Trade Republic",r:2.0,n:0,r2:2.0,max:50000}],
pub:{p1:[{u:"x5",x:"Weiß jemand, ob BAföG-Eingänge als Geldeingang zählen?",t:now-4*day},{u:"x1",x:"Bei mir hat BAföG gezählt, kam als normale Gutschrift.",t:now-4*day+7200000}],p2:[{u:"x2",x:"Zählen Apple-Pay-Zahlungen als Transaktion?",t:now-day}]},
adminMsgs:[],motm:{},used:{},known:{}};}

var LOAD_WARN="";var S=load();
function load(){
var raw=null;try{raw=localStorage.getItem(KEY);}catch(e){}
if(raw){var st=null;try{st=JSON.parse(raw);}catch(e){}
if(validState(st)){keepBackup(KEY);return upgrade(st);}
/* Kaputter Stand: nicht überschreiben, sondern beiseitelegen, damit nichts verloren geht */
try{localStorage.setItem(KEY+"-kaputt-"+Date.now(),raw);}catch(e){}LOAD_WARN="Deine gespeicherten Daten waren beschädigt. Eine Kopie liegt sicher, die App startet neu.";}
var s=sample();
var o=readJSON(OLD);if(o){s.profile.name=o.name||"";
s.items=(o.items||[]).map(function(i){if(!i.poolId){var p=s.pool.filter(function(x){return same(x.bank,i.bank);})[0];if(p)i.poolId=p.id;}return i;});}
return s;}
/* Ältere gespeicherte Stände auf die neuen Felder bringen, ohne Eingaben zu verlieren */
function upgrade(s){if((s.seedV||0)>=8)return s;var smp=sample();
s.pool=s.pool||[];s.refs=s.refs||[];s.users=s.users||[];s.items=s.items||[];
smp.pool.forEach(function(o){var x=s.pool.filter(function(y){return y.id===o.id;})[0];if(!x)return;if(!x.sn){x.sn=o.sn;x.su=o.su;}if(x.refLimit==null)x.refLimit=o.refLimit;});
s.pool.forEach(function(x){if(x.refLimit==null)x.refLimit=0;});
smp.refs.forEach(function(r){var x=s.refs.filter(function(y){return y.id===r.id;})[0];if(!x)s.refs.push(r);else if(x.started==null)x.started=r.started;});
s.refs.forEach(function(x){if(x.started==null)x.started=0;});
smp.users.forEach(function(u){var x=s.users.filter(function(y){return y.id===u.id;})[0];if(!x)return;x.completed=u.completed;["added","donated","active"].forEach(function(k){if(!x[k])x[k]=u[k];});});
s.items.forEach(function(i){var o=smp.pool.filter(function(x){return x.id===i.poolId;})[0];if(o&&!i.sn){i.sn=o.sn;i.su=o.su;i.sd=i.stage>=2?o.sn:0;}});
var P=s.profile=s.profile||{};["helped","done","added","donated","active"].forEach(function(k){P[k]=P[k]||{};});P.history=P.history||[];
s.known=s.known||{};smp.users.forEach(function(u){s.users.forEach(function(x){if(x.id===u.id&&x.liq==null&&u.liq!=null)x.liq=u.liq;});});s.adminMsgs=s.adminMsgs||[];s.motm=s.motm||{};s.used=s.used||{};s.chats=s.chats||{};s.pub=s.pub||smp.pub;
smp.users.forEach(function(u){var x=s.users.filter(function(y){return y.id===u.id;})[0];if(!x)s.users.push(u);else if(!x.rel)x.rel=u.rel;});
if(P.name&&!P.first){var nn=P.name.trim().split(/\s+/);P.first=nn.shift()||"";P.last=nn.join(" ");}
s.tg=s.tg||smp.tg;if(P.cap==null){P.cap=Number(P.liq)||0;P.capVis=P.liq?"friends":"me";}if(P.zins==null)P.zins=false;P.zcap=P.zcap||P.cap||5000;P.zmon=P.zmon||6;if(!P.first)P.onboarded=false;
s.seedV=8;return s;}
function save(){var cu=currentUser();if(cu){if(!S._sync||S._sync.uid!==cu.id)S._sync={uid:cu.id,version:0};S._sync.dirty=true;CHANGES++;schedulePush();}if(!writeJSON(KEY,S)&&!save.warned){save.warned=true;toast("Speichern fehlgeschlagen. Ist der Speicher voll oder ein privates Fenster aktiv?");}}
function bump(k,n){var P=S.profile;P[k]=P[k]||{};P[k][MONTH]=(P[k][MONTH]||0)+(n||1);}

/* ---------- Nutzer, Ranking, Werbelinks ---------- */
function me(){var P=S.profile;return{id:"me",name:P.name||"Du",photo:P.photo,color:"#1d64d8",helped:P.helped,done:P.done,added:P.added,donated:P.donated,active:P.active,
completed:S.items.filter(function(i){return i.poolId&&i.stage>=3;}).map(function(i){return i.poolId;})};}
function isFriend(id){var u=S.users.filter(function(x){return x.id===id;})[0];return !!u&&u.rel==="friend";}
function allUsers(){return S.users.concat([me()]);}
function users(){return S.users.filter(function(u){return u.rel==="friend";}).concat([me()]);}
function hasRefs(oid){var pl=pickList(oid);return !!(pl.dev||pl.rest.length);}
function user(id){return allUsers().filter(function(u){return u.id===id;})[0]||{id:id,name:"Unbekannt"};}
function offer(id){return S.pool.filter(function(o){return o.id===id;})[0];}
function hv(u,k){return ((u&&u[k])||{})[MONTH]||0;}
function score(u){var s=0;for(var k in W)s+=W[k]*hv(u,k);return Math.round(s);}
function ranking(){return users().filter(function(u){return !u.dev;}).sort(function(a,b){return score(b)-score(a)||refTotal(a.id)-refTotal(b.id)||(a.name<b.name?-1:1);});}
function rankPos(id){var r=ranking();for(var i=0;i<r.length;i++)if(r[i].id===id)return i+1;return 0;}
function refTotal(uid){return S.refs.reduce(function(n,r){return n+(r.user===uid?r.count:0);},0);}
function refById(id){return S.refs.filter(function(r){return r.id===id;})[0];}
function refFree(r){var o=offer(r.offer)||{};return !o.refLimit||(r.started||0)<o.refLimit;}
function motm(){var c=S.motm[MONTH];if(c)return{u:user(c),conf:true};var r=ranking()[0];return r&&score(r)>0?{u:r,conf:false}:null;}
/* Werbelinks für die Auswahl: Entwickler oben, dann nach Ranking. Volle Links (Limit erreicht) fallen raus. */
function pickList(oid){var list=S.refs.filter(function(r){return r.offer===oid&&r.user!=="me"&&isFriend(r.user)&&refFree(r);});
var dev=list.filter(function(r){return r.user==="dev";})[0]||null;
var rest=list.filter(function(r){return r!==dev;}).sort(function(a,b){return rankPos(a.user)-rankPos(b.user);});
return{dev:dev,rest:rest,full:S.refs.filter(function(r){return r.offer===oid&&r.user!=="me"&&isFriend(r.user)&&!refFree(r);}).length};}
function helpers(oid,all){return (all?allUsers():users()).filter(function(u){return (u.completed||[]).indexOf(oid)>=0;});}
function av(u,s){s=s||36;var st="width:"+s+"px;height:"+s+"px;font-size:"+Math.round(s*.42)+"px";
var ph=imgSrc(u.photo);if(ph)return'<img class="av" src="'+esc(ph)+'" alt="" style="'+st+'">';
return'<span class="av" style="'+st+';background:'+color(u.color)+'">'+esc((String(u.name||"?").trim().charAt(0)||"?").toUpperCase())+'</span>';}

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
trend:'<path d="M4 17l5-5 3.5 3.5L20 8"/><path d="M15 8h5v5"/>',
lock:'<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
reset:'<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4"/>'};
function ic(n,s,w){s=s||20;return'<svg class="i" width="'+s+'" height="'+s+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(w||1.8)+'" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+I[n]+'</svg>';}
function mono(name,c,s){s=s||42;return'<span class="mono" style="width:'+s+'px;height:'+s+'px;background:'+color(c)+'">'+esc(String(name||"?").trim().charAt(0).toUpperCase())+'</span>';}
function badge(c){return c.ok?(c.warn?'<span class="bdg wa"><i></i>Profil ergänzen</span>':'<span class="bdg ok"><i></i>Berechtigt</span>'):'<span class="bdg no"><i></i>Nicht berechtigt</span>';}
function sec(t,r){return'<div class="sec"><span>'+t+'</span>'+(r!=null?'<span>'+r+'</span>':'')+'</div>';}
function dueTxt(d){return d<0?(d===-1?'seit gestern überfällig':'seit '+(-d)+' Tagen überfällig'):d===0?'heute':d===1?'morgen':'in '+d+' Tagen';}
function dueCls(d){return d<0?'no':d<=3?'wa':'mu';}
function gcal(a,k){var d0=a[k].replace(/-/g,""),d1=iso(new Date(new Date(a[k]+"T00:00:00").getTime()+864e5+36e5)).replace(/-/g,"");
return"https://calendar.google.com/calendar/render?action=TEMPLATE&text="+encodeURIComponent(a.bank+": "+EV[k])+"&dates="+d0+"/"+d1+"&details="+encodeURIComponent((a.cond||"")+"\nAus Prämio");}
function remLink(a,k){return'<a class="rem" href="'+esc(gcal(a,k))+'" target="_blank" rel="noopener" aria-label="In Google Kalender eintragen" title="In Google Kalender eintragen">'+ic("bell",17)+'</a>';}
function breakdown(u,lt){var c=lt?"chip lt":"chip";return'<div class="chips"><span class="'+c+'">'+hv(u,"done")+' geschafft</span><span class="'+c+'">'+hv(u,"helped")+' geholfen</span><span class="'+c+'">'+hv(u,"added")+(hv(u,"added")===1?' Aktion':' Aktionen')+' hinzugefügt</span><span class="'+c+'">'+eur(hv(u,"donated"))+' gespendet</span><span class="'+c+'">'+hv(u,"active")+' aktiv</span></div>';}

var LIQ=[[0,"keine Angabe"],[500,"bis 500 €"],[1000,"bis 1.000 €"],[2500,"bis 2.500 €"],[5000,"mehr als 2.500 €"]];
function liqTxt(v){for(var i=0;i<LIQ.length;i++)if(LIQ[i][0]===Number(v||0))return LIQ[i][1];return"keine Angabe";}
var BST=["Angefragt","Hat zugesagt","Geld erhalten","Zurücküberwiesen"],BCL=["wa","ac","ok","mu"];
function needsMoney(a){return /geldeingang|gehaltseingang|lohn|überweisung|eingang/i.test(a.cond||"");}
function needAmt(a){var m=String(a.cond||"").match(/(\d[\d.]*)\s*€/);return m?Number(m[1].replace(/\./g,"")):0;}
/* ---------- Tab-Leiste ---------- */
function buildNav(){var T=[["cal","cal","Kalender"],["todo","todo","Aktionen"]];if(S.profile.zins)T.push(["zins","trend","Zinsen"]);T.push(["com","com","Community"],["acc","acc","Konto"]);
document.getElementById("nav").innerHTML=T.map(function(t){return'<button data-a="tab" data-v="'+t[0]+'" class="'+(typeof tab!=="undefined"&&tab===t[0]?"on":"")+'">'+ic(t[1],23,1.7)+t[2]+'</button>';}).join("");}
buildNav();

/* ---------- Seite: Aktionen ---------- */
var FOLD={wait:false,done:false};
function itemRow(a){var st=STAGES[a.stage],dt=st.k?a[st.k]:"",sd=a.sd||0,d0=dt?dd(dt):null;
var h='<button class="it" data-a="edit" data-v="'+a.id+'">'+mono(a.bank,a.color)+'<div class="m"><div class="t">'+esc(a.bank)+'</div><div class="s">'+(dt?st.h+' '+fmt(dt):esc(a.cond))+'</div></div><div class="rt"><span class="amt">'+eur(a.amount)+'</span>'+(dt&&a.stage<2?'<span class="due '+dueCls(d0)+'" style="font-size:12px">'+dueTxt(d0)+'</span>':'')+'</div>';
if(a.stage===1&&a.sn)h+='<div class="pg"><div class="pgb"><i style="width:'+Math.min(100,sd/a.sn*100)+'%'+(sd>=a.sn?';background:var(--ok)':'')+'"></i></div><span>'+sd+'/'+a.sn+' '+esc(a.su||'')+'</span></div>';
return h+'</button>';}
function group(list,empty){return'<div class="grp">'+(list.length?list.map(itemRow).join(""):'<div class="muted">'+empty+'</div>')+'</div>';}
function renderTodo(){var by=function(n){return S.items.filter(function(a){return a.stage===n;});};
var h='<div class="addw"><button class="add" data-a="menu" aria-label="Neue Aktion starten oder Prämienaktion melden">'+ic("plus",28,2.2)+'</button></div>';
if(!S.items.length){document.getElementById("p-todo").innerHTML=h+'<p class="note" style="text-align:center;margin-top:24px">Noch keine Aktionen. Tippe auf das Plus, um loszulegen.</p>';return;}
h+=sec("Konto eröffnen",by(0).length)+group(by(0),"Gerade keine Eröffnung offen");
h+=sec("Bedingungen erfüllen",by(1).length)+group(by(1),"Gerade keine Bedingungen offen");
var w2=by(2),w3=by(3),dn=by(4);
h+='<details class="fold" data-fold="wait"'+(FOLD.wait?' open':'')+'><summary class="gl"><span>Warten</span><span class="fr"><span class="cnt2">'+(w2.length+w3.length)+'</span>'+ic("chev",18)+'</span></summary>';
h+=sec("Auf Prämie warten",w2.length)+group(w2,"Keine Prämie ausstehend")+sec("Bis zur Kündigungsmöglichkeit warten",w3.length)+group(w3,"Nichts zu kündigen")+'</details>';
if(dn.length)h+='<details class="fold" data-fold="done"'+(FOLD.done?' open':'')+'><summary class="gl"><span>Erledigt</span><span class="fr"><span class="cnt2">'+dn.length+'</span>'+ic("chev",18)+'</span></summary>'+group(dn,"")+'</details>';
document.getElementById("p-todo").innerHTML=h;}
/* ---------- Seite: Kalender ---------- */
var calM=new Date(),selDay=null;calM.setDate(1);
function events(){var r=[];S.items.forEach(function(a){["open","frist","payout","cancel"].forEach(function(k){if(a[k])r.push({date:a[k],color:a.color,bank:a.bank,label:EV[k],a:a,k:k});});});return r;}
function renderCal(){var ev=events(),mo=calM.getMonth();
var h='<div class="qcard gl"><div class="qt'+(DOCKED?'':' wait')+'">'+esc(QUOTE)+'</div></div><div class="mh"><button class="nb" data-a="cm" data-v="-1" aria-label="Vorheriger Monat">'+ic("back",18)+'</button><b>'+calM.toLocaleDateString("de-DE",{month:"long",year:"numeric"})+'</b><button class="nb" data-a="cm" data-v="1" aria-label="Nächster Monat">'+ic("chev",18)+'</button></div><div class="cal"><div class="grid">';
["Mo","Di","Mi","Do","Fr","Sa","So"].forEach(function(w){h+='<div class="wd">'+w+'</div>';});
var start=(calM.getDay()+6)%7,first=new Date(calM.getFullYear(),mo,1-start);
for(var i=0;i<42;i++){var d=new Date(first.getFullYear(),first.getMonth(),first.getDate()+i),di=iso(d);
if(i>=35&&d.getMonth()!==mo)break;
var dots=ev.filter(function(e){return e.date===di;}).slice(0,4).map(function(e){return'<i style="background:'+color(e.color)+'"></i>';}).join("");
h+='<button class="day'+(d.getMonth()!==mo?' out':'')+(di===todayIso?' today':'')+(di===selDay?' sel':'')+'" data-a="day" data-v="'+di+'"><span>'+d.getDate()+'</span><span class="dots">'+dots+'</span></button>';}
h+='</div></div>';var day=selDay||todayIso,list=ev.filter(function(e){return e.date===day;});
h+='<div class="grp" style="margin-top:14px">';if(!list.length)h+='<div class="muted">An diesem Tag ist nichts zu tun</div>';
list.forEach(function(e){h+='<button class="it" data-a="edit" data-v="'+e.a.id+'">'+mono(e.bank,e.color,36)+'<div class="m"><div class="t">'+esc(e.bank)+'</div><div class="s">'+e.label+'</div></div>'+remLink(e.a,e.k)+'</button>';});
h+='</div>';var td=todos();
h+='<button class="cta" data-a="deck"'+(td.length?'':' disabled')+'>'+ic("arrow",19)+'Weitermachen'+(td.length?' <span class="tg ac" style="margin-left:2px">'+td.length+'</span>':'')+'</button>';
document.getElementById("p-cal").innerHTML=h;}

/* Was man jetzt tun kann: als Karteikarten zum Durchblättern */
function todos(){var r=[];S.items.forEach(function(a){var t=null,d=null,x="";
if(a.stage===0){t="Konto-Eröffnung abschließen";d=a.open;x=a.ref&&refById(a.ref)?"Über "+user(refById(a.ref).user).name+" eröffnen":"";}
else if(a.stage===1){t="Bedingungen erfüllen";d=a.frist;}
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
if(a.stage===1&&a.sn)h+='<div class="pg" style="margin:0"><div class="pgb"><i style="width:'+Math.min(100,sd/a.sn*100)+'%"></i></div><span>'+sd+'/'+a.sn+' '+esc(a.su||'')+'</span></div>';
if(x.x)h+='<div class="s" style="color:var(--ac)">'+esc(x.x)+'</div>';
h+='<div class="kf">Details öffnen '+ic("chev",16)+'</div></button>';});
h+='</div><div class="dnav"><button class="nb" data-a="dmove" data-v="-1" aria-label="Vorherige Karte">'+ic("back",18)+'</button><span id="dcnt" class="s">1 von '+td.length+'</span><button class="nb" data-a="dmove" data-v="1" aria-label="Nächste Karte">'+ic("chev",18)+'</button></div>';
sheet(h);var dk=document.getElementById("deck");dk.addEventListener("scroll",function(){var c=document.getElementById("dcnt");if(c)c.textContent=(deckIdx()+1)+" von "+td.length;},{passive:true});}
function deckIdx(){var dk=document.getElementById("deck");if(!dk||!dk.children.length)return 0;var w=dk.children[0].getBoundingClientRect().width+12;return Math.max(0,Math.min(dk.children.length-1,Math.round(dk.scrollLeft/w)));}
/* ---------- Seite: Zinshopping ---------- */
/* Zinsen in m Monaten: Neukundenzins bis max-Betrag für n Monate, sonst Grundzins */
function zinsRows(){var P=S.profile,cap=Number(P.zcap)||0,m=Number(P.zmon)||6;
return (S.tg||[]).map(function(t){var o=S.pool.filter(function(x){return x.status==="ok"&&same(x.bank,t.bank);})[0],run=S.items.filter(function(a){return same(a.bank,t.bank)&&a.stage<4;})[0],
started=o&&S.items.some(function(a){return a.poolId===o.id;}),c=o&&!started?check(o):null,prem=c&&c.ok?Number(o.amount)||0:0,z=zinsCalc(t,cap,m);
return{t:t,o:o,run:run,prem:prem,z:z,tot:z+prem};});}
function countUp(el,to,dur){if(!el)return;if(matchMedia("(prefers-reduced-motion: reduce)").matches){el.textContent=eur2(to);return;}var t0=performance.now();(function f(now){var k=Math.min(1,(now-t0)/dur),e=1-Math.pow(1-k,3);el.textContent=eur2(to*e);if(k<1)requestAnimationFrame(f);})(t0);}
function renderZins(){var P=S.profile;
var h='<h1>Zinshopping</h1><div class="box zcal"><div class="row" style="gap:10px"><div><label for="zc" style="margin-top:0">Verschiebbares Kapital</label><input id="zc" type="number" inputmode="decimal" value="'+esc(P.zcap||"")+'" placeholder="5000"></div><div style="flex:.8"><label for="zm" style="margin-top:0">Zeitraum</label><select id="zm">'+[3,6,9,12].map(function(m){return'<option value="'+m+'"'+(Number(P.zmon)===m?' selected':'')+'>'+m+' Monate</option>';}).join("")+'</select></div></div><div id="zhead"></div></div><div id="zr"></div>';
document.getElementById("p-zins").innerHTML=h;zinsResults(true);}
function zinsResults(anim){var P=S.profile,cap=Number(P.zcap)||0,m=Number(P.zmon)||6,rows=zinsRows(),best=rows.slice().sort(function(a,b){return b.tot-a.tot;}),byZ=rows.slice().sort(function(a,b){return b.z-a.z;}),mx=byZ.length?byZ[0].z||1:1;
var b0=best[0];document.getElementById("zhead").innerHTML=b0?'<div class="zbig"><div class="lab">Bestes Gesamtangebot für dich</div><div class="zv" id="zv">'+eur2(anim?0:b0.tot)+'</div><div class="s">'+esc(b0.t.bank)+' · '+(b0.prem?eur(b0.prem)+' Prämie + ':'')+eur2(b0.z)+' Zinsen in '+m+' Monaten</div></div>':'';
if(anim&&b0)countUp(document.getElementById("zv"),b0.tot,900);
var h=sec("Beste Gesamtangebote","Prämie + Zinsen")+'<div class="grp">';
best.slice(0,5).forEach(function(x,i){h+='<button class="it" data-a="tgopen" data-v="'+x.t.id+'"><span style="width:16px;color:var(--mu);font-weight:600">'+(i+1)+'</span>'+mono(x.t.bank,COLORS[i%COLORS.length],38)+'<div class="m"><div class="t">'+esc(x.t.bank)+(x.run?'<span class="tg ac">Aktion läuft</span>':x.prem?'<span class="tg ac">+ Prämie</span>':'')+'</div><div class="s">'+(x.prem?eur(x.prem)+' Prämie + ':'')+eur2(x.z)+' Zinsen</div></div><span class="amt" style="color:var(--ok)">+'+eur2(x.tot)+'</span></button>';});
h+='</div>'+sec("Tagesgeld im Vergleich",m+" Monate · "+eur(cap))+'<div class="grp">';
byZ.forEach(function(x){h+='<button class="it" data-a="tgopen" data-v="'+x.t.id+'">'+mono(x.t.bank,"#64748b",36)+'<div class="m"><div class="t">'+esc(x.t.bank)+'</div><div class="s">'+pct(x.t.r)+(x.t.n?' für '+x.t.n+' Mon., danach '+pct(x.t.r2):' ohne Befristung')+'</div><div class="zb"><i style="width:'+(x.z/mx*100).toFixed(1)+'%"></i></div></div><span class="amt">'+eur2(x.z)+'</span></button>';});
h+='</div><div class="box zinfo"><div class="zi">'+ic("lock",18)+'<span>Einlagen sind in der EU pro Bank und Person bis 100.000 € gesetzlich abgesichert.</span></div><div class="zi">'+ic("doc",18)+'<span>Zinsen sind Kapitalerträge. Bis 1.000 € im Jahr bleiben sie mit Freistellungsauftrag steuerfrei.</span></div><div class="zi">'+ic("alert",18)+'<span>Beispieldaten. Zinsen können sich jederzeit ändern, Neukundenzinsen gelten oft nur bis zu einem Höchstbetrag.</span></div></div>';
document.getElementById("zr").innerHTML=h;}
function openTg(id){var t=(S.tg||[]).filter(function(x){return x.id===id;})[0];if(!t)return;var P=S.profile,cap=Number(P.zcap)||0,x=zinsRows().filter(function(r){return r.t.id===id;})[0];
var h='<div style="display:flex;align-items:center;gap:14px;margin:10px 4px 16px">'+mono(t.bank,"#64748b",52)+'<div><div style="font-size:24px;font-weight:700;letter-spacing:-.02em">'+esc(t.bank)+'</div><div class="s">Tagesgeld · Beispieldaten</div></div></div>';
h+='<div class="grp"><div class="kv"><span>Neukundenzins</span><span>'+pct(t.r)+(t.n?' für '+t.n+' Monate':' ohne Befristung')+'</span></div><div class="kv"><span>Danach</span><span>'+pct(t.r2)+'</span></div><div class="kv"><span>Höchstbetrag</span><span>'+(t.max?eur(t.max):'kein Limit')+'</span></div></div>';
h+=sec("Was du mit "+eur(cap)+" bekommst")+'<div class="grp">'+[3,6,9,12].map(function(m){return'<div class="kv"><span>'+m+' Monate</span><span>'+eur2(zinsCalc(t,cap,m))+'</span></div>';}).join("")+'</div>';
if(x&&x.run)h+='<p class="note">Du hast bei '+esc(t.bank)+' schon eine laufende Prämienaktion. Das Tagesgeld kannst du oft direkt im selben Konto eröffnen.</p>';
var btns='<button class="btn" data-a="close">Schließen</button>';if(x&&x.prem)btns+='<button class="btn pri" data-a="offer" data-v="'+x.o.id+'">Prämie ansehen</button>';
h+='<div class="btns">'+btns+'</div>';sheet(h);}
/* ---------- Seite: Community (Ranking + Hilfe) ---------- */
var comSeg="rank";
function renderCom(){var h='<h1>Community</h1><div class="seg"><button data-a="cseg" data-v="rank" class="'+(comSeg==="rank"?"on":"")+'">'+ic("rank",17)+'Ranking</button><button data-a="cseg" data-v="help" class="'+(comSeg==="help"?"on":"")+'">'+ic("help",17)+'Hilfe</button></div>';
h+=comSeg==="rank"?rankHtml():helpHtml();document.getElementById("p-com").innerHTML=h;}
function rankHtml(){var m=motm(),r=ranking(),h='';
function nm(u){return esc(u.id==="me"?"Du":u.name);}
if(m){var u=m.u;h+='<div class="hero"><div class="hl">'+ic("trophy",18)+'Prämien-Absahner des Monats</div><div class="who">'+av(u,60)+'<div><div class="hn">'+nm(u)+'</div><div class="hm">Unter deinen Freunden · '+monthName()+'</div></div><div class="pts"><b>'+score(u)+'</b><span>Punkte</span></div></div></div>';}
var rest=r.filter(function(u){return !m||u.id!==m.u.id;}),pod=[],tail=rest;
if(pod.length){h+='<div class="pods">';pod.forEach(function(u){h+='<div class="pod"><div class="pn">'+av(u,34)+'<span class="rk">Platz '+rankPos(u.id)+'</span></div><div class="t">'+nm(u)+'</div><div class="s">'+score(u)+' Punkte</div></div>';});h+='</div>';}
if(tail.length){h+=sec("Weitere Plätze")+'<div class="grp">';
tail.forEach(function(u){h+='<div class="it flat"><span style="width:18px;color:var(--mu);font-weight:600">'+rankPos(u.id)+'</span>'+av(u,36)+'<div class="m"><div class="t">'+nm(u)+'</div></div><span class="amt">'+score(u)+' P.</span></div>';});h+='</div>';}
h+='<p class="note" style="margin-top:16px">Das Ranking zeigt dich und die Leute, denen du folgst. Es bestimmt die Reihenfolge in der Werbelink-Liste: Wer weiter oben steht, wird bei neuen Aktionen eher als Werber vorgeschlagen. So lohnt es sich, die Community am Leben zu halten, und es bleibt fair für alle.</p>';
return h;}
function helpHtml(){return'<div class="grp"><button class="it" data-a="helplist" data-v="f"><span class="ico ac">'+ic("com")+'</span><div class="m"><div class="t">Freundeskreis fragen</div><div class="s">Nur Leute, denen du folgst, sehen deine Frage</div></div><span class="chev">'+ic("chev",18)+'</span></button>'+
'<button class="it" data-a="helplist" data-v="p"><span class="ico">'+ic("chat")+'</span><div class="m"><div class="t">Öffentlich fragen</div><div class="s">Alle Nutzer sehen die Frage, von ihnen nur den Namen</div></div><span class="chev">'+ic("chev",18)+'</span></button>'+
'<button class="it" data-a="contact" data-v=""><span class="ico">'+ic("mail")+'</span><div class="m"><div class="t">Admin schreiben</div><div class="s">Fehler melden, Fragen zur App, Feedback</div></div><span class="chev">'+ic("chev",18)+'</span></button></div>'+
'<p class="note">Prototyp: Freunde und Chats sind Beispieldaten und liegen nur auf deinem Gerät.</p>';}
var SCOPE="f";function chatStore(){return SCOPE==="p"?(S.pub=S.pub||{}):S.chats;}
function openHelpList(v){if(v)SCOPE=v;var st=chatStore(),h=H(SCOPE==="p"?"Öffentlich fragen":"Freundeskreis fragen")+'<p class="note" style="margin-top:-8px">Wähl die Aktion, zu der du eine Frage hast.</p><div class="grp">';
S.pool.filter(function(o){return o.status==="ok";}).forEach(function(o){var hp=helpers(o.id,SCOPE==="p").filter(function(u){return u.id!=="me";}).length,ms=(st[o.id]||[]).length;
h+='<button class="it" data-a="com" data-v="'+o.id+'">'+mono(o.bank,COLORS[S.pool.indexOf(o)%COLORS.length])+'<div class="m"><div class="t">'+esc(o.bank)+'</div><div class="s">'+hp+(SCOPE==="p"?' haben sie geschafft':' Freunde haben sie geschafft')+' · '+ms+(ms===1?' Beitrag':' Beiträge')+'</div></div><span class="chev">'+ic("chev",18)+'</span></button>';});
h+='</div><div class="btns"><button class="btn" data-a="close">Schließen</button></div>';sheet(h);}
function openWho(id){var u=user(id);sheet('<div style="text-align:center;padding:6px 0 12px">'+av(u,72)+'<h1 style="margin:12px 0 2px">'+esc(u.id==="me"?"Du":u.name)+'</h1><div class="s">Platz '+rankPos(id)+' · '+score(u)+' Punkte · '+refTotal(id)+'× geworben</div></div><div class="box">'+breakdown(u,true)+'</div><div class="btns"><button class="btn" data-a="close">Schließen</button></div>');}

/* ---------- Seite: Konto ---------- */
function renderAcc(){var P=S.profile,a=age(P.birth),got=0,open=0;
var Y=todayIso.slice(0,4),later={};S.items.forEach(function(x){var v=Number(x.amount)||0;
if(x.stage>=3){if((x.recv||todayIso).slice(0,4)===Y)got+=v;}else{var py=(x.payout||todayIso).slice(0,4);if(py===Y)open+=v;else if(py>Y)later[py]=(later[py]||0)+v;}});
var taxT={yes:"Einkommen über Grundfreibetrag",no:"Einkommen unter Grundfreibetrag","":"Einkommen nicht angegeben"}[P.tax||""];
var h='<div class="prof"><div class="pw">'+av(me(),96)+'<label class="camb" title="Profilbild wählen" aria-label="Profilbild wählen">'+ic("cam",16,2)+'<input type="file" id="photo" accept="image/*" hidden></label></div><div class="pn">'+esc(P.name||"Dein Profil")+'</div>';
h+='<div class="pi">'+(a!==null?a+' Jahre · geb. '+fmt(P.birth):'Geburtsdatum fehlt')+'</div><div class="pi">'+taxT+'</div><div class="pi2">'+(P.cap?'Kapital '+eur(P.cap)+(P.capVis==='friends'?' · für Freunde sichtbar':' · nur für dich')+'<br>':'')+'Platz '+rankPos("me")+' im Ranking'+''+'</div>';
if(a!==null&&a<18)h+='<div class="pi2" style="color:var(--no)">Bankprämien gibt es meist erst ab 18 Jahren.</div>';
h+='<div class="pbtns"><button class="pill" data-a="profedit">Daten ändern</button></div>'+(P.photo?'<button class="inl" style="margin-top:10px" data-a="rmphoto">Profilbild entfernen</button>':'')+'</div>';
if(P.tax==="no"){h+=sec("Prämien "+Y)+'<div class="box"><div class="bh"><span>Erhalten in '+Y+'</span><b>'+eur(got)+'</b></div><div class="bc" style="margin-top:6px">Erwartet in '+Y+': '+eur(open)+'</div><div class="bc" style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line)">Die 256-€-Grenze ist ausgeblendet, weil dein Einkommen unter dem Grundfreibetrag liegt. Dann fällt keine Einkommensteuer an, auch nicht auf Prämien. Zähl die Prämien aber mit: Bringen sie dich über 12.348 €, wird es wieder relevant.</div></div>';}
else{var G=256,tot=got+open,mx=Math.max(G,tot,1),pc=function(v){return(v/mx*100).toFixed(2)+'%';};
h+=sec("Freigrenze "+Y)+'<div class="box">';
h+='<div class="bw"><div class="bh"><span>Erhalten in '+Y+'</span><b>'+eur(got)+'</b></div><div class="bt"><div class="bs"><i style="width:'+pc(Math.min(got,G))+';background:var(--ac)"></i><i style="width:'+pc(Math.max(got-G,0))+';background:var(--wa)"></i></div><i class="bm" style="left:'+pc(G)+'"></i></div><div class="bc">'+(got<=G?'Noch '+eur(G-got)+' Luft bis zur Freigrenze.':'Freigrenze um '+eur(got-G)+' überschritten.')+'</div></div>';
h+='<div class="bw"><div class="bh"><span>Erhalten + erwartet in '+Y+'</span><b>'+eur(tot)+'</b></div><div class="bt"><div class="bs"><i style="width:'+pc(got)+';background:var(--ac)"></i><i style="width:'+pc(open)+';background:var(--ac);opacity:.35"></i></div><i class="bm" style="left:'+pc(G)+'"></i></div><div class="bc">'+(tot<=G?'Auch mit allen erwarteten Prämien bleibst du unter der Freigrenze.':'Kommen alle erwarteten Prämien, liegst du '+eur(tot-G)+' darüber.')+'</div></div>';
var lk=Object.keys(later).sort();if(lk.length)h+='<div class="bc" style="margin-top:14px">'+lk.map(function(y){return'Für '+y+' erwartet: <b style="color:var(--ink)">'+eur(later[y])+'</b>, zählt zur Freigrenze '+y+'.';}).join('<br>')+'</div>';
h+='<div class="bc" style="margin-top:16px;padding-top:12px;border-top:1px solid var(--line)">Der Strich markiert die Freigrenze von 256 € pro Jahr. Liegst du darüber, ist der ganze Betrag steuerpflichtig, sofern dein Einkommen über dem Grundfreibetrag liegt.</div></div>';}
h+=sec("Deine Banken")+'<div class="grp">';
function st(free,openTxt){if(!free)return['wa','Konto offen',openTxt];return free<=todayIso?['ok','Neukunde','']:['no','Gesperrt','Neukunde ab ca. '+fmt(free)];}
S.items.forEach(function(x){var l=Number(x.lock)||0,ended=x.stage===4||(x.cancel&&x.stage===3&&x.cancel<todayIso),free=ended&&x.cancel?iso(addM(x.cancel,l)):null,b=ended?st(free):['mu','Aktion läuft',''];
h+='<button class="it" data-a="edit" data-v="'+x.id+'">'+mono(x.bank,x.color,36)+'<div class="m"><div class="t">'+esc(x.bank)+'</div><div class="s">'+(ended?(x.cancel?'Gekündigt ab '+fmt(x.cancel):'Kündigungsdatum fehlt')+(b[2]?' · '+b[2]:''):'Über die App · danach '+l+' Monate Sperre')+'</div></div><span class="bdg '+b[0]+'"><i></i>'+b[1]+'</span></button>';});
P.history.forEach(function(x,i){var o=S.pool.filter(function(p){return same(p.bank,x.bank);})[0],l=o?Number(o.lock)||0:12,free=x.closed?iso(addM(x.closed,l)):null,b=st(free);
h+='<div class="it flat">'+mono(x.bank,"#6b7280",36)+'<div class="m"><div class="t">'+esc(x.bank)+'</div><div class="s">'+(x.closed?'Gekündigt am '+fmt(x.closed)+(b[2]?' · '+b[2]:'')+(o?'':' (12 Mon. angenommen)'):'Konto noch offen')+'</div></div><span class="bdg '+b[0]+'"><i></i>'+b[1]+'</span><button class="nb" style="width:32px;height:32px" data-a="hdel" data-v="'+i+'" aria-label="'+esc(x.bank)+' entfernen">'+ic("x",14)+'</button></div>';});
h+='<button class="it" data-a="hnew"><span class="ico ac" style="width:36px;height:36px">'+ic("plus",18,2.2)+'</span><div class="m"><div class="t" style="color:var(--ac)">Bank hinzufügen</div></div></button></div><p class="note">Alle Banken, bei denen du Kunde bist oder warst. Daraus prüft die App, wo du wieder Neukunde bist.</p>';
var mine=S.pool.filter(function(o){return o.by==="me";});
if(mine.length){h+=sec("Meine Einreichungen")+'<div class="grp">';
mine.forEach(function(o){var st={review:['wa','In Prüfung'],ok:['ok','Freigegeben'],rejected:['no','Abgelehnt']}[o.status];h+='<div class="kv"><span>'+esc(o.bank)+' · '+eur(o.amount)+'</span><span class="bdg '+st[0]+'"><i></i>'+st[1]+'</span></div>';});h+='</div>';}
h+=sec("Steuern")+'<div class="box" style="font-size:14px;color:var(--mu)">Prämien zählen meist zu den sonstigen Einkünften. Verdienst du im Jahr insgesamt weniger als den Grundfreibetrag (2026: 12.348 €), fällt keine Einkommensteuer an. Liegt dein Einkommen darüber, ist bei Prämien von mehr als 256 € pro Kalenderjahr der gesamte Betrag zu versteuern (Anlage SO). Das ist keine Steuerberatung.</div>';
var fr=S.users.filter(function(u){return u.rel==="friend";}).length,inc=S.users.filter(function(u){return u.rel==="incoming";}).length;
h+=sec("Freunde")+'<div class="grp"><button class="it" data-a="friends"><span class="ico ac">'+ic("com")+'</span><div class="m"><div class="t">Leute, denen ich folge</div><div class="s">'+fr+(fr===1?' Freund':' Freunde')+(inc?' · <span style="color:var(--ac);font-weight:600">'+inc+(inc===1?' neue Anfrage':' neue Anfragen')+'</span>':'')+'</div></div><span class="chev">'+ic("chev",18)+'</span></button></div>';
h+=accountHtml();
h+=sec("Deine Daten")+'<div class="grp"><button class="it" data-a="export"><span class="ico">'+ic("doc")+'</span><div class="m"><div class="t">Backup herunterladen</div><div class="s">Alle deine Aktionen und Einstellungen als Datei sichern</div></div></button><label class="it" style="margin:0;font-size:inherit;color:inherit;font-weight:inherit"><span class="ico">'+ic("reset")+'</span><div class="m"><div class="t">Backup einspielen</div><div class="s">Ersetzt die Daten auf diesem Gerät</div></div><input type="file" id="import" accept="application/json,.json" hidden></label></div><p class="note">'+(currentUser()?'Deine Daten sind in deinem Konto gesichert. Das Backup ist eine zusätzliche Kopie für dich.':'Ohne Konto liegen deine Daten nur auf diesem Gerät. Mach ab und zu ein Backup oder leg ein Konto an.')+'</p>';
h+=sec("Einstellungen")+'<div class="grp"><button class="it" data-a="zinstoggle"><span class="ico">'+ic("trend")+'</span><div class="m"><div class="t">Zinshopping-Tab</div><div class="s">Tagesgeld-Zinsen vergleichen und mitrechnen</div></div><span class="sw'+(P.zins?" on":"")+'"><i></i></span></button></div>';
h+=sec("Mehr")+'<div class="grp"><button class="it" data-a="admin"><span class="ico">'+ic("shield")+'</span><div class="m"><div class="t">Admin-Bereich</div><div class="s">Einreichungen prüfen, Nachrichten, Absahner bestätigen</div></div><span class="chev">'+ic("chev",18)+'</span></button>';
h+='<button class="it" data-a="reset" data-confirm="1"><span class="ico danger">'+ic("reset")+'</span><div class="m"><div class="t danger" data-lbl>Beispieldaten zurücksetzen</div></div></button></div>';
document.getElementById("p-acc").innerHTML=h;}

var tab="cal",DOCKED=false;
function show(t){if(t==="zins"&&!S.profile.zins)t="cal";tab=t;["todo","cal","zins","com","acc"].forEach(function(x){document.getElementById("p-"+x).classList.toggle("hide",x!==t);});
document.querySelectorAll("nav button").forEach(function(b){b.classList.toggle("on",b.dataset.v===t);});render();window.scrollTo(0,0);}
function render(){({todo:renderTodo,cal:renderCal,zins:renderZins,com:renderCom,acc:renderAcc})[tab]();}

/* ---------- Overlays ---------- */
function sheet(h,keep){var el=document.getElementById("sheet"),ov=document.getElementById("ov"),y=el.scrollTop,was=!ov.classList.contains("hide");el.innerHTML=h;ov.classList.remove("hide");
el.classList.toggle("in",!was);el.scrollTop=keep?y:0;}
var cur=null;
function closeSheet(){document.getElementById("ov").classList.add("hide");cur=null;FROMDECK=false;render();}
function toast(m){var d=document.getElementById("toast");d.textContent=m;d.classList.remove("hide");clearTimeout(toast.t);toast.t=setTimeout(function(){d.classList.add("hide");},2800);}
function fld(l,k,t,ph,v){return'<label>'+l+'</label><input data-f="'+k+'" type="'+t+'" value="'+esc(v==null?"":v)+'"'+(ph?' placeholder="'+esc(ph)+'"':'')+(t==="number"?' inputmode="decimal"':'')+'>';}
function vals(){var v={};document.querySelectorAll("#sheet [data-f]").forEach(function(e){v[e.dataset.f]=e.value;});return v;}
function H(t){return'<h1>'+t+'</h1>';}
function backBtn(a,t,v){return'<button class="back" data-a="'+a+'"'+(v?' data-v="'+esc(v)+'"':'')+'>'+ic("back",20)+t+'</button>';}

function openMenu(){sheet(H("Neu")+'<div class="grp">'+
'<button class="it" data-a="offers"><span class="ico ac">'+ic("arrow")+'</span><div class="m"><div class="t">Neue Aktion starten</div><div class="s">Passende Prämien finden. Deine Berechtigung wird sofort geprüft.</div></div><span class="chev">'+ic("chev",18)+'</span></button>'+
'<button class="it" data-a="submit"><span class="ico">'+ic("doc")+'</span><div class="m"><div class="t">Prämienaktion melden</div><div class="s">Neuen Bank-Deal vorschlagen. Ein Admin prüft ihn.</div></div><span class="chev">'+ic("chev",18)+'</span></button></div>'+
'<div class="btns"><button class="btn" data-a="close">Abbrechen</button></div>');}

function openOffers(){var mine=S.items.map(function(i){return i.poolId;});
var list=S.pool.filter(function(o){return o.status==="ok"&&mine.indexOf(o.id)<0;}).map(function(o){return{o:o,c:check(o)};});
list.sort(function(a,b){return rank(a.c)-rank(b.c)||b.o.amount-a.o.amount;});
var h=backBtn("menu","Zurück")+H("Aktion starten")+'<div class="grp">';
if(!list.length)h+='<div class="muted">Du hast schon alle Aktionen gestartet</div>';
list.forEach(function(x){h+='<button class="it" data-a="offer" data-v="'+x.o.id+'">'+mono(x.o.bank,COLORS[S.pool.indexOf(x.o)%COLORS.length])+'<div class="m"><div class="t">'+esc(x.o.bank)+'</div><div class="s">'+esc(x.o.cond)+'</div><div style="margin-top:7px">'+badge(x.c)+(schufa(x.o)?'<span class="tg">Schufa</span>':'')+'</div></div><span class="amt">'+eur(x.o.amount)+'</span></button>';});
h+='</div><p class="note">Beispieldaten, die Bedingungen sind erfunden.</p><div class="btns"><button class="btn" data-a="submit">Bank fehlt? Aktion melden</button></div>';sheet(h);}

function openOffer(id){var o=offer(id),c=check(o),cl=c.ok?(c.warn?"wa":"ok"):"no",lk=safe(o.link);
var h=backBtn("offers","Alle Aktionen")+'<div style="display:flex;align-items:center;gap:14px;margin:10px 4px 18px">'+mono(o.bank,COLORS[S.pool.indexOf(o)%COLORS.length],52)+'<div><div style="font-size:22px;font-weight:700;letter-spacing:-.02em">'+esc(o.bank)+'</div><div class="s">Prämie '+eur(o.amount)+'</div></div></div>';
h+='<div class="res gl '+cl+'"><span class="ico">'+ic(c.ok?(c.warn?"alert":"check"):"x",20,2.2)+'</span><div><div class="t">'+(c.ok?(c.warn?'Fast geschafft':'Du bist berechtigt'):'Nicht berechtigt')+'</div><ul>'+c.r.map(function(x){return'<li>'+esc(x)+'</li>';}).join("")+'</ul></div></div>';
if(schufa(o))h+='<div class="hint">'+ic("alert",20)+'<div><div class="t">Schufa-Hinweis</div><div class="s" style="color:var(--ink);opacity:.8">Bei Kreditkarten oder Dispo fragt die Bank meist bei der Schufa an und meldet die Karte. Viele neue Kreditkarten in kurzer Zeit können deinen Score senken.</div></div></div>';
h+='<div class="grp"><div class="kv"><span>Bedingung</span><span>'+esc(o.cond)+'</span></div>'+(o.sn?'<div class="kv"><span>Schritte</span><span>'+o.sn+' '+esc(o.su||'')+'</span></div>':'')+'<div class="kv"><span>Alter</span><span>'+ageTxt(o)+'</span></div><div class="kv"><span>Neukunden-Sperre</span><span>'+(o.lock?o.lock+' Monate':'keine')+'</span></div>'+(o.refLimit?'<div class="kv"><span>Werbelimit</span><span>max. '+o.refLimit+' pro Werber</span></div>':'')+(o.until?'<div class="kv"><span>Läuft bis</span><span>'+fmt(o.until)+'</span></div>':'')+(lk?'<div class="kv"><span>Website</span><span><a href="'+esc(lk)+'" target="_blank" rel="noopener" style="display:inline-flex;gap:4px;align-items:center">Zur Bank '+ic("ext",14)+'</a></span></div>':'')+'</div>';
h+='<div class="btns"><button class="btn pri" data-a="choose" data-v="'+id+'"'+(c.ok?'':' disabled')+'>Aktion starten</button></div>';sheet(h);}

/* Werber wählen */
var pickCtx=null;
function openPick(oid,iid){pickCtx={oid:oid,iid:iid||null};var pl=pickList(oid),o=offer(oid);
if(!pl.dev&&!pl.rest.length){if(iid){toast("Für diese Aktion gibt es gerade keinen freien Werbelink.");return;}startOffer(oid,"");return;}
var cur0=iid?(S.items.filter(function(x){return x.id===iid;})[0]||{}).ref:"";
var h=backBtn(iid?"edit":"offer","Zurück",iid||oid)+H("Wer soll dich werben?")+'<p class="note" style="margin-top:-8px">Über einen Werbelink bekommt meist auch die werbende Person eine Prämie. Die Liste folgt dem Community-Ranking.</p>';
function pr(r,tag,sub){var u=user(r.user),t=refTotal(r.user),on=cur0===r.id,left=o.refLimit?o.refLimit-(r.started||0):0;
return'<button class="it" data-a="pick" data-v="'+r.id+'">'+av(u,42)+'<div class="m"><div class="t">'+esc(u.name)+tag+'</div><div class="s">'+(sub?sub+' · ':'')+t+'× geworben'+(o.refLimit?' · noch '+left+(left===1?' Platz':' Plätze')+' frei':'')+'</div></div>'+(on?'<span class="bdg ok"><i></i>Gewählt</span>':'<span class="chev">'+ic("chev",18)+'</span>')+'</button>';}
if(pl.dev)h+=sec("Empfohlen")+'<div class="grp">'+pr(pl.dev,'<span class="tg ac">App-Entwickler</span>','Hat diese App gebaut')+'</div>';
if(pl.rest.length){h+=sec("Community","nach Ranking")+'<div class="grp">';
pl.rest.forEach(function(r){var p=rankPos(r.user),m=motm();h+=pr(r,(m&&m.u.id===r.user?'<span class="tg ac">Absahner des Monats</span>':'<span class="tg">Platz '+p+'</span>'),'');});h+='</div>';}
if(pl.full)h+='<p class="note">'+pl.full+(pl.full===1?' Werbelink ist':' Werbelinks sind')+' gerade voll (max. '+o.refLimit+' pro Werber) und deshalb ausgeblendet.</p>';
h+='<div class="btns"><button class="btn" data-a="pick" data-v="">'+(iid?'Keinen Werber':'Ohne Werbelink weiter')+'</button></div>';sheet(h);}
function setRef(item,v){var old=item.ref&&refById(item.ref);if(old&&old.id!==v&&old.started)old.started--;var nr=v&&refById(v);if(nr&&(!old||old.id!==v))nr.started=(nr.started||0)+1;item.ref=v||"";if(v)S.used[item.poolId]=v;else delete S.used[item.poolId];}
function startOffer(id,ref){var o=offer(id),it={ref:"",sn:Number(o.sn)||0,sd:0,su:o.su||"",id:"x"+Date.now(),poolId:id,bank:o.bank,amount:o.amount,cond:o.cond,stage:0,open:"",frist:"",payout:"",cancel:"",lock:Number(o.lock)||0,color:COLORS[S.items.length%COLORS.length]};
S.items.push(it);setRef(it,ref);save();
var r=ref&&refById(ref);if(!r){closeSheet();show("todo");toast(o.bank+" ist jetzt in deinen Aktionen.");return;}
show("todo");codeSheet(r,true);}
function codeSheet(r,fresh){var u=user(r.user),lk=safe(r.code),o=offer(r.offer);
var h='<div style="text-align:center;padding:8px 8px 0">'+av(u,64)+'<h1 style="margin:14px 0 4px">'+(fresh?'Fast geschafft':'Dein Werber')+'</h1><p style="color:var(--mu);margin:0 0 14px">Eröffne dein Konto bei <b style="color:var(--ink)">'+esc(o.bank)+'</b> über '+(lk?'den Link':'den Code')+' von <b style="color:var(--ink)">'+esc(u.name)+'</b>'+(/\.$/.test(u.name)?'':'.')+' Gezählt wird, sobald deine Prämie da ist.</p></div>';
h+='<div class="codebox gl"><div class="lab">'+(lk?'Werbelink':'Werbecode')+'</div><div class="cv"'+(lk?' style="font-size:15px;font-weight:500"':'')+'>'+esc(r.code)+'</div><div class="row" style="gap:8px">'+(lk?'<a class="btn pri" style="display:block" href="'+esc(lk)+'" target="_blank" rel="noopener">Link öffnen</a>':'')+'<button class="btn" data-a="copy" data-v="'+esc(r.code)+'">Kopieren</button></div></div>';
h+='<div class="btns" style="margin-top:8px"><button class="btn dark" data-a="close">'+(fresh?'Zu meinen Aktionen':'Schließen')+'</button></div>';sheet(h);}

function openSubmit(){var h=backBtn("menu","Zurück")+H("Prämienaktion melden")+'<p class="note" style="margin-top:-8px">Ein Admin prüft deine Angaben, bevor die Aktion für alle sichtbar wird. Freigegebene Aktionen bringen dir Ranking-Punkte.</p>';
h+=fld("Bank","bank","text","z. B. DKB")+fld("Prämie in €","amount","number","100")+fld("Bedingungen","cond","text","z. B. 3 Monate Geldeingang ab 700 €")+'<div class="row" style="gap:8px"><div>'+fld("Anzahl Schritte","sn","number","5")+'</div><div>'+fld("Was ist ein Schritt?","su","text","Kartenzahlungen")+'</div></div>'+fld("Link zur Aktion","link","url","https://")+fld("Aktion läuft bis","until","date");
h+='<div class="row" style="gap:8px"><div>'+fld("Mindestalter","minAge","number","18",18)+'</div><div>'+fld("Höchstalter","maxAge","number","keins")+'</div></div><div class="row" style="gap:8px"><div>'+fld("Sperre (Monate)","lock","number","12")+'</div><div>'+fld("Werbelimit","refLimit","number","keins")+'</div></div>';
h+='<p class="note" id="err" style="color:var(--no)"></p><div class="btns"><button class="btn pri" data-a="dosubmit">Zur Prüfung senden</button></div>';sheet(h);}
function doSubmit(){var v=vals();
if(!v.bank.trim()||!v.cond.trim()){document.getElementById("err").textContent="Bitte mindestens Bank und Bedingungen eintragen.";return;}
S.pool.push({id:"p"+Date.now(),sn:num(v.sn),su:v.su.trim(),refLimit:num(v.refLimit),bank:v.bank.trim(),amount:num(v.amount),cond:v.cond.trim(),link:v.link.trim(),until:v.until,minAge:num(v.minAge),maxAge:num(v.maxAge),lock:num(v.lock),status:"review",by:"me"});save();
sheet('<div style="text-align:center;padding:20px 8px"><span class="ico ac" style="width:64px;height:64px;margin:0 auto">'+ic("check",30,2.2)+'</span><h1 style="margin-top:16px">Eingereicht</h1><p style="color:var(--mu);margin:0">Deine Aktion bei <b style="color:var(--ink)">'+esc(v.bank.trim())+'</b> ist jetzt in Prüfung. Nach der Freigabe steht sie für alle im Aktions-Pool, und du bekommst Ranking-Punkte.</p></div><div class="btns"><button class="btn pri" data-a="close">Fertig</button></div>');}

function openAdmin(){var rv=S.pool.filter(function(o){return o.status==="review";});
var h=H("Admin-Bereich")+'<p class="note" style="margin-top:-8px">Im Prototyp kommt jeder hier hinein. Mit echtem Server nur Admins.</p>'+sec("In Prüfung",rv.length);
if(!rv.length)h+='<div class="grp"><div class="muted">Nichts zu prüfen</div></div>';
rv.forEach(function(o){var lk=safe(o.link);h+='<div class="box"><div style="display:flex;gap:12px;align-items:center">'+mono(o.bank,"#6b7280")+'<div class="m" style="flex:1"><div class="t">'+esc(o.bank)+'</div><div class="s">von '+esc(user(o.by).name)+'</div></div><span class="amt">'+eur(o.amount)+'</span></div><div style="margin-top:12px;font-size:14px">'+esc(o.cond)+'</div><div class="s" style="margin-top:4px">Alter '+ageTxt(o)+' · Sperre '+(o.lock||0)+' Monate'+(o.refLimit?' · Werbelimit '+o.refLimit:'')+(o.until?' · bis '+fmt(o.until):'')+'</div>'+(lk?'<a href="'+esc(lk)+'" target="_blank" rel="noopener" class="s" style="color:var(--ac);display:inline-flex;gap:4px;align-items:center;margin-top:6px">Link prüfen '+ic("ext",13)+'</a>':'<div class="s" style="margin-top:6px">Kein Link angegeben</div>')+'<div class="btns" style="margin-top:14px"><button class="btn del" data-a="reject" data-v="'+o.id+'">Ablehnen</button><button class="btn dark" data-a="approve" data-v="'+o.id+'">Freigeben</button></div></div>';});
var msgs=(S.adminMsgs||[]).filter(function(x){return!x.done;});
h+=sec("Nachrichten an den Admin",msgs.length);if(!msgs.length)h+='<div class="grp"><div class="muted">Keine offenen Nachrichten</div></div>';
msgs.forEach(function(x){var o=x.oid?offer(x.oid):null;h+='<div class="box"><div style="display:flex;gap:12px;align-items:center">'+(o?mono(o.bank,"#6b7280",36):'<span class="ico" style="width:36px;height:36px">'+ic("mail",18)+'</span>')+'<div style="flex:1"><div class="t">'+esc(x.cat)+'</div><div class="s">'+(o?esc(o.bank):'Allgemein')+' · von '+esc(user(x.u).name)+' · '+when(x.t)+'</div></div></div><div style="margin-top:10px;font-size:14px">'+esc(x.x)+'</div><div class="btns" style="margin-top:12px"><button class="btn dark" data-a="msgdone" data-v="'+x.id+'">Als erledigt markieren</button></div></div>';});
var m=motm();h+=sec("Absahner des Monats")+'<div class="grp">';
if(m)h+='<div class="it flat">'+av(m.u,42)+'<div class="m"><div class="t">'+esc(m.u.name)+'</div><div class="s">'+(m.conf?'Von dir bestätigt':score(m.u)+' Punkte, Platz 1 im Ranking')+'</div></div>'+(m.conf?'<button class="pill" data-a="unmotm">Zurücknehmen</button>':'<button class="pill ac" data-a="motm" data-v="'+m.u.id+'">Bestätigen</button>')+'</div>';
else h+='<div class="muted">Noch kein Kandidat</div>';
h+='</div><div class="btns"><button class="btn" data-a="close">Schließen</button></div>';sheet(h);}

/* Hilfe-Chat je Aktion */
function openCom(id,keep){cur=id;var o=offer(id),pub=SCOPE==="p",hp=helpers(id,pub).filter(function(u){return u.id!=="me";}),st=chatStore();
var h=backBtn("helplist","Alle Aktionen")+H(esc(o.bank));
h+='<div class="seg"><button data-a="cscope" data-v="f" class="'+(pub?'':'on')+'">'+ic("com",17)+'Freundeskreis</button><button data-a="cscope" data-v="p" class="'+(pub?'on':'')+'">'+ic("chat",17)+'Öffentlich</button></div>';
h+='<div class="box"><div class="t">'+(hp.length?hp.length+(pub?' Nutzer haben':(hp.length===1?' Freund hat':' Freunde haben'))+' die Aktion geschafft':'Noch hat niemand die Aktion geschafft')+'</div><div class="s">'+(pub?'Öffentlich: Alle sehen deine Frage, von anderen siehst du nur den Namen.':'Nur Leute, denen du folgst, sehen diese Fragen.')+'</div>'+(pub?'':'<div class="avs">'+hp.map(function(u){return'<span class="avi">'+av(u,40)+esc(u.name.split(" ")[0])+'</span>';}).join("")+'</div>')+'</div>';
var ms=st[id]||[];if(!ms.length)h+='<p class="note" style="text-align:center;margin:20px 0">Noch keine Fragen. Stell die erste.</p>';
ms.forEach(function(m,i){var u=user(m.u),mine=m.u==="me",fr=mine||isFriend(m.u),done=(u.completed||[]).indexOf(id)>=0;
h+='<div class="msg'+(mine?' me':'')+'">'+(fr?av(u,30):av({name:u.name,color:"#8b8f9c"},30))+'<div class="bub"><div class="s"><b>'+esc(mine?"Du":u.name)+'</b>'+(done&&!mine&&fr?' · <span class="okt">geschafft</span>':'')+' · '+when(m.t)+'</div><div>'+esc(m.x)+'</div>';
if(!mine&&(done||!fr))h+='<button class="pill like'+(m.liked?' ac':'')+'" data-a="like" data-v="'+i+'"'+(m.liked?' disabled':'')+'>'+ic("thumb",14)+(m.liked?'Danke gesagt':'Hat mir geholfen')+'</button>';
h+='</div></div>';});
h+='<div class="cin"><textarea id="cmsg" rows="1" placeholder="'+(pub?'Öffentlich fragen':'Deine Freunde fragen')+'" aria-label="Nachricht"></textarea><button class="send" data-a="send" aria-label="Senden">'+ic("send",20,2.2)+'</button></div>';
h+='<button class="cta" data-a="contact" data-v="'+id+'">'+ic("mail",19)+'Admin schreiben</button>';
sheet(h,keep);}
var CATS=["Bedingungen stimmen nicht mehr","Aktion ist abgelaufen","Problem mit einem Werbelink","Unangemessener Beitrag im Chat","Frage zur App","Feedback","Sonstiges"];
function openContact(oid){var o=oid?offer(oid):null;
var h=(o?backBtn("com","Zurück",oid):"")+H("Admin schreiben")+'<p class="note" style="margin-top:-8px">Im Prototyp landet deine Nachricht im Admin-Bereich dieser App.</p>';
h+='<label>Zu welcher Aktion?</label><select data-f="oid"><option value="">Allgemein, keine bestimmte Aktion</option>'+S.pool.filter(function(p){return p.status==="ok";}).map(function(p){return'<option value="'+p.id+'"'+(p.id===oid?' selected':'')+'>'+esc(p.bank)+'</option>';}).join("")+'</select>';
h+='<label>Worum geht es?</label><select data-f="cat">'+CATS.map(function(c){return'<option>'+c+'</option>';}).join("")+'</select><label>Nachricht</label><textarea data-f="x" rows="4" placeholder="Was passt nicht? Je genauer, desto schneller geht es."></textarea><p class="note" id="err" style="color:var(--no)"></p><div class="btns">'+(o?'':'<button class="btn" data-a="close">Abbrechen</button>')+'<button class="btn pri" data-a="docontact" data-v="'+(oid||"")+'">Senden</button></div>';sheet(h);}

/* Profil-Daten bearbeiten */
function openProfile(){var P=S.profile;
var h=H("Daten ändern")+'<div class="row" style="gap:8px"><div>'+fld("Vorname","first","text","Vorname",P.first)+'</div><div>'+fld("Nachname","last","text","Nachname",P.last)+'</div></div>'+fld("Geburtsdatum","birth","date","",P.birth);
h+='<label>Verdienst du im Jahr mehr als 12.348 € (Grundfreibetrag 2026)?</label><select data-f="tax">'+[["yes","Ja"],["no","Nein"],["","Weiß nicht"]].map(function(o){return'<option value="'+o[0]+'"'+((P.tax||"")===o[0]?' selected':'')+'>'+o[1]+'</option>';}).join("")+'</select><p class="note">Nur wenn ja, ist die Freigrenze von 256 € für dich wichtig. Bei „Weiß nicht“ wird sie sicherheitshalber angezeigt.</p>';
h+=''+fld("Verschiebbares Kapital in € (freiwillig)","cap","number","5000",P.cap||"")+'<label>Wer sieht diese Angabe?</label><select data-f="capVis"><option value="me"'+(P.capVis!=="friends"?" selected":"")+'>Nur ich</option><option value="friends"'+(P.capVis==="friends"?" selected":"")+'>Meine Freunde (für Überweisungsbuddys)</option></select><p class="note">Nur für dich: Der Zinsrechner nutzt den Betrag. Für Freunde: Sie sehen, dass du bei Geldeingängen aushelfen kannst.</p>';
h+='<div class="btns"><button class="btn" data-a="close">Abbrechen</button><button class="btn pri" data-a="profsave">Speichern</button></div>';sheet(h);}
function openBankAdd(){sheet(H("Bank hinzufügen")+fld("Bank","bank","text","z. B. DKB")+fld("Gekündigt am","closed","date")+'<p class="note">Leer lassen, wenn das Konto noch offen ist.</p><p class="note" id="err" style="color:var(--no)"></p><div class="btns"><button class="btn" data-a="close">Abbrechen</button><button class="btn pri" data-a="hadd">Hinzufügen</button></div>');}
/* Personen suchen und folgen: Fremde sehen nur den Namen */
function personRow(u){var r=u.rel||"none",b;
if(r==="friend")b='<span class="bdg ok"><i></i>Freund</span>';
else if(r==="pending")b='<button class="pill" data-a="unfollow" data-v="'+u.id+'">Angefragt</button>';
else if(r==="incoming")b='<span style="display:flex;gap:6px"><button class="pill" data-a="decline" data-v="'+u.id+'">Ablehnen</button><button class="pill ac" data-a="accept" data-v="'+u.id+'">Annehmen</button></span>';
else b='<button class="pill ac" data-a="follow" data-v="'+u.id+'">Folgen</button>';
return'<div class="it flat">'+(r==="friend"?av(u,40):av({name:u.name,color:"#8b8f9c"},40))+'<div class="m"><div class="t">'+esc(u.name)+(u.dev?'<span class="tg ac">Entwickler</span>':'')+'</div>'+(r==="incoming"?'<div class="s">möchte dir folgen</div>':'')+'</div>'+b+'</div>';}
function searchPeople(q){q=String(q||"").trim().toLowerCase();var list=S.users.filter(function(u){return !q||u.name.toLowerCase().indexOf(q)>=0;});
list.sort(function(a,b){return (b.dev?1:0)-(a.dev?1:0)||(a.name<b.name?-1:1);});
if(!list.length)return'<div class="muted">Niemand mit diesem Namen gefunden</div>';return list.map(personRow).join("");}
var FRQ="";
function openFriends(keep){var inc=S.users.filter(function(u){return u.rel==="incoming";}),fr=S.users.filter(function(u){return u.rel==="friend";}),pen=S.users.filter(function(u){return u.rel==="pending";});
var h='<div id="frw">'+H("Leute, denen ich folge")+'<input id="frq" placeholder="Namen suchen" value="'+esc(FRQ)+'" aria-label="Namen suchen" autocomplete="off"><div class="grp" id="frr" style="margin-top:10px'+(FRQ?'':';display:none')+'">'+(FRQ?searchPeople(FRQ):'')+'</div>';
if(inc.length)h+=sec("Anfragen an dich",inc.length)+'<div class="grp">'+inc.map(personRow).join("")+'</div>';
h+=sec("Freunde",fr.length)+'<div class="grp">'+(fr.length?fr.map(function(u){return'<div class="it flat">'+av(u,40)+'<div class="m"><div class="t">'+esc(u.name)+(u.dev?'<span class="tg ac">Entwickler</span>':'')+'</div></div><button class="pill" data-a="unfollow" data-v="'+u.id+'" data-confirm="1">Entfolgen</button></div>';}).join(""):'<div class="muted">Noch keine Freunde. Such oben nach Namen.</div>')+'</div>';
if(pen.length)h+=sec("Angefragt",pen.length)+'<div class="grp">'+pen.map(personRow).join("")+'</div>';
h+='<p class="note">Andere sehen von dir nur deinen Namen. Alles Weitere sehen nur Leute, deren Anfrage du angenommen hast.</p></div>';sheet(h,keep);}
function refreshPeople(){var r=document.getElementById("obr");if(r){var q=document.getElementById("obq");r.innerHTML=searchPeople(q?q.value:"");}
if(document.getElementById("frw")&&!document.getElementById("ov").classList.contains("hide"))openFriends(true);}
function follow(id){S.users.forEach(function(u){if(u.id===id){u.rel="pending";
setTimeout(function(){if(u.rel==="pending"){u.rel="friend";save();toast(u.name+" hat deine Anfrage angenommen.");refreshPeople();if(document.getElementById("ov").classList.contains("hide"))render();}},2600);}});save();refreshPeople();}
/* Einrichtung beim ersten Öffnen */
var OB=0,OBN=6,OBD={};
function choice(key,val,title,sub){var on=String(OBD[key])===String(val);return'<button class="ch'+(on?' on':'')+'" data-a="obpick" data-v="'+key+'|'+val+'"><span class="chr"><i></i></span><span><span class="t">'+title+'</span>'+(sub?'<span class="s" style="display:block">'+sub+'</span>':'')+'</span></button>';}
function obZinsPreview(){var el=document.getElementById("obzp");if(!el)return;var cap=num((document.getElementById("obcap")||{}).value||OBD.cap)||5000,t=(S.tg||[]).slice().sort(function(a,b){return zinsCalc(b,cap,6)-zinsCalc(a,cap,6);})[0];if(!t)return;
document.getElementById("obzl").textContent="Mit "+eur(cap)+" in 6 Monaten, Beispiel "+t.bank;countUp(el,zinsCalc(t,cap,6),1100);}
function renderOb(same0){var el=document.getElementById("ob"),P=S.profile;
if(OBD.tax==null)OBD={tax:P.tax||"",capVis:P.capVis||"me",cap:P.cap||"",zins:P.zins?"1":""};
var h='<div class="obin'+(same0?' still':'')+'"><div class="obbar"><i style="width:'+((OB+1)/OBN*100)+'%"></i></div><div class="obstep">Schritt '+(OB+1)+' von '+OBN+'</div>';
if(OB===0)h+=authHtml("ob");
if(OB===1)h+='<div class="obh">Dein Profil</div><p class="obp">Richte kurz dein Profil ein. Bitte mit deinem echten Namen, damit deine Freunde dich finden. Andere sehen nur deinen Namen.</p><div class="row" style="gap:8px"><div><label for="obf">Vorname</label><input id="obf" value="'+esc(P.first)+'" autocomplete="given-name"></div><div><label for="obl">Nachname</label><input id="obl" value="'+esc(P.last)+'" autocomplete="family-name"></div></div><label for="obbd">Geburtsdatum</label><input id="obbd" type="date" value="'+esc(P.birth)+'"><p class="note">Nur für dich sichtbar. Damit prüft die App, für welche Aktionen du alt genug bist.</p><p class="note" id="oberr" style="color:var(--no)"></p><div class="obsp"></div><div class="btns"><button class="btn pri" data-a="obnext">Weiter</button></div>';
if(OB===2)h+='<div class="obh">Dein Einkommen</div><p class="obp">Verdienst du im Jahr mehr als 12.348 € (Grundfreibetrag 2026)? Nur dann ist die Freigrenze von 256 € für Prämien wichtig.</p><div class="chs">'+choice("tax","yes","Ja","Die App behält die 256-€-Grenze für dich im Blick")+choice("tax","no","Nein","Die Grenze wird ausgeblendet")+choice("tax","","Weiß ich nicht","Die Grenze wird sicherheitshalber angezeigt")+'</div><div class="obsp"></div><div class="btns"><button class="btn" data-a="obback">Zurück</button><button class="btn pri" data-a="obnext">Weiter</button></div>';
if(OB===3)h+='<div class="obh">Verschiebbares Kapital</div><p class="obp">Wie viel Geld könntest du kurzfristig zwischen Konten bewegen? Freiwillig. Damit rechnet die App Zinsen aus und findet Überweisungsbuddys.</p><label for="obcap">Betrag in €</label><input id="obcap" type="number" inputmode="decimal" value="'+esc(OBD.cap)+'" placeholder="z. B. 5000"><div class="chips" style="margin-top:10px">'+[1000,2500,5000,10000].map(function(v){return'<button class="chip lt" style="border:0;cursor:pointer" data-a="obchip" data-v="'+v+'">'+eur(v)+'</button>';}).join("")+'</div><label>Wer sieht den Betrag?</label><div class="chs">'+choice("capVis","me","Nur ich","Nur für den Zinsrechner")+choice("capVis","friends","Meine Freunde","Sie sehen, dass du als Überweisungsbuddy aushelfen kannst")+'</div><div class="obsp"></div><div class="btns"><button class="btn" data-a="obback">Zurück</button><button class="btn pri" data-a="obnext">Weiter</button></div>';
if(OB===4)h+='<div class="obh">Zinshopping</div><p class="obp">Viele Banken zahlen Neukunden für ein paar Monate höhere Tagesgeldzinsen. Wer sein Geld dorthin verschiebt, verdient nebenbei mit. Die App ist in erster Linie für Prämien, Zinshopping kannst du dazuschalten.</p><div class="box zbig" style="text-align:left"><div class="lab" id="obzl">Beispiel</div><div class="zv" id="obzp">0,00 €</div><div class="s">Zinsen, mit Beispieldaten berechnet</div></div><div class="chs">'+choice("zins","1","Zinshopping-Tab aktivieren","Vergleiche Tagesgeld und sieh die besten Gesamtangebote")+choice("zins","","Später","Jederzeit im Konto unter Einstellungen einschaltbar")+'</div><div class="obsp"></div><div class="btns"><button class="btn" data-a="obback">Zurück</button><button class="btn pri" data-a="obnext">Weiter</button></div>';
if(OB===5)h+='<div class="obh">Freunden folgen</div><p class="obp">Such nach den Namen deiner Freunde. Sie müssen deine Anfrage annehmen, dann seht ihr euch im Ranking, im Hilfe-Chat und bei den Werbelinks.</p><input id="obq" placeholder="Namen suchen" aria-label="Namen suchen" autocomplete="off"><div class="grp" id="obr" style="margin-top:10px">'+searchPeople("")+'</div><div class="obsp"></div><div class="btns"><button class="btn" data-a="obback">Zurück</button><button class="btn pri" data-a="obdone">Fertig</button></div>';
var y=el.scrollTop;el.innerHTML=h+'</div>';el.scrollTop=same0?y:0;if(OB===4&&!same0)obZinsPreview();}
/* Safe-Space-Community */
function openSafe(){var on=S.profile.safe;
var h='<div style="text-align:center;padding:8px 8px 4px"><span class="ico ac" style="width:64px;height:64px;margin:0 auto">'+ic("shield",30,2)+'</span><h1 style="margin:14px 0 6px">Safe-Space-Community</h1><p style="color:var(--mu);margin:0">Ein geschützter Bereich für alle, die sich respektvoll austauschen und sich gegenseitig helfen wollen.</p></div>';
h+=sec("Die Regeln")+'<div class="grp"><ul class="rules">'+["Respektvoll bleiben: keine Beleidigungen, kein Druck.","Keine Werbung außerhalb der Werbelink-Liste.","Keine sensiblen Daten im Chat, etwa Kontonummern oder Passwörter.","Fragen sind immer willkommen, auch die einfachen.","Verstöße meldest du über „Admin schreiben“."].map(function(r){return'<li>'+ic("check",18,2.2)+'<span>'+r+'</span></li>';}).join("")+'</ul></div>';
h+=on?'<p class="note" style="text-align:center;margin-top:14px">Du bist Mitglied. Danke, dass du mitmachst.</p><div class="btns"><button class="btn" data-a="close">Schließen</button><button class="btn del" data-a="safeoff" data-confirm="1">Austreten</button></div>':'<div class="btns"><button class="btn" data-a="close">Später</button><button class="btn pri" data-a="safeon">Beitreten</button></div>';
sheet(h);}
/* Aktion bearbeiten */
function itemById(id){return S.items.filter(function(x){return x.id===id;})[0];}
function openForm(id){
var a=itemById(id);if(!a)return;var st=STAGES[a.stage],dt=st.k?a[st.k]:"",sd=a.sd||0,r=a.ref&&refById(a.ref);
var h=(FROMDECK?backBtn("deck","Weitermachen"):'')+'<div style="display:flex;align-items:center;gap:14px;margin:10px 4px 14px">'+mono(a.bank,a.color,52)+'<div><div style="font-size:24px;font-weight:700;letter-spacing:-.02em">'+esc(a.bank)+'</div><div class="s">Prämie '+eur(a.amount)+'</div></div></div>';
var T=["Konto eröffnen","Bedingungen erfüllen","Auf Prämie warten","Bis zur Kündigungsmöglichkeit warten","Erledigt"][a.stage],txt="";
if(a.stage===0)txt=r?'Eröffne dein Konto über den Werbelink von <b style="color:var(--ink)">'+esc(user(r.user).name)+'</b>'+(/\.$/.test(user(r.user).name)?'':'.'):'Eröffne dein Konto bei '+esc(a.bank)+'. Wenn du über jemanden geworben werden willst, wähl ihn vorher aus.';
else if(a.stage===1)txt=esc(a.cond);
else if(a.stage===2)txt=a.payout?'Die Prämie kommt voraussichtlich am '+fmt(a.payout)+'.':'Die Prämie ist unterwegs.';
else if(a.stage===3)txt=a.cancel?(a.cancel<=todayIso?'Du kannst das Konto jetzt kündigen.':'Kündigen ist ab '+fmt(a.cancel)+' möglich.'):'Warte, bis du kündigen kannst.';
else txt='Diese Aktion ist abgeschlossen.';
h+='<div class="box" style="padding:20px"><div class="lab">'+(a.stage<4?'Schritt '+(a.stage+1)+' von 4':'Fertig')+'</div><div style="font-size:24px;font-weight:700;letter-spacing:-.02em;margin:4px 0 6px">'+T+'</div><div style="font-size:15px;color:var(--mu)">'+txt+'</div>';
if(dt&&a.stage<4){var d0=dd(dt);h+='<div style="margin-top:8px"><span class="due '+dueCls(d0)+'">'+st.h+' '+fmt(dt)+'</span>'+(a.stage<2?'<span class="s"> · '+dueTxt(d0)+'</span>':'')+'</div>';}
if(a.stage===0&&r){var lk=safe(r.code);h+='<div class="codebox" style="background:var(--fill);margin:16px 0 0;padding:16px"><div class="lab">'+(lk?'Werbelink':'Werbecode')+' von '+esc(user(r.user).name)+'</div><div class="cv"'+(lk?' style="font-size:14px;font-weight:500"':'')+'>'+esc(r.code)+'</div><div class="row" style="gap:8px">'+(lk?'<a class="btn" style="display:block;background:var(--glass)" href="'+esc(lk)+'" target="_blank" rel="noopener">Öffnen</a>':'')+'<button class="btn" style="background:var(--glass)" data-a="copy" data-v="'+esc(r.code)+'">Kopieren</button></div></div>';}
if(a.stage===1&&a.sn)h+='<div class="pg" style="margin:14px 0 0"><div class="pgb"><i style="width:'+Math.min(100,sd/a.sn*100)+'%'+(sd>=a.sn?';background:var(--ok)':'')+'"></i></div><span>'+sd+'/'+a.sn+' '+esc(a.su||'')+'</span>'+(sd<a.sn?'<button class="stp" data-a="step" data-v="'+a.id+'" aria-label="Einen Schritt abhaken">'+ic("plus",14,2.4)+'</button>':'')+'</div>';
if(a.stage<4)h+='<div class="btns" style="margin-top:16px"><button class="btn pri" data-a="adv" data-v="'+a.id+'">'+ic("check",18,2.2).replace('class="i"','class="i" style="display:inline-block;vertical-align:-3px;margin-right:6px"')+st.b+'</button></div>';
var links=[];
if(a.stage===0&&a.poolId&&(r||hasRefs(a.poolId)))links.push(['pickfor',r?'Werbende Person ändern':'Werbende Person wählen']);
if(a.stage===1&&(needsMoney(a)||a.buddy))links.push(['bpanel',a.buddy?'Geld-Partner: '+esc(user(a.buddy.u).name)+' · '+BST[a.buddy.st]:'Geld-Partner finden']);
if(a.stage>=3&&a.poolId)links.push(['mypanel','Eigenen Werbelink teilen']);
if(links.length)h+='<div class="tl">'+links.map(function(l){return'<button class="inl" data-a="'+l[0]+'" data-v="'+a.id+'">'+l[1]+'</button>';}).join('<span>·</span>')+'</div>';h+='</div>';
sheet(h,KEEP);KEEP=false;}
function openEdit(id){var a=itemById(id);if(!a)return;
var h=backBtn("edit","Zurück",id)+H("Bearbeiten")+fld("Bank","bank","text","z. B. comdirect",a.bank)+fld("Prämie in €","amount","number","200",a.amount)+fld("Bedingung","cond","text","",a.cond)+'<div class="row" style="gap:8px"><div>'+fld("Erledigt","sd","number","0",a.sd||0)+'</div><div>'+fld("von","sn","number","5",a.sn||"")+'</div><div>'+fld("Einheit","su","text","Zahlungen",a.su)+'</div></div>';
h+='<label>Phase</label><select data-f="stage">'+STAGES.map(function(s0,i){return'<option value="'+i+'"'+(Number(a.stage)===i?' selected':'')+'>'+s0.t+'</option>';}).join("")+'</select>';
h+=fld("Antrag abschließen bis","open","date","",a.open)+fld("Bedingungen erfüllen bis","frist","date","",a.frist)+fld("Prämie erwartet am","payout","date","",a.payout)+fld("Prämie erhalten am","recv","date","",a.recv)+fld("Kündigung möglich ab","cancel","date","",a.cancel)+fld("Neukunden-Sperre nach Kündigung (Monate)","lock","number","12",a.lock);
h+='<p class="note" id="err" style="color:var(--no)"></p><div class="btns"><button class="btn del" data-a="del" data-v="'+id+'" data-confirm="1">Löschen</button><button class="btn pri" data-a="save" data-v="'+id+'">Speichern</button></div>';sheet(h);}
function openPanel(id,kind){var a=itemById(id);if(!a)return;var h=backBtn("edit","Zurück",id);
h+=kind==="b"?H("Geld-Partner")+buddyBox(a).replace(sec("Geld-Partner"),''):H("Dein Werbelink")+myRefBox(a).replace(sec("Dein Werbelink"),'');sheet(h);}
var KEEP=false;
function werberRow(a){if(!a.poolId)return'';var r=a.ref&&refById(a.ref),hasAny=hasRefs(a.poolId);if(!r&&!hasAny)return'';
return sec("Werbelink")+'<div class="grp"><div class="kv"><span>Geworben von</span><span style="display:flex;gap:8px;align-items:center">'+(r?esc(user(r.user).name):'niemand')+(r?'<button class="pill" data-a="showcode" data-v="'+r.id+'">Code</button>':'')+'<button class="pill ac" data-a="pickfor" data-v="'+a.id+'">'+(r?'Ändern':'Wählen')+'</button></span></div></div>';}
/* Geld-Partner: jemand überweist Geld für die Bedingung und bekommt es zurück */
function buddyBox(a){if(!a.buddy&&(!needsMoney(a)||a.stage>=3))return'';var h=sec("Geld-Partner");
if(a.buddy){var b=a.buddy,u=user(b.u);h+='<div class="grp"><div class="it flat">'+av(u,40)+'<div class="m"><div class="t">'+esc(u.name)+'</div><div class="s">'+eur(b.amt)+' hin und zurück</div></div><span class="bdg '+BCL[b.st]+'"><i></i>'+BST[b.st]+'</span></div><div class="kv"><span>'+(b.st<3?'Nächster Schritt':'Abgeschlossen')+'</span><span style="display:flex;gap:8px">'+(b.st<3?'<button class="pill ac" data-a="bnext" data-v="'+a.id+'">'+BST[b.st+1]+'</button>':'')+'<button class="pill" data-a="bdel" data-v="'+a.id+'" data-confirm="1">Entfernen</button></span></div></div>';}
else h+='<button class="cta" style="margin-top:0" data-a="buddy" data-v="'+a.id+'">'+ic("com",19)+'Geld-Partner finden</button><p class="note">Für Geldeingänge: Jemand überweist dir den Betrag, du überweist ihn zurück.</p>';
return h;}
function openBuddy(iid){var a=S.items.filter(function(x){return x.id===iid;})[0];if(!a)return;var need=needAmt(a);
var list=S.users.filter(function(u){return !u.dev&&u.rel==="friend";}).map(function(u){return{u:u,k:!!S.known[u.id],ok:need?(Number(u.liq)||0)>=need:!!u.liq};});
list.sort(function(x,y){return (y.k-x.k)||(y.ok-x.ok)||((Number(y.u.liq)||0)-(Number(x.u.liq)||0));});
var h=backBtn("bpanel","Zurück",iid)+H("Geld-Partner finden");
h+='<div class="hint">'+ic("alert",20)+'<div><div class="t">Nur mit Leuten, denen du vertraust</div><div class="s" style="color:var(--ink);opacity:.8">Das Geld wird hin und zurück überwiesen, das ist reine Vertrauenssache. Wähl am besten jemanden, den du persönlich kennst. Prüf vorher, ob die Bank Überweisungen von Privatpersonen als Geldeingang anerkennt.</div></div></div>';
if(need)h+='<div class="grp"><div class="kv"><span>Benötigt für '+esc(a.bank)+'</span><span>'+eur(need)+'</span></div></div>';
function row(x){var u=x.u,l=Number(u.liq)||0;return'<div class="it flat">'+av(u,42)+'<div class="m"><div class="t">'+esc(u.name)+(x.k?'<span class="tg ac">Kenne ich</span>':'')+'</div><div class="s">Verfügbar: '+liqTxt(l)+(l?(x.ok?' · <span class="okt">reicht</span>':need?' · <span style="color:var(--no)">reicht nicht</span>':''):'')+'</div></div><button class="pill ac" data-a="breq" data-v="'+u.id+'|'+iid+'">Anfragen</button></div>';}
var kn=list.filter(function(x){return x.k;}),ot=list.filter(function(x){return !x.k;});
if(kn.length)h+=sec("Deine Kontakte")+'<div class="grp">'+kn.map(row).join("")+'</div>';
if(ot.length)h+=sec("Deine Freunde","wer genug hat, zuerst")+'<div class="grp">'+ot.map(row).join("")+'</div>';
h+='<p class="note">Wie viel jemand vorstrecken kann, gibt jede Person freiwillig im Profil an.</p>';sheet(h);}
function openBreq(uid,iid){var a=S.items.filter(function(x){return x.id===iid;})[0],u=user(uid),need=needAmt(a)||"";
var h=backBtn("buddy","Zurück",iid)+'<div style="display:flex;align-items:center;gap:14px;margin:10px 4px 6px">'+av(u,48)+'<h1 style="margin:0">Anfrage an '+esc(u.name)+'</h1></div>'+fld("Betrag in €","amt","number","700",need);
h+='<label>Nachricht</label><textarea data-f="x" rows="4">Hi '+esc(u.name.split(" ")[0])+', kannst du mir für meine '+esc(a.bank)+'-Aktion '+(need?eur(need):'den Betrag')+' überweisen? Ich überweise es dir direkt zurück, sobald es angekommen ist. Danke!</textarea>';
h+='<p class="note">Im Prototyp wird die Anfrage nur in deiner Aktion gespeichert.</p><div class="btns"><button class="btn pri" data-a="bsend" data-v="'+uid+'|'+iid+'">Anfrage senden</button></div>';sheet(h);}
/* Eigenen Werbelink teilen, sobald die Prämie da ist */
function myRefBox(a){if(!a.poolId||a.stage<3)return'';var mine=S.refs.filter(function(r){return r.offer===a.poolId&&r.user==="me";})[0],o=offer(a.poolId)||{};
var h=sec("Dein Werbelink");
if(mine)h+='<div class="grp"><div class="kv"><span>'+esc(mine.code)+'</span><span style="display:flex;gap:8px;align-items:center">'+(o.refLimit?(mine.started||0)+'/'+o.refLimit+' belegt':(mine.count||0)+'× geworben')+'<button class="pill" data-a="unref" data-v="'+mine.id+'|'+a.id+'" data-confirm="1">Entfernen</button></span></div></div>';
else h+='<div class="row" style="gap:8px;align-items:center"><div><input id="myref" placeholder="Werbelink oder Code" aria-label="Werbelink oder Code"></div><button class="btn pri" style="flex:none;padding:14px 18px" data-a="addref" data-v="'+a.id+'">Teilen</button></div><p class="note">Dein Link erscheint dann bei anderen in der Werber-Auswahl, sortiert nach Ranking.</p>';
return h;}
function saveForm(id){var v=vals();if(!v.bank.trim()){document.getElementById("err").textContent="Bitte trag eine Bank ein.";return;}
v.sn=num(v.sn);v.sd=Math.min(num(v.sd),v.sn||num(v.sd));v.amount=num(v.amount);v.stage=Number(v.stage);v.lock=num(v.lock);v.bank=v.bank.trim();
S.items.forEach(function(a){if(a.id===id){if(a.stage<3&&v.stage>=3)markDone(a);for(var k in v)a[k]=v[k];}});save();closeSheet();}
function markDone(a){if(!a.poolId)return;var rr=a.ref&&refById(a.ref);if(rr&&!a.refCounted){rr.count++;a.refCounted=true;}bump("done");
setTimeout(function(){toast("Glückwunsch! Du kannst jetzt unter der Aktion deinen Werbelink teilen.");},50);}

/* Spendenaufruf nach einer komplett erledigten Aktion */
function openDonate(a){var tot=S.items.filter(function(x){return x.stage>=3;}).reduce(function(n,x){return n+(Number(x.amount)||0);},0);
sheet('<div style="text-align:center;padding:10px 8px 0"><span class="ico ac" style="width:68px;height:68px;margin:0 auto">'+ic("heart",32,2)+'</span><h1 style="margin:16px 0 6px">Aktion abgeschlossen</h1><p style="color:var(--mu);margin:0">'+esc(a.bank)+' hat dir '+eur(a.amount)+' gebracht, insgesamt hast du schon '+eur(tot)+' gesammelt. Die App kostet im Betrieb Geld. Mit einer kleinen Spende sicherst du den Erhalt der App und eurer Community.</p></div>'+
'<div class="amts">'+[2,5,10].map(function(x){return'<button data-a="donate" data-v="'+x+'">'+x+' €</button>';}).join("")+'</div><p class="note" style="text-align:center">Als Dankeschön gibt es Bonuspunkte im Ranking. Im Prototyp wird nichts abgebucht.</p><div class="btns"><button class="btn" data-a="close">Diesmal nicht</button></div>');}

/* ---------- Aktionen ---------- */
var A={
tab:show,menu:openMenu,offers:openOffers,offer:openOffer,submit:openSubmit,dosubmit:doSubmit,close:closeSheet,admin:openAdmin,
edit:openForm,save:saveForm,helplist:function(v){openHelpList(v);},cscope:function(v){SCOPE=v;openCom(cur);},who:openWho,
cseg:function(v){comSeg=v;renderCom();},
choose:function(v){var o=offer(v);startOffer(v,"");toast(o.bank+" steht jetzt unter „Konto eröffnen“.");},
adv:function(v){var done=null;S.items.forEach(function(a){if(a.id===v&&a.stage<4){if(a.stage===1&&a.sn)a.sd=a.sn;if(a.stage===2){markDone(a);if(!a.recv)a.recv=todayIso;}a.stage++;if(a.stage===4&&!a.donAsked){a.donAsked=true;done=a;}}});save();render();if(done)openDonate(done);else if(!document.getElementById("ov").classList.contains("hide")){KEEP=true;openForm(v);}},
step:function(v){S.items.forEach(function(a){if(a.id===v&&a.sn){a.sd=Math.min(a.sn,(a.sd||0)+1);if(a.sd>=a.sn)toast("Alle Bedingungen erfüllt. Tippe auf „Bedingungen erfüllt“.");}});save();render();if(!document.getElementById("ov").classList.contains("hide")){KEEP=true;openForm(v);}},
del:function(v){S.items=S.items.filter(function(a){return a.id!==v;});save();closeSheet();},
reset:function(){S=sample();save();render();toast("Beispieldaten wiederhergestellt.");},
cm:function(v){calM.setMonth(calM.getMonth()+Number(v));renderCal();},
day:function(v){selDay=v;renderCal();},
approve:function(v){var o=offer(v);o.status="ok";if(o.by==="me")bump("added");else S.users.forEach(function(u){if(u.id===o.by){u.added=u.added||{};u.added[MONTH]=(u.added[MONTH]||0)+1;}});save();openAdmin();toast("Freigegeben. Die Aktion steht jetzt im Pool.");},
reject:function(v){offer(v).status="rejected";save();openAdmin();},
motm:function(v){S.motm[MONTH]=v;save();openAdmin();},
unmotm:function(){delete S.motm[MONTH];save();openAdmin();},
com:function(v){openCom(v);},
send:function(){var t=document.getElementById("cmsg"),x=t.value.trim();if(!x)return;var st=chatStore();(st[cur]=st[cur]||[]).push({u:"me",x:x,t:Date.now()});bump("active");save();openCom(cur,true);var el=document.getElementById("sheet");el.scrollTop=el.scrollHeight;},
like:function(v){var m=chatStore()[cur][Number(v)];if(m.liked)return;m.liked=true;
S.users.forEach(function(u){if(u.id===m.u&&u.rel==="friend"){u.helped=u.helped||{};u.helped[MONTH]=(u.helped[MONTH]||0)+1;}});save();openCom(cur,true);toast("Danke ist angekommen. Das zählt fürs Ranking.");},
pick:function(v){var c=pickCtx;if(!c)return;
if(c.iid){S.items.forEach(function(a){if(a.id===c.iid)setRef(a,v);});save();openForm(c.iid);toast(v?"Werber gespeichert.":"Kein Werber gewählt.");}
else startOffer(c.oid,v);},
pickfor:function(v){var a=S.items.filter(function(x){return x.id===v;})[0];if(a)openPick(a.poolId,v);},
showcode:function(v){var r=refById(v);if(r)codeSheet(r,false);},
copy:function(v){try{navigator.clipboard.writeText(v).then(function(){toast("Kopiert.");},function(){toast("Kopieren nicht möglich. Bitte markieren und kopieren.");});}catch(e){toast("Kopieren nicht möglich.");}},
addref:function(v){var a=S.items.filter(function(x){return x.id===v;})[0],x=document.getElementById("myref").value.trim();if(!a)return;if(!x){toast("Bitte Link oder Code einfügen.");return;}
S.refs.push({id:"r"+Date.now(),offer:a.poolId,user:"me",code:x,count:0,started:0,t:Date.now()});save();openPanel(v,"m");toast("Dein Werbelink ist jetzt in der Auswahl.");},
unref:function(v){var p=v.split("|");S.refs=S.refs.filter(function(r){return r.id!==p[0];});save();openPanel(p[1],"m");},
contact:function(v){openContact(v);},
docontact:function(){var f=vals();if(!f.x.trim()){document.getElementById("err").textContent="Bitte beschreib kurz dein Anliegen.";return;}
S.adminMsgs.push({id:"m"+Date.now(),oid:f.oid,u:"me",cat:f.cat,x:f.x.trim(),t:Date.now(),done:false});save();
sheet('<div style="text-align:center;padding:20px 8px"><span class="ico ac" style="width:64px;height:64px;margin:0 auto">'+ic("check",30,2.2)+'</span><h1 style="margin-top:16px">Nachricht gesendet</h1><p style="color:var(--mu);margin:0">Das Admin-Team schaut sich das an. Im Prototyp findest du die Nachricht unter Konto, Admin-Bereich.</p></div><div class="btns"><button class="btn pri" data-a="close">Fertig</button></div>');},
msgdone:function(v){S.adminMsgs.forEach(function(x){if(x.id===v)x.done=true;});save();openAdmin();toast("Erledigt.");},
donate:function(v){bump("donated",Number(v));save();closeSheet();toast("Danke für "+v+" €! Im Prototyp wird nichts abgebucht.");},
tax:function(v){S.profile.tax=v||"";save();var y=window.scrollY;renderAcc();window.scrollTo(0,y);},
hnew:function(){openBankAdd();},
hadd:function(){var v=vals();if(!v.bank.trim()){document.getElementById("err").textContent="Bitte einen Banknamen eintragen.";return;}S.profile.history.push({bank:v.bank.trim(),closed:v.closed});save();closeSheet();toast(v.bank.trim()+" hinzugefügt.");},
hdel:function(v){S.profile.history.splice(Number(v),1);save();renderAcc();},
profedit:function(){openProfile();},
profsave:function(){var v=vals(),P=S.profile;P.first=v.first.trim();P.last=v.last.trim();P.name=(P.first+' '+P.last).trim();P.birth=v.birth;P.tax=v.tax;P.cap=num(v.cap);P.capVis=v.capVis;P.liq=P.capVis==="friends"?P.cap:0;if(P.cap)P.zcap=P.cap;save();closeSheet();toast("Gespeichert.");if(currentUser())saveProfile(P.first,P.last).catch(function(e){console.warn(e);});},
safe:function(){openSafe();},
safeon:function(){S.profile.safe=true;save();openSafe();toast("Willkommen in der Safe-Space-Community.");},
safeoff:function(){S.profile.safe=false;save();closeSheet();},
buddy:function(v){openBuddy(v);},
known:function(v){var p=v.split("|");if(S.known[p[0]])delete S.known[p[0]];else S.known[p[0]]=true;save();openBuddy(p[1]);},
breq:function(v){var p=v.split("|");openBreq(p[0],p[1]);},
bsend:function(v){var p=v.split("|"),f=vals(),amt=num(f.amt);if(!amt){toast("Bitte einen Betrag eintragen.");return;}
S.items.forEach(function(a){if(a.id===p[1])a.buddy={u:p[0],amt:amt,st:0,x:f.x,t:Date.now()};});bump("active");save();openPanel(p[1],"b");toast("Anfrage an "+user(p[0]).name+" gesendet.");},
bnext:function(v){S.items.forEach(function(a){if(a.id===v&&a.buddy&&a.buddy.st<3)a.buddy.st++;});save();openPanel(v,"b");},
bdel:function(v){S.items.forEach(function(a){if(a.id===v)delete a.buddy;});save();openPanel(v,"b");},
deck:function(){FROMDECK=false;openDeck();},
deckitem:function(v){FROMDECK=true;openForm(v);},
dmove:function(v){var dk=document.getElementById("deck");if(!dk)return;var i=Math.max(0,Math.min(dk.children.length-1,deckIdx()+Number(v)));dk.children[i].scrollIntoView({behavior:"smooth",inline:"center",block:"nearest"});},
bpanel:function(v){openPanel(v,"b");},
mypanel:function(v){openPanel(v,"m");},
editdata:function(v){openEdit(v);},
friends:function(){FRQ="";openFriends();},
follow:function(v){follow(v);},
unfollow:function(v){S.users.forEach(function(u){if(u.id===v)u.rel="none";});save();refreshPeople();},
accept:function(v){S.users.forEach(function(u){if(u.id===v)u.rel="friend";});save();refreshPeople();toast("Ihr seid jetzt befreundet.");},
decline:function(v){S.users.forEach(function(u){if(u.id===v)u.rel="none";});save();refreshPeople();},
obnext:function(){var P=S.profile;
if(OB===1){var f=document.getElementById("obf").value.trim(),l=document.getElementById("obl").value.trim();if(!f||!l){document.getElementById("oberr").textContent="Bitte Vor- und Nachnamen eintragen.";return;}P.first=f;P.last=l;P.name=f+" "+l;P.birth=document.getElementById("obbd").value;}
if(OB===2)P.tax=OBD.tax||"";
if(OB===3){OBD.cap=document.getElementById("obcap").value;P.cap=num(OBD.cap);P.capVis=OBD.capVis||"me";P.liq=P.capVis==="friends"?P.cap:0;if(P.cap)P.zcap=P.cap;}
if(OB===4){P.zins=OBD.zins==="1";buildNav();}
save();OB++;renderOb();},
obback:function(){OB=Math.max(0,OB-1);renderOb();},
obdone:function(){finishOb();},
auth:function(v){doAuth(v);},
authm:function(v){var e=document.getElementById("aem");if(e)AUTHE=e.value;AUTHM=v;if(document.getElementById("ob")&&!document.getElementById("ob").classList.contains("hide")&&OB===0)renderOb(true);else sheet(authHtml("sheet"),true);},
login:function(){sheet(authHtml("sheet"));},
logout:function(){doLogout();},
delacc:function(){doDelete();},
zinstoggle:function(){S.profile.zins=!S.profile.zins;save();buildNav();renderAcc();toast(S.profile.zins?"Zinshopping-Tab ist jetzt in der Leiste.":"Zinshopping-Tab ausgeblendet.");},
tgopen:function(v){openTg(v);},
obpick:function(v){var p=v.split("|");OBD[p[0]]=p[1];renderOb(true);},
obchip:function(v){var el=document.getElementById("obcap");el.value=v;OBD.cap=v;obZinsPreview();},
export:function(){S.exportedAt=Date.now();save();downloadJSON("praemio-backup-"+todayIso+".json",S);toast("Backup gespeichert.");},
rmphoto:function(){S.profile.photo="";save();renderAcc();}
};
document.addEventListener("click",function(e){
var t=e.target.closest("[data-a]");
if(!t){if(e.target.id==="ov")closeSheet();return;}
if(t.dataset.confirm&&t.dataset.sure!=="1"){t.dataset.sure="1";var l=t.querySelector("[data-lbl]")||t;l.textContent="Sicher? Nochmal tippen";return;}
var f=A[t.dataset.a];if(f)f(t.dataset.v,t);});
document.addEventListener("keydown",function(e){if(document.getElementById("deck")&&!document.getElementById("ov").classList.contains("hide")&&(e.key==="ArrowRight"||e.key==="ArrowLeft"))A.dmove(e.key==="ArrowRight"?1:-1);});
document.addEventListener("toggle",function(e){var f=e.target&&e.target.dataset&&e.target.dataset.fold;if(f)FOLD[f]=e.target.open;},true);
document.addEventListener("input",function(e){if(e.target.id==="obcap"){OBD.cap=e.target.value;}if(e.target.id==="zc"){S.profile.zcap=num(e.target.value);save();zinsResults(false);}if(e.target.id==="obq"){document.getElementById("obr").innerHTML=searchPeople(e.target.value);}if(e.target.id==="frq"){FRQ=e.target.value;var r=document.getElementById("frr");r.style.display=FRQ?"":"none";r.innerHTML=FRQ?searchPeople(FRQ):"";}if(e.target.id==="nm"){S.profile.name=e.target.value;save();}});
document.addEventListener("change",function(e){if(e.target.id==="zm"){S.profile.zmon=Number(e.target.value);save();zinsResults(true);}
if(e.target.id==="bd"){S.profile.birth=e.target.value;save();renderAcc();}
if(e.target.id==="import"&&e.target.files&&e.target.files[0]){var fr0=new FileReader();fr0.onload=function(){var st=null;try{st=JSON.parse(fr0.result);}catch(x){}
if(!validState(st)){toast("Das ist keine gültige Prämio-Datei.");return;}keepBackup(KEY);S=upgrade(st);S.profile.onboarded=true;save();buildNav();render();toast("Backup eingespielt.");};fr0.readAsText(e.target.files[0]);e.target.value="";}
if(e.target.id==="photo"&&e.target.files&&e.target.files[0]){var rd=new FileReader();rd.onload=function(){var img=new Image();img.onload=function(){
var c=document.createElement("canvas"),s=160,m=Math.min(img.width,img.height);c.width=c.height=s;
c.getContext("2d").drawImage(img,(img.width-m)/2,(img.height-m)/2,m,m,0,0,s,s);S.profile.photo=c.toDataURL("image/jpeg",.82);save();renderAcc();};img.src=rd.result;};rd.readAsDataURL(e.target.files[0]);}});
/* ---------- Konto und Abgleich ---------- */
var AUTHM="up",AUTHE="";
function authHtml(ctx){var u=currentUser(),up=AUTHM==="up",ob=ctx==="ob";
var top=ob?'<div class="obh">Willkommen bei Prämio</div>':H(u?"Konto":(up?"Konto erstellen":"Anmelden"));
if(u)return top+'<p class="'+(ob?'obp':'note')+'">Angemeldet als <b style="color:var(--ink)">'+esc(u.email)+'</b>.</p>'+(ob?'<div class="obsp"></div><div class="btns"><button class="btn pri" data-a="obnext">Weiter</button></div>':'<div class="btns"><button class="btn" data-a="close">Schließen</button></div>');
var h=top+'<p class="'+(ob?'obp':'note')+'"'+(ob?'':' style="margin-top:-8px"')+'>Mit einem Konto sind deine Aktionen auf all deinen Geräten gleich und gehen nicht verloren. Später finden dich darüber auch deine Freunde.</p>';
h+='<div class="seg"><button data-a="authm" data-v="up" class="'+(up?'on':'')+'">Neu hier</button><button data-a="authm" data-v="in" class="'+(up?'':'on')+'">Ich habe ein Konto</button></div>';
h+='<label for="aem">E-Mail</label><input id="aem" type="email" autocomplete="email" inputmode="email" autocapitalize="off" value="'+esc(AUTHE)+'"><label for="apw">Passwort</label><input id="apw" type="password" autocomplete="'+(up?'new-password':'current-password')+'"'+(up?' placeholder="mindestens 8 Zeichen"':'')+'>';
h+='<p class="note" id="aerr" style="color:var(--no)" role="alert"></p>'+(ob?'<div class="obsp"></div>':'')+'<div class="btns"><button class="btn pri" id="abtn" data-a="auth" data-v="'+ctx+'">'+(up?'Konto erstellen':'Anmelden')+'</button></div>';
if(ob)h+='<div style="text-align:center;margin-top:14px"><button class="inl" style="color:var(--mu);font-weight:500" data-a="obnext">Erst mal ohne Konto ausprobieren</button></div>';
return h;}
async function doAuth(ctx){var em=document.getElementById("aem").value.trim(),pw=document.getElementById("apw").value,err=document.getElementById("aerr"),b=document.getElementById("abtn");AUTHE=em;
if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)){err.textContent="Bitte gib eine gültige E-Mail-Adresse ein.";return;}
if(!pw){err.textContent="Bitte gib ein Passwort ein.";return;}
if(AUTHM==="up"&&pw.length<8){err.textContent="Das Passwort braucht mindestens 8 Zeichen.";return;}
b.disabled=true;b.textContent="Einen Moment …";err.textContent="";
try{if(AUTHM==="up")await signUp(em,pw);else await signIn(em,pw);
var r=await syncAfterLogin();
if(ctx==="ob"){if(r==="remote"&&S.profile.onboarded){finishOb();toast("Willkommen zurück! Deine Daten sind da.");}else{OB++;renderOb();}}
else{closeSheet();toast(r==="remote"?"Angemeldet. Deine Daten aus dem Konto sind jetzt da.":"Angemeldet. Deine Daten sind jetzt in deinem Konto gesichert.");if(r!=="remote"&&S.profile.first)saveProfile(S.profile.first,S.profile.last).catch(function(e){console.warn(e);});}
}catch(e){err.textContent=niceError(e);b.disabled=false;b.textContent=AUTHM==="up"?"Konto erstellen":"Anmelden";}}
function finishOb(){S.profile.onboarded=true;save();var el=document.getElementById("ob");if(el){el.classList.add("out");setTimeout(function(){el.remove();},400);}buildNav();render();
if(currentUser()&&S.profile.first)saveProfile(S.profile.first,S.profile.last).catch(function(e){console.warn(e);});}
function accountHtml(){var cu=currentUser(),h=sec("Konto")+'<div class="grp">';
if(!cu)return h+'<button class="it" data-a="login"><span class="ico ac">'+ic("acc")+'</span><div class="m"><div class="t">Anmelden oder Konto erstellen</div><div class="s">Damit deine Aktionen auf allen Geräten gleich sind</div></div><span class="chev">'+ic("chev",18)+'</span></button></div>';
var sy=S._sync||{},st=sy.dirty?(navigator.onLine?"Wird gespeichert …":"Offline, wird später abgeglichen"):"Mit deinem Konto abgeglichen";
return h+'<div class="it flat"><span class="ico ac">'+ic("acc")+'</span><div class="m"><div class="t">'+esc(cu.email)+'</div><div class="s">'+st+'</div></div></div>'+
'<button class="it" data-a="logout" data-confirm="1"><span class="ico">'+ic("arrow")+'</span><div class="m"><div class="t" data-lbl>Abmelden</div><div class="s">Deine Daten bleiben im Konto und verschwinden von diesem Gerät</div></div></button>'+
'<button class="it" data-a="delacc" data-confirm="1"><span class="ico danger">'+ic("x")+'</span><div class="m"><div class="t danger" data-lbl>Konto löschen</div><div class="s">Löscht dein Konto und alles darin endgültig</div></div></button></div>';}
function backupLocal(why){try{localStorage.setItem(KEY+"-"+why+"-"+Date.now(),JSON.stringify(S));}catch(e){}}
/* Zwei Stände zusammenführen: der aus der Cloud gewinnt, Aktionen, die nur hier existieren, bleiben erhalten */
function mergeRemote(rem){var loc=pickPrivate(S),d=rem.data||{},added=0;applyRemote(rem);
var ids={};S.items.forEach(function(i){ids[i.id]=1;});(loc.items||[]).forEach(function(i){if(!ids[i.id]){S.items.push(i);added++;}});
var hk={};S.profile.history.forEach(function(x){hk[(x.bank||"").toLowerCase()+"|"+x.closed]=1;});((loc.profile||{}).history||[]).forEach(function(x){if(!hk[(x.bank||"").toLowerCase()+"|"+x.closed]){S.profile.history.push(x);added++;}});
if(added){S._sync.dirty=true;writeJSON(KEY,S);schedulePush();}return added;}
function applyRemote(rem){var d=rem.data||{};PRIVATE_KEYS.forEach(function(k){if(d[k]!==undefined)S[k]=d[k];});
var P=S.profile=S.profile||{};["helped","done","added","donated","active"].forEach(function(k){P[k]=P[k]||{};});P.history=P.history||[];S.items=S.items||[];S.known=S.known||{};S.used=S.used||{};
S._sync={uid:currentUser().id,version:rem.version,dirty:false};writeJSON(KEY,S);buildNav();}
async function syncAfterLogin(){var u=currentUser();if(!u)return null;var rem=await pull(),sy=S._sync||{};
if(rem&&rem.data){if(sy.uid===u.id&&sy.version===rem.version){if(sy.dirty)await pushNow();return "same";}
if(sy.uid&&sy.uid!==u.id){backupLocal("anderes-konto");applyRemote(rem);}else{backupLocal("vor-abgleich");mergeRemote(rem);}return "remote";}
S._sync={uid:u.id,version:0,dirty:true};writeJSON(KEY,S);await pushNow();return "local";}
/* CHANGES zählt jede Änderung. Nur wenn sich während des Hochladens nichts geändert hat, gilt der Stand als abgeglichen. */
var PUSH_T=null,PUSH_BUSY=false,CHANGES=0;
function schedulePush(){clearTimeout(PUSH_T);PUSH_T=setTimeout(pushNow,1200);}
async function pushNow(){var u=currentUser();if(!u||!S._sync||S._sync.uid!==u.id||!S._sync.dirty)return;if(PUSH_BUSY){schedulePush();return;}if(!navigator.onLine)return;
var gen=CHANGES;PUSH_BUSY=true;try{var r=await push(JSON.parse(JSON.stringify(pickPrivate(S))),S._sync.version);
if(r.conflict){var rem=await pull();if(rem){backupLocal("konflikt");mergeRemote(rem);if(document.getElementById("ov").classList.contains("hide"))render();toast("Auf einem anderen Gerät wurde inzwischen etwas geändert. Die Stände wurden zusammengeführt.");}}
else if(r.ok){S._sync.version=r.version;if(CHANGES===gen)S._sync.dirty=false;else schedulePush();writeJSON(KEY,S);if(tab==="acc"&&document.getElementById("ov").classList.contains("hide"))renderAcc();}}
catch(e){console.warn("Abgleich fehlgeschlagen",e);}
finally{PUSH_BUSY=false;}}
/* Nach Rückkehr in die App: neueren Stand aus der Cloud holen */
async function refreshFromCloud(){var u=currentUser();if(!u||!S._sync||S._sync.dirty||!navigator.onLine)return;
try{var rem=await pull();if(rem&&rem.version!==S._sync.version){applyRemote(rem);if(document.getElementById("ov").classList.contains("hide"))render();}}catch(e){console.warn(e);}}
function wipeLocal(){try{Object.keys(localStorage).forEach(function(k){if(k===KEY||k.indexOf(KEY+"-")===0)localStorage.removeItem(k);});}catch(e){}}
async function doLogout(){try{if(S._sync&&S._sync.dirty)await pushNow();}catch(e){}
if(S._sync&&S._sync.dirty&&!confirm("Ein paar Änderungen konnten noch nicht hochgeladen werden und gehen beim Abmelden verloren. Trotzdem abmelden?"))return;
await signOut().catch(function(){});wipeLocal();location.reload();}
async function doDelete(){try{await deleteAccount();wipeLocal();location.reload();}catch(e){toast(niceError(e));}}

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
initAuth(function(ev){if(ev==="SIGNED_OUT"&&S._sync&&S._sync.uid){wipeLocal();location.reload();}}).then(function(u){if(u)return syncAfterLogin().then(function(r){if(r==="remote"&&document.getElementById("ov").classList.contains("hide"))render();});}).catch(function(e){console.warn("Konto",e);});
window.addEventListener("online",function(){pushNow();});
document.addEventListener("visibilitychange",function(){if(!document.hidden)refreshFromCloud();});

show("cal");if(!S.profile.onboarded){OB=0;OBD={};document.getElementById("ob").classList.remove("hide");renderOb();}
/* Spruch beim Start: erst groß in der Mitte, dann dockt er oben im Kalender an */
function dock(){if(DOCKED)return;DOCKED=true;var sp=document.getElementById("splash"),src=document.getElementById("sq"),dst=document.querySelector("#p-cal .qt");
if(!sp)return;if(!S.profile.onboarded){if(dst)dst.classList.remove("wait");sp.classList.add("go");src.style.transition="opacity .5s";src.style.opacity="0";setTimeout(function(){sp.remove();},700);return;}if(!dst||tab!=="cal"||matchMedia("(prefers-reduced-motion: reduce)").matches){if(dst)dst.classList.remove("wait");sp.remove();return;}
window.scrollTo(0,0);var a=src.getBoundingClientRect(),b=dst.getBoundingClientRect(),k=Math.min(b.width/a.width,b.height/a.height);
var dx=(b.left+b.width/2)-(a.left+a.width/2),dy=(b.top+b.height/2)-(a.top+a.height/2);
src.style.animation="none";src.style.transition="transform .75s cubic-bezier(.65,0,.25,1)";
requestAnimationFrame(function(){sp.classList.add("go");src.style.transform="translate("+dx+"px,"+dy+"px) scale("+k+")";});
setTimeout(function(){dst.classList.remove("wait");src.style.transition="opacity .25s";src.style.opacity="0";},760);
setTimeout(function(){sp.remove();},1050);}
function ready(){var wait=Math.max(0,1300-(Date.now()-T0));setTimeout(dock,wait);}
if(document.fonts&&document.fonts.ready)Promise.race([document.fonts.ready,new Promise(function(r){setTimeout(r,2500);})]).then(ready);else ready();
