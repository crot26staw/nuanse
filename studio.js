import {cosmetics, drawMakeup} from './makeup.js';
import {getTracker} from './tracker.js';

const byId = id => document.getElementById(id);
const icon = name => '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
const mirror = byId('mirror'), surface = byId('surface'), portrait = byId('portrait'), video = byId('camera-video');
const ctx = surface.getContext('2d', {alpha:false});
const selections = Object.fromEntries(Object.entries(cosmetics).map(([id, product]) => [id, {
  index: id === 'lipstick' ? 0 : null, strength: product.strength
}]));
let active = 'lipstick', compare = false, expanded = false;
let cameraMode = 'demo', attempt = 0, stream = null, frameRequest = 0, face = null, demoFace = null;
let detector = null, previousTime = -1, foundFace = null;
surface.hidden = true;

function updatePalette() {
  const product = cosmetics[active], selection = selections[active];
  for (const tile of byId('products').children) tile.setAttribute('aria-pressed', tile.dataset.product === active);
  const swatches = byId('swatches');
  swatches.replaceChildren(...product.shades.map(([name,color], index) => {
    const button = document.createElement('button');
    button.className = 'swatch';
    button.title = name;
    button.style.setProperty('--swatch', color);
    button.setAttribute('aria-label', name);
    button.setAttribute('aria-pressed', index === selection.index);
    button.innerHTML = '<span class="swatch-color">' + icon('check') + '</span>';
    button.addEventListener('click', () => {
      selection.index = index;
      updatePalette();
      swatches.children[index].focus({preventScroll:true});
      draw();
    });
    return button;
  }));
  const shade = product.shades[selection.index];
  byId('shade-code').textContent = shade ? String(selection.index + 1).padStart(2,'0') : '—';
  byId('shade-name').textContent = shade ? shade[0] : 'Без оттенка';
  byId('shade-description').textContent = shade ? shade[2] : 'Выберите цвет, чтобы нанести средство';
  byId('strength').value = selection.strength;
  updateStrength();
  byId('reset').disabled = Object.values(selections).every(item => item.index === null);
}
function updateStrength() {
  const value = selections[active].strength + '%';
  byId('percentage').value = value;
  byId('strength').style.setProperty('--amount', value);
  byId('strength').setAttribute('aria-valuetext', value);
}
for (const [id,product] of Object.entries(cosmetics)) {
  const tile = document.createElement('button');
  tile.className = 'product';
  tile.dataset.product = id;
  tile.setAttribute('aria-label',product.name);
  tile.innerHTML = '<img src="./assets/' + id + '.jpg" alt=""><span>' + product.label + '</span><i>' + icon('check') + '</i>';
  tile.addEventListener('click', () => {
    active = id;
    if (selections[id].index === null) selections[id].index = 0;
    updatePalette();
    draw();
  });
  byId('products').append(tile);
}
byId('strength').addEventListener('input', event => {
  selections[active].strength = +event.target.value;
  updateStrength();
  draw();
});
byId('reset').addEventListener('click', () => {
  for (const [id,selection] of Object.entries(selections)) {
    selection.index = null;
    selection.strength = cosmetics[id].strength;
  }
  updatePalette();
  if (compare) toggleComparison();
  draw();
  byId('announcement').textContent = 'Макияж снят со всех зон лица';
});
function toggleComparison() {
  compare = !compare;
  byId('compare').setAttribute('aria-pressed', compare);
  byId('comparison').hidden = !compare;
  draw();
}
byId('compare').addEventListener('click', toggleComparison);
byId('split-position').addEventListener('input', event => {
  byId('comparison').style.setProperty('--split', event.target.value + '%');
  draw();
});

function draw() {
  const live = cameraMode === 'live';
  const input = live ? video : portrait;
  const w = live ? video.videoWidth : portrait.naturalWidth;
  const h = live ? video.videoHeight : portrait.naturalHeight;
  if (!w || !h || (live && video.readyState < 2)) return;
  const bounds = mirror.getBoundingClientRect();
  const density = Math.min(window.devicePixelRatio || 1, 1.65, 1440 / Math.max(bounds.width, bounds.height));
  const width = Math.max(1,Math.round(bounds.width * density)), height = Math.max(1,Math.round(bounds.height * density));
  if (surface.width !== width || surface.height !== height) {
    surface.width = width;
    surface.height = height;
  }
  const scale = (expanded ? Math.min : Math.max)(width / w, height / h);
  const view = {width:w*scale, height:h*scale, x:(width-w*scale)/2, y:(height-h*scale)*(expanded || live ? .5 : .43), mirror:live};
  ctx.fillStyle = '#2c2429';
  ctx.fillRect(0,0,width,height);
  ctx.save();
  if (live) {ctx.translate(width,0);ctx.scale(-1,1);}
  ctx.drawImage(input,view.x,view.y,view.width,view.height);
  ctx.restore();
  const landmarks = live ? face : demoFace;
  if (landmarks) {
    ctx.save();
    if (compare) {
      const split = width * +byId('split-position').value / 100;
      ctx.beginPath();ctx.rect(split,0,width-split,height);ctx.clip();
    }
    drawMakeup(ctx,landmarks,view,selections);
    ctx.restore();
  }
  surface.hidden = false;
}
new ResizeObserver(draw).observe(mirror);
portrait.addEventListener('load',draw);
async function loadDemo() {
  try {
    const response = await fetch('./assets/model-points.json');
    if (!response.ok) throw Error();
    demoFace = (await response.json()).map(([x,y])=>({x,y}));
    await portrait.decode();
    draw();
  } catch {
    if (cameraMode === 'demo') message('Демо-модель не загрузилась. Обновите страницу или включите камеру.');
  }
}
function message(text) {
  const node = byId('camera-message');
  if (node.textContent !== text) node.textContent = text;
  node.hidden = !text;
}
function setMode(mode) {
  cameraMode = mode;
  mirror.classList.toggle('live', mode === 'live');
  const label = {demo:'Демо-модель',starting:'Подключение',live:'Камера включена'}[mode];
  byId('mode-label').textContent = label;
  byId('toggle-camera').innerHTML = icon(mode === 'demo' ? 'camera' : 'stop') + '<span>' +
    {demo:'Включить камеру',starting:'Отменить',live:'Выключить камеру'}[mode] + '</span>';
}
function stopCamera(note = '') {
  ++attempt;
  cancelAnimationFrame(frameRequest);
  if (stream) stream.getTracks().forEach(track=>track.stop());
  stream = null;
  video.pause();
  video.srcObject = null;
  previousTime = -1;
  foundFace = null;
  face = null;
  setMode('demo');
  message(note);
  draw();
}
function cameraError(error, stage) {
  if (stage === 'tracking') return 'Не удалось запустить распознавание лица. Обновите страницу или попробуйте другой браузер.';
  switch (error.name) {
    case 'NotAllowedError': case 'SecurityError':
      return 'Доступ к камере закрыт. Разрешите его в настройках сайта или откройте страницу в отдельной вкладке.';
    case 'NotFoundError': case 'OverconstrainedError':
      return 'Камера не найдена. Подключите её или продолжите примерку на модели.';
    case 'NotReadableError': case 'AbortError':
      return 'Камера недоступна. Закройте приложение, которое использует камеру, и попробуйте снова.';
    default: return 'Камера не запустилась. Проверьте подключение и повторите попытку.';
  }
}
async function startCamera() {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    message('Для доступа к камере откройте страницу по HTTPS или на localhost в браузере.');
    return;
  }
  const generation = ++attempt;
  setMode('starting');
  message('Разрешите браузеру доступ к камере.');
  let stage = 'camera';
  try {
    const acquired = await navigator.mediaDevices.getUserMedia({audio:false,video:{
      facingMode:{ideal:'user'},width:{ideal:960},height:{ideal:720},frameRate:{ideal:24,max:30}
    }});
    if (generation !== attempt) {acquired.getTracks().forEach(track=>track.stop()); return;}
    stream = acquired;
    for (const track of acquired.getVideoTracks()) {
      track.addEventListener('ended', () => {
        if (generation === attempt) stopCamera('Камера отключилась. Подключите её и включите примерку снова.');
      },{once:true});
    }
    video.srcObject = acquired;
    await video.play();
    if (generation !== attempt) return;
    stage = 'tracking';
    message('Загружаем модель распознавания лица…');
    detector = await getTracker();
    if (generation !== attempt) return;
    setMode('live');
    previousTime = -1;
    updateFrame();
  } catch (error) {
    if (generation === attempt) stopCamera(cameraError(error, stage));
  }
}
function updateFrame() {
  if (cameraMode !== 'live') return;
  if (video.readyState >= 2 && video.currentTime !== previousTime) {
    previousTime = video.currentTime;
    try {
      face = detector.detectForVideo(video,performance.now()).faceLandmarks[0] ?? null;
      if (Boolean(face) !== foundFace) {
        foundFace = Boolean(face);
        message(foundFace ? '' : 'Посмотрите в камеру, чтобы примерить макияж.');
      }
      draw();
    } catch (error) {
      stopCamera(cameraError(error,'tracking'));
      return;
    }
  }
  frameRequest = requestAnimationFrame(updateFrame);
}
byId('toggle-camera').addEventListener('click', () => {if (cameraMode === 'demo') startCamera(); else stopCamera();});
window.addEventListener('pagehide', () => stopCamera());
document.addEventListener('visibilitychange', () => {
  if (document.hidden && cameraMode !== 'demo') stopCamera('Камера выключена. Нажмите кнопку, чтобы продолжить.');
});
function toggleExpand() {
  expanded = !expanded;
  mirror.classList.toggle('expanded',expanded);
  document.body.classList.toggle('expanded',expanded);
  const toggle = byId('expand');
  const label = expanded ? 'Свернуть зеркало' : 'Развернуть зеркало';
  toggle.setAttribute('aria-label',label);
  toggle.title = label;
  toggle.setAttribute('aria-pressed',expanded);
  toggle.innerHTML = icon(expanded ? 'close' : 'expand');
  for (const el of document.querySelectorAll('.masthead,.intro,.privacy,.palette')) el.inert = expanded;
  draw();
  toggle.focus({preventScroll:true});
}
byId('expand').addEventListener('click',toggleExpand);
document.addEventListener('keydown',e => {if(e.key === 'Escape' && expanded) toggleExpand();});
const dialog = byId('instructions');
byId('open-help').addEventListener('click',()=>dialog.showModal());
dialog.querySelectorAll('button').forEach(button=>button.addEventListener('click',()=>dialog.close()));
dialog.addEventListener('click',e=>{if(e.target === dialog) dialog.close();});
updatePalette();
loadDemo();
