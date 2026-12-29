/**
 * ui/build-card.js — The 1200x630 picture of one build or a two-weapon comparison.
 *
 * `index.html?card=1#<build>` lays only this card over the page, for the build-link Worker to
 * photograph (cloudflare/build-links). Previews show it about 400px wide, so the
 * type is large. Open Sans is the closest font on the Worker's browser to the site's.
 */
const STYLE = `
.build-card{position:fixed;inset:0 auto auto 0;z-index:2147483647;width:1200px;height:630px;padding:38px 56px;overflow:hidden;box-sizing:border-box;
  background:var(--bg);color:var(--text);font-family:'Segoe UI','Open Sans',sans-serif}
.build-card .bc-top{display:flex;justify-content:space-between;align-items:baseline;font-size:27px;color:var(--muted)}
.build-card .bc-brand{letter-spacing:4px}
.build-card .bc-brand b{color:var(--accent)}
.build-card .bc-names{display:flex;align-items:baseline;gap:28px;height:128px;margin:4px 0 14px;font-size:96px;font-weight:700;line-height:128px;white-space:nowrap}
.build-card .bc-names small{font-size:36px;font-weight:400;color:var(--muted)}
.build-card .bc-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:18px}
.build-card .bc-box{background:var(--bg2);border:1px solid var(--border);border-radius:8px;padding:12px 20px 16px;white-space:nowrap}
.build-card .bc-label{font-size:25px;line-height:34px;letter-spacing:1px;text-transform:uppercase;color:var(--muted)}
.build-card .bc-value{font-size:42px;font-weight:700;line-height:50px}
.build-card .bc-value small{font-size:26px;font-weight:400;color:var(--muted)}
.build-card .bc-rating{text-align:right}
.build-card .bc-track{height:7px;background:var(--border)}
.build-card .bc-track i{display:block;height:100%;background:currentColor}
.build-card.one .bc-value{font-size:60px;line-height:90px}
.build-card.one .bc-names{font-size:104px}
`;
const COLORS = ['var(--accent)', 'var(--accent2)'];
const RATINGS = [['hipfire', 'Hipfire'], ['precision', 'Precision'], ['control', 'Control'], ['mobility', 'Mobility']];

function el(className, text = '', tag = 'div') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/**
 * @param {{name: string, detail: string, ratings: object, stats: [string, string|number, string][]}[]} builds
 *   One or two builds; `stats` lists the same labels in the same order for each.
 */
export function showBuildCard(builds) {
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.append(style);

  const card = el(`build-card${builds.length === 1 ? ' one' : ''}`);
  const brand = el('bc-brand');
  brand.append(el('', 'BF6', 'b'), ' / WEAPON ANALYZER');
  const top = el('bc-top');
  top.append(brand, el('', builds.length === 1 ? builds[0].detail : ''));

  const names = el('bc-names');
  builds.forEach((build, i) => {
    if (i) names.append(el('', 'vs', 'small'));
    const name = el('', build.name, 'span');
    name.style.color = COLORS[i];
    names.append(name);
  });

  const grid = el('bc-grid');
  for (const [key, label] of RATINGS) {
    const box = el('bc-box');
    box.append(el('bc-label', label));
    builds.forEach(({ ratings }, i) => {
      const value = el('bc-value bc-rating', ratings[key] ?? '—');
      const track = el('bc-track');
      const fill = el('', '', 'i');
      value.style.color = track.style.color = COLORS[i];
      fill.style.width = `${ratings[key] ?? 0}%`;
      track.append(fill);
      box.append(value, track);
    });
    grid.append(box);
  }
  builds[0].stats.forEach(([label], row) => {
    const box = el('bc-box');
    box.append(el('bc-label', label));
    builds.forEach(({ stats }, i) => {
      const [, shown, unit] = stats[row];
      const value = el('bc-value', shown);
      value.style.color = COLORS[i];
      if (shown !== '—') value.append(el('', ` ${unit}`, 'small'));
      box.append(value);
    });
    grid.append(box);
  });

  card.append(top, names, grid);
  document.body.append(card);
  // Long names shrink to fit rather than run off the card.
  const width = 1200 - 2 * 56;
  if (names.scrollWidth > width) {
    names.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(names).fontSize) * width / names.scrollWidth * 0.97)}px`;
  }
}
