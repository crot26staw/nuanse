export const cosmetics = {
  lipstick: {
    label: 'Помада', name: 'Губная помада', strength: 70,
    shades: [
      ['Пыльная роза', '#B66D78', 'Мягкий розовый с тёплым подтоном'],
      ['Розовый шёлк', '#D18C96', 'Светлый розовый с холодным подтоном'],
      ['Терракота', '#B45D44', 'Тёплый кирпично-красный'],
      ['Алый мак', '#BD3F4A', 'Яркий красный с нейтральным подтоном'],
      ['Спелая вишня', '#8F374D', 'Глубокий ягодный красный'],
      ['Сливовое вино', '#6D384D', 'Тёмный сливовый с холодным подтоном']
    ]
  },
  foundation: {
    label: 'Тональный крем', name: 'Тональный крем', strength: 58,
    shades: [
      ['Фарфор', '#F3D8C6', 'Светлый тон с розовым подтоном'],
      ['Слоновая кость', '#EACBAC', 'Светлый тон с нейтральным подтоном'],
      ['Бежевый песок', '#D3AE8A', 'Средний бежевый с золотистым подтоном'],
      ['Золотистый мёд', '#B88961', 'Тёплый медовый тон'],
      ['Карамель', '#996847', 'Насыщенный тон с тёплым подтоном'],
      ['Какао', '#704935', 'Глубокий коричневый с нейтральным подтоном']
    ]
  },
  brows: {
    label: 'Тушь для бровей', name: 'Тушь для бровей', strength: 65,
    shades: [
      ['Светлый лён', '#B09A7A', 'Мягкий оттенок для светлых бровей'],
      ['Тауп', '#8C7768', 'Пепельно-коричневый тон'],
      ['Орех', '#916747', 'Тёплый орехово-коричневый'],
      ['Каштан', '#75503F', 'Насыщенный каштановый'],
      ['Эспрессо', '#4E3934', 'Глубокий тёмно-коричневый'],
      ['Графит', '#39363A', 'Холодный тёмно-серый']
    ]
  }
};

// MediaPipe Face Mesh indices in perimeter order. Inner rings preserve bare features.
const oval = [10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109];
const lipOutline = [61,185,40,39,37,0,267,269,270,409,291,375,321,405,314,17,84,181,91,146];
const mouth = [78,191,80,81,82,13,312,311,310,415,308,324,318,402,317,14,87,178,88,95];
const leftEye = [33,7,163,144,145,153,154,155,133,173,157,158,159,160,161,246];
const rightEye = [263,249,390,373,374,380,381,382,362,398,384,385,386,387,388,466];
const leftBrow = [46,53,52,65,55,107,66,105,63,70];
const rightBrow = [276,283,282,295,285,336,296,334,293,300];

function shape(landmarks, rings, view) {
  const path = new Path2D();
  for (const ring of rings) {
    const points = ring.map(index => {
      const {x,y} = landmarks[index];
      return [view.x + (view.mirror ? 1 - x : x) * view.width, view.y + y * view.height];
    });
    let previous = points[points.length - 1];
    path.moveTo((previous[0] + points[0][0]) / 2, (previous[1] + points[0][1]) / 2);
    for (let i = 0; i < points.length; i++) {
      const current = points[i], next = points[(i + 1) % points.length];
      path.quadraticCurveTo(current[0], current[1], (current[0] + next[0]) / 2, (current[1] + next[1]) / 2);
    }
    path.closePath();
  }
  return path;
}
const layers = {
  foundation: { rings: [oval, leftEye, rightEye, lipOutline, leftBrow, rightBrow], blur: .014, blends: [['color', .52], ['soft-light', .33], ['source-over', .34]] },
  brows: { rings: [leftBrow, rightBrow], blur: .005, blends: [['color', .62], ['multiply', .34], ['source-over', .25]] },
  lipstick: { rings: [lipOutline, mouth], blur: .0028, blends: [['color', .85], ['multiply', .48], ['source-over', .26]] }
};
export function drawMakeup(ctx, landmarks, view, selections) {
  const faceWidth = Math.abs(landmarks[454].x - landmarks[234].x) * view.width;
  for (const [product, layer] of Object.entries(layers)) {
    const {index, strength} = selections[product];
    if (index === null || !strength) continue;
    const path = shape(landmarks, layer.rings, view);
    ctx.save();
    ctx.fillStyle = cosmetics[product].shades[index][1];
    ctx.filter = 'blur(' + Math.max(.25, faceWidth * layer.blur).toFixed(2) + 'px)';
    for (const [mode, amount] of layer.blends) {
      ctx.globalCompositeOperation = mode;
      ctx.globalAlpha = amount * strength / 100;
      ctx.fill(path, 'evenodd');
    }
    ctx.restore();
  }
}
