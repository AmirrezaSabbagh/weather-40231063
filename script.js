'use strict';
// تنظیمات سرویس واقعی و کلیدهای مستقل حافظه مرورگر.
const GEO_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast';
const TTL = 30 * 60 * 1000;
const PREFIX = 'my-city-weather:';
const $ = id => document.getElementById(id); // دسترسی کوتاه به عنصر دارای شناسه.
const ui = { form:$('search-form'), city:$('city'), search:$('search-button'), unit:$('unit'), message:$('message'), results:$('results'), resultsSection:$('results-section'), recent:$('recent'), recentSection:$('recent-section'), empty:$('empty'), weather:$('weather'), current:$('current'), forecast:$('forecast'), source:$('source') };
// نگاشت مشترک تمام کدهای جدول استاد برای هوای فعلی و پیش‌بینی.
const groups = [
  {codes:[0], text:'صاف', icon:'☀️', night:'🌙'},
  {codes:[1,2], text:'کمی ابری', icon:'🌤️', night:'☁️'},
  {codes:[3], text:'ابری', icon:'☁️'},
  {codes:[45,48], text:'مه', icon:'🌫️'},
  {codes:[51,53,55,56,57], text:'نم‌نم باران', icon:'🌦️'},
  {codes:[61,63,65,66,67], text:'باران', icon:'🌧️'},
  {codes:[71,73,75,77], text:'برف', icon:'❄️'},
  {codes:[80,81,82], text:'رگبار باران', icon:'🌧️'},
  {codes:[85,86], text:'رگبار برف', icon:'🌨️'},
  {codes:[95,96,99], text:'رعد و برق', icon:'⛈️'}
];
let busy = false;
let active = null;
let unit = readStorage(PREFIX+'unit') === 'F' ? 'F' : 'C';
let recents = readStorage(PREFIX+'recent');
recents = Array.isArray(recents) ? recents.filter(validCity).slice(0,5) : [];
const numberFormat = new Intl.NumberFormat('fa-IR', {maximumFractionDigits:1});
const weekdays = new Intl.DateTimeFormat('fa-IR', {weekday:'long', timeZone:'UTC'});
const dates = new Intl.DateTimeFormat('fa-IR', {month:'short', day:'numeric', timeZone:'UTC'});

// خواندن امن حافظه حتی اگر کاربر دسترسی به آن را مسدود کرده باشد.
function readStorage(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
// ذخیره اطلاعات؛ خطای ظرفیت یا دسترسی نباید اجرای سایت را متوقف کند.
function writeStorage(key,value) {
  try { localStorage.setItem(key,JSON.stringify(value)); return true; } catch { return false; }
}
// ساخت کلید از مختصات، مستقل از زبان یا عبارت جستجو.
function cityKey(city) { return PREFIX+'forecast:'+city.latitude+','+city.longitude; }
// بررسی حداقل اطلاعات لازم برای یک شهر.
function validCity(city) { return city && typeof city.name==='string' && Number.isFinite(city.latitude) && Number.isFinite(city.longitude); }
// قالب فارسی اعداد؛ مقدار null هرگز به اشتباه صفر نشان داده نمی‌شود.
function number(value) { return Number.isFinite(value) ? numberFormat.format(value) : '—'; }
// تبدیل دمای سلسیوس به واحد انتخابی بدون درخواست شبکه.
function temp(value) { return Number.isFinite(value) ? number(unit==='F' ? value*9/5+32 : value)+' °'+unit : '—'; }
// یک تابع مشترک برای ترجمه و نماد هر کد هوا.
function condition(code,isDay=1) {
  const item = groups.find(group => group.codes.includes(code)); // یافتن گروه مطابق جدول.
  return item ? {text:item.text, icon:isDay===0 && item.night ? item.night : item.icon} : {text:'نامشخص',icon:'❔'};
}
// رسم نمادهای ثابت SVG؛ رنگ و اندازه از CSS می‌آید و دادهٔ API وارد HTML نمی‌شود.
function drawIcon(target, icon) {
  const sun='<g class="sun"><circle cx="32" cy="32" r="11"/><path d="M32 10v6m0 32v6M10 32h6m32 0h6M16 16l4 4m24 24 4 4m0-32-4 4M20 44l-4 4"/></g>';
  const moon='<path class="moon" d="M43 40A19 19 0 0 1 24 13a20 20 0 1 0 27 27Z"/>';
  const cloud='<path class="cloud" d="M17 45a11 11 0 0 1-1-22 16 16 0 0 1 30-2 12 12 0 1 1 2 24Z"/>';
  const rain='<path class="rain-lines" d="m20 48-3 7m16-7-3 7m16-7-3 7"/>';
  const snow='<g class="snow-lines"><path d="M19 48v8m-3-6 6 4m0-4-6 4M43 48v8m-3-6 6 4m0-4-6 4"/></g>';
  const shapes={ '☀️':sun, '🌙':moon, '🌤️':'<g transform="translate(13 -6) scale(.8)">'+sun+'</g><g transform="translate(-5 9) scale(.9)">'+cloud+'</g>', '☁️':cloud, '🌫️':'<g transform="translate(5 -4) scale(.85)">'+cloud+'</g><path class="fog-lines" d="M12 45h40M17 52h30M24 59h16"/>', '🌦️':'<g transform="translate(19 -8) scale(.65)">'+sun+'</g><g transform="translate(0 1)">'+cloud+'</g>'+rain, '🌧️':cloud+rain, '❄️':'<g class="snow-lines"><path d="M32 8v48M11 20l42 24M11 44l42-24M24 13l8 8 8-8M24 51l8-8 8 8M12 29l11-3-3-11M52 35l-11 3 3 11M20 49l3-11-11-3M44 15l-3 11 11 3"/></g>', '🌨️':cloud+snow, '⛈️':cloud+'<path class="lightning" d="m32 43-7 11h8l-3 8 14-14h-9l4-5Z"/>', '❔':'<circle class="fog-lines" cx="32" cy="32" r="21"/><path class="fog-lines" d="M25 25a7 7 0 1 1 10 6q-3 2-3 6m0 7h.1"/>' };
  target.replaceChildren();
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 64 64'); svg.setAttribute('aria-hidden','true');
  svg.innerHTML=shapes[icon]||shapes['❔']; // فقط از شکل‌های ثابت تعریف شده در همین تابع استفاده می‌شود.
  target.append(svg);
}
// ساخت عنصر با textContent برای جلوگیری از تفسیر داده سرویس به عنوان HTML.
function element(tag,cls,content) {
  const el=document.createElement(tag);
  if(cls) el.className=cls;
  if(content!==undefined) el.textContent=content;
  return el;
}
// تنظیم پیام در خود صفحه و بدون پنجره alert.
function message(text='',type='info') {
  ui.message.textContent=text; ui.message.className='message '+type; ui.message.hidden=!text;
}
// هنگام انتظار، ارسال مجدد فرم و انتخاب‌های تکراری غیرفعال می‌شوند.
function setBusy(value) {
  busy=value; ui.search.disabled=value; ui.search.textContent=value?'در حال دریافت…':'جستجو';
  ui.form.setAttribute('aria-busy',String(value));
  for(const button of [...ui.results.querySelectorAll('button'),...ui.recent.querySelectorAll('button')]) button.disabled=value;
}
// ارسال GET با async/await، بررسی HTTP و مهلت انتظار برای شبکه کند.
async function getJSON(base,params) {
  const url = new URL(base);
  url.search = new URLSearchParams(params).toString();
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),15000); // پایان انتظار پس از ۱۵ ثانیه.
  try {
    const response=await fetch(url,{signal:controller.signal});
    if(!response.ok) throw new Error('HTTP '+response.status);
    const data=await response.json();
    if(!data || typeof data!=='object' || data.error) throw new Error('Invalid response');
    return data;
  } finally { clearTimeout(timer); }
}
// بررسی پاسخ پیش‌بینی برای جلوگیری از نمایش داده ناقص یا کش خراب.
function validWeather(data) {
  const current=data?.current, daily=data?.daily;
  if(!current || typeof current.time!=='string' || !daily) return false;
  const fields=['time','weather_code','temperature_2m_max','temperature_2m_min','precipitation_probability_max'];
  return fields.every(key=>Array.isArray(daily[key]) && daily[key].length>=7) && daily.time.slice(0,7).every(value=>typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)));
}
// خواندن کش هر شهر همراه زمان واقعی دریافت آن.
function cached(city) {
  const item=readStorage(cityKey(city));
  return item && Number.isFinite(item.savedAt) && item.savedAt<=Date.now() && validWeather(item.data) ? item : null;
}
// دریافت هوای زنده با تمام فیلدهای خواسته شده در صورت پروژه.
async function requestWeather(city) {
  const data=await getJSON(WEATHER_URL,{
    latitude:city.latitude, longitude:city.longitude,
    current:'temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day',
    daily:'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    timezone:'auto',forecast_days:7,temperature_unit:'celsius',wind_speed_unit:'kmh'
  });
  if(!validWeather(data)) throw new Error('Incomplete forecast');
  return data;
}
// نمایش فهرست نتیجه‌ها با نام شهر، استان و کشور.
function showResults(cities) {
  ui.results.replaceChildren();
  for(const city of cities) {
    const button=element('button','result'); button.type='button';
    button.append(element('strong','',city.name),element('small','',(city.admin1||'استان نامشخص')+'، '+(city.country||'کشور نامشخص')));
    button.addEventListener('click',()=>selectCity(city)); // انتخاب مستقیم مختصات نتیجه.
    button.disabled=busy; ui.results.append(button);
  }
  ui.resultsSection.hidden=false;
}
// حذف نتایج قبلی برای جلوگیری از انتخاب اشتباه.
function clearResults() { ui.results.replaceChildren(); ui.resultsSection.hidden=true; }
// مدیریت ارسال فرم با Enter یا کلیک؛ بدون بازخوانی صفحه.
async function search(event) {
  event.preventDefault();
  if(busy) return;
  const query=ui.city.value.trim();
  clearResults();
  if(!query) { message('لطفاً نام شهر را وارد کنید.','error'); ui.city.focus(); return; }
  setBusy(true); message('در حال جستجوی شهر…');
  try {
    const data=await getJSON(GEO_URL,{name:query,count:5,language:'fa'});
    const cities=Array.isArray(data.results)?data.results.filter(validCity):[];
    if(!cities.length) { message('شهری با این نام پیدا نشد','error'); return; }
    if(cities.length===1) { await loadWeather(cities[0]); }
    else { message(); showResults(cities); }
  } catch { message('جستجوی شهر انجام نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید. اگر شهر در تاریخچه است، آن را مستقیماً انتخاب کنید.','error'); }
  finally { setBusy(false); }
}
// انتخاب از نتایج یا تاریخچه بدون فراخوانی دوباره رابط جستجو.
async function selectCity(city) {
  if(busy) return;
  ui.city.value=city.name; clearResults(); setBusy(true);
  try { await loadWeather(city); } finally { setBusy(false); }
}
// ابتدا کش تازه، سپس API؛ در صورت شکست شبکه فقط کش همان شهر نمایش داده می‌شود.
async function loadWeather(city) {
  ui.city.value=city.name; message();
  const old=cached(city);
  if(old && Date.now()-old.savedAt<TTL) {
    present(city,old.data,old.savedAt,'cache'); return;
  }
  message('در حال دریافت آب‌وهوا…');
  let data;
  try { data=await requestWeather(city); }
  catch {
    if(old) {
      present(city,old.data,old.savedAt,'stale');
      message('دریافت اطلاعات جدید ناموفق بود. داده‌ی قدیمی همین شهر نمایش داده شده است.','warning');
    } else { message('دریافت آب‌وهوا ناموفق بود. اتصال اینترنت یا دسترسی سرویس را بررسی کنید.','error'); }
    return;
  }
  const savedAt=Date.now(); writeStorage(cityKey(city),{data,savedAt});
  present(city,data,savedAt,'live');
}
// ثبت پنج شهر آخر دیده‌شده بدون تکرار، به ترتیب آخرین بازدید.
function rememberCity(city) {
  recents=[city,...recents.filter(item=>cityKey(item)!==cityKey(city))].slice(0,5);
  writeStorage(PREFIX+'recent',recents); renderRecents();
}
// نمایش دکمه‌های تاریخچه، هر یک با اطلاعات خود شهر.
function renderRecents() {
  ui.recent.replaceChildren();
  for(const city of recents) {
    const button=element('button','',city.name+(city.country?'، '+city.country:''));
    button.type='button'; button.disabled=busy;
    button.title=[city.name,city.admin1,city.country].filter(Boolean).join('، ');
    button.addEventListener('click',()=>selectCity(city)); // مستقیماً دریافت هوای مختصات ذخیره شده.
    ui.recent.append(button);
  }
  ui.recentSection.hidden=recents.length===0;
}
// ثبت وضعیت صفحه و رندر اطلاعات همراه منبع آن.
function present(city,data,savedAt,source) {
  active={city,data,savedAt,source};
  message(); renderWeather(); rememberCity(city);
}
// نمایش داده و سن کش، بدون نسبت دادن داده قدیمی به زمان فعلی.
function renderSource() {
  if(!active) return;
  const age=Math.max(0,Math.floor((Date.now()-active.savedAt)/60000));
  ui.source.classList.toggle('stale',active.source==='stale');
  if(active.source==='stale') ui.source.textContent='⚠ داده‌ی قدیمی · '+number(age)+' دقیقه پیش دریافت شده است';
  else if(active.source==='cache') ui.source.textContent='داده از حافظه‌ی موقت · '+number(age)+' دقیقه پیش دریافت شده است';
  else ui.source.textContent='دریافت مستقیم از سرویس · '+number(age)+' دقیقه پیش';
}
// رندر کارت اصلی و تغییر کلاس روز/شب، بدون تنظیم رنگ در JavaScript.
function renderWeather() {
  const {city,data}=active, c=data.current, info=condition(c.weather_code,c.is_day);
  ui.empty.hidden=true; ui.weather.hidden=false;
  ui.current.classList.toggle('night',c.is_day===0); ui.current.classList.toggle('day',c.is_day!==0);
  $('location').textContent=[city.name,city.country].filter(Boolean).join('، ');
  const parts=c.time.split('T');
  const date=new Date(parts[0]+'T00:00:00Z');
  $('observed').textContent='زمان محلی داده: '+(!Number.isNaN(date.getTime())?dates.format(date):'—')+(parts[1]?'، '+parts[1].replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]):''); // زمان محلی خود شهر از API.
  $('day-label').textContent=c.is_day===0?'شب':'روز';
  $('temperature').textContent=temp(c.temperature_2m); $('feels').textContent=temp(c.apparent_temperature);
  $('humidity').textContent=Number.isFinite(c.relative_humidity_2m)?number(c.relative_humidity_2m)+'٪':'—';
  $('wind').textContent=Number.isFinite(c.wind_speed_10m)?number(c.wind_speed_10m)+' کیلومتر/ساعت':'—';
  $('condition').textContent=info.text; drawIcon($('current-icon'),info.icon);
  renderForecast(data.daily); renderSource();
}
// تولید کارت‌های روزانه با استفاده از اندیس یکسان آرایه‌های daily.
function renderForecast(daily) {
  ui.forecast.replaceChildren();
  for(let i=0;i<7;i++) {
    const date=new Date(daily.time[i]+'T00:00:00Z'), info=condition(daily.weather_code[i]);
    const card=element('article','forecast-card'+(i===0?' today':''));
    const head=element('div'); const time=element('time','',dates.format(date)); time.dateTime=daily.time[i];
    head.append(element('h3','',i===0?'امروز':weekdays.format(date)),time);
    const sky=element('div'); const symbol=element('span','forecast-symbol'); symbol.setAttribute('aria-hidden','true'); drawIcon(symbol,info.icon);
    sky.append(symbol,element('p','forecast-condition',info.text));
    const temps=element('div','temps');
    const high=element('span','high','بیشینه '), low=element('span','low','کمینه ');
    const max=element('strong','',temp(daily.temperature_2m_max[i])), min=element('strong','',temp(daily.temperature_2m_min[i]));
    max.dir='ltr'; min.dir='ltr'; high.append(max); low.append(min); temps.append(high,low);
    const chance=daily.precipitation_probability_max[i];
    card.append(head,sky,temps,element('p','rain','بارش: '+(Number.isFinite(chance)?number(chance)+'٪':'—')));
    ui.forecast.append(card);
  }
}
// به‌روزرسانی کنترل واحد و ذخیره انتخاب، مستقل از درخواست‌های شبکه.
function updateUnit() {
  ui.unit.classList.toggle('fahrenheit',unit==='F');
  ui.unit.setAttribute('aria-label',unit==='F'?'تغییر واحد دما به سلسیوس':'تغییر واحد دما به فارنهایت');
  ui.unit.setAttribute('aria-pressed',String(unit==='F'));
}
// تغییر واحد تمام دماهای موجود بدون درخواست جدید.
function toggleUnit() {
  unit=unit==='C'?'F':'C'; writeStorage(PREFIX+'unit',unit); updateUnit();
  if(active) renderWeather();
}
ui.form.addEventListener('submit',search);
ui.unit.addEventListener('click',toggleUnit);
updateUnit(); renderRecents();
setInterval(renderSource,60000); // تازه کردن سن داده نمایش داده‌شده در هر دقیقه.
