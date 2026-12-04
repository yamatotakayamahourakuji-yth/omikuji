/* 2027年版の直接抽選。景品の当たり判定と演出は未接続。 */
(() => {
  'use strict';
  const data = window.OMIKUJI_2027_DATA;
  const byId = id => document.getElementById(id);
  const reviewMode = new URLSearchParams(window.location.search).get('preview') === 'results';
  let drawn = false;
  let currentIndex = 0;

  // 現行ページの外部見取り図が取得できない場合は、同じ既存リポジトリの見取り図を使う。
  byId('templeMap').addEventListener('error', () => {
    byId('templeMap').src = '../image/3mitorizu.jpg';
  }, { once: true });

  // 同じ名称に複数の図案がある場合も、既存54運勢のご縁仏との対応で選ぶ。
  function cardsFor(result) {
    const names = result.god === '日天・月天' ? ['日天', '月天'] : [result.god];
    return names.map(name => data.cards.find(card => card.variant === 'normal' && card.name === name));
  }

  function weightedRandom(list, random = Math.random) {
    const total = list.reduce((sum, result) => sum + (result.weight || 0), 0);
    let value = random() * total;
    for (const result of list) {
      if (value < result.weight) return result;
      value -= result.weight;
    }
    return list[list.length - 1];
  }

  function showScreen() {
    byId('omikujiScreen').hidden = false;
    byId('previewNavigation').hidden = !reviewMode;
    byId('drawArea').hidden = reviewMode;
    byId('instructions').hidden = reviewMode;
    if (reviewMode) renderResult(data.results[currentIndex], false);
  }

  function templePhoto(src, label) {
    const figure = document.createElement('figure');
    figure.className = 'temple-item';
    const img = document.createElement('img');
    img.src = src;
    img.alt = label;
    img.loading = 'lazy';
    const caption = document.createElement('figcaption');
    caption.className = 'temple-label';
    caption.textContent = label;
    figure.append(img, caption);
    return figure;
  }

  function renderResult(result, focus = true) {
    const cards = cardsFor(result);
    if (cards.some(card => !card)) throw new Error('対応するご縁仏の画像が見つかりません。');

    byId('resultNumber').textContent = `${result.number}番`;
    byId('resultFortune').textContent = result.fortune;
    byId('resultMessage').textContent = result.message;
    byId('godName').textContent = result.god;
    byId('godReading').textContent = `(${result.godReading})`;
    byId('godNumber').textContent = `ご縁仏の番号: ${cards.map(card => card.number).join('・')}`;
    const figures = cards.map(card => {
      const figure = document.createElement('figure');
      figure.className = 'deity-card';
      const link = document.createElement('a');
      link.href = card.full;
      link.target = '_blank';
      link.rel = 'noopener';
      link.setAttribute('aria-label', `${card.number} ${card.name}の画像を拡大`);
      const img = document.createElement('img');
      img.src = card.src;
      img.alt = `${card.number} ${card.name}`;
      img.width = 768;
      img.height = 1376;
      img.addEventListener('error', () => {
        byId('resultStatus').textContent = 'ご縁仏の画像を読み込めませんでした。運勢の結果は上に表示されています。';
      }, { once: true });
      link.append(img);
      const caption = document.createElement('figcaption');
      caption.textContent = `${card.number} ${card.name}`;
      figure.append(link, caption);
      return figure;
    });
    byId('deityCards').replaceChildren(...figures);
    byId('templePhotos').replaceChildren();
    if (result.godNumber <= 5) {
      byId('worshipTitle').textContent = '薬師堂で参拝されまして、より深いご利益をお授かりください。ご縁仏の配置は画面一番下を参照ください。';
      byId('templePhotos').append(templePhoto('../image/1yakushidou.jpg', '薬師堂'));
    } else if (result.godNumber <= 9) {
      byId('worshipTitle').textContent = '光龍閣で参拝されまして、より深いご利益をお授かりください。ご縁仏の配置は画面一番下を参照ください。';
      byId('templePhotos').append(templePhoto('../image/2kouryuukaku.jpg', '光龍閣'));
    } else {
      byId('worshipTitle').textContent = 'ご縁仏を参拝されまして、より深いご利益をお授かりください。ご縁仏の配置は画面一番下を参照ください。';
    }
    byId('resultCard').hidden = false;
    byId('worshipGuide').hidden = false;
    byId('resultStatus').textContent = '';
    byId('finishBtn').hidden = false;
    if (reviewMode) {
      byId('previewCounter').textContent = `${currentIndex + 1} / ${data.results.length}`;
      byId('prevBtn').disabled = currentIndex === 0;
      byId('nextBtn').disabled = currentIndex === data.results.length - 1;
    }
    if (focus) byId('resultCard').focus();
  }

  byId('drawBtn').addEventListener('click', () => {
    if (drawn || reviewMode) return;
    drawn = true;
    byId('drawBtn').disabled = true;
    try {
      renderResult(weightedRandom(data.results));
      byId('drawArea').hidden = true;
      byId('instructions').hidden = true;
    } catch (error) {
      byId('resultStatus').textContent = error.message;
      // エラー時に抽選を繰り返さず、設定の修正を待つ。
    }
  });

  byId('prevBtn').addEventListener('click', () => {
    if (!reviewMode || currentIndex === 0) return;
    currentIndex--;
    renderResult(data.results[currentIndex], false);
  });
  byId('nextBtn').addEventListener('click', () => {
    if (!reviewMode || currentIndex === data.results.length - 1) return;
    currentIndex++;
    renderResult(data.results[currentIndex], false);
  });
  byId('finishBtn').addEventListener('click', () => {
    byId('finishBtn').hidden = true;
    byId('resultCard').hidden = true;
    byId('worshipGuide').hidden = true;
    byId('previewNavigation').hidden = true;
    byId('finishMessage').hidden = false;
  });

  showScreen();
})();
