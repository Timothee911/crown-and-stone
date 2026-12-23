/* Moteurs web anciens (certains Huawei) : ils ne connaissent pas « :has() » ni « inset ». On leur réécrit la feuille de style, dans le même ordre
   et avec la même priorité, et des classes suivent l'état de la page. Les navigateurs récents ne passent pas par ici. */
(function () {
  let ok = false; try { ok = CSS.supports('selector(:has(*))') && CSS.supports('inset', '0'); } catch (e) { }
  if (ok) return;
  const link = document.querySelector('link[rel="stylesheet"]'), R = []; if (!link) return;
  function rewrite(css) {
    css = css.replace(/([;{\s])inset:\s*([^;}]+)/g, (m, a, v) => { const p = v.trim().match(/(?:[^\s(]+\([^)]*(?:\([^)]*\)[^)]*)*\)|\S+)/g) || ['0'], [t, r = t, b = t, l = r] = p; return `${a}top: ${t}; right: ${r}; bottom: ${b}; left: ${l}`; });
    let i; while ((i = css.indexOf(':has(')) >= 0) {
      let e = i + 5, d = 1; for (; d && e < css.length; e++) d += css[e] === '(' ? 1 : css[e] === ')' ? -1 : 0;
      let s = i, q = 0; for (; s > 0; s--) { const c = css[s - 1]; if (c === ')') q++; else if (c === '(') { if (!q) break; q--; } else if (!q && /[\s,>+~{}]/.test(c)) break; }
      const who = css.slice(s, i), arg = css.slice(i + 5, e - 1); let n = R.findIndex(r => r[0] === who && r[1] === arg); if (n < 0) n = R.push([who, arg]) - 1;
      const ids = (arg.match(/#/g) || []).length, cls = (arg.match(/\.[a-z]|\[|:(?!not)/g) || []).length;
      css = css.slice(0, i) + ':not(#zz)'.repeat(ids) + ('.has-' + n).repeat(Math.max(1, cls)) + css.slice(e);
    }
    return css.replace(/url\((['"]?)(?!data:|https?:|#)/g, 'url($1css/');
  }
  function follow() {
    R.forEach(([who, arg], n) => { for (const el of document.querySelectorAll(who.replace(/\.has-\d+/g, '') || '*')) el.classList.toggle('has-' + n, !!el.querySelector(arg)); });
  }
  const x = new XMLHttpRequest(); x.open('GET', link.href, false); // avant le premier affichage
  try { x.send(); } catch (e) { return; } if (x.status !== 200) return;
  const st = document.createElement('style'); st.textContent = rewrite(x.responseText); link.after(st); link.disabled = true; link.remove();
  const start = () => { follow(); const o = new MutationObserver(l => { if (l.some(m => !(m.target.closest && m.target.closest('#labels')))) follow(); }); o.observe(document.getElementById('app') || document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden'] }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
