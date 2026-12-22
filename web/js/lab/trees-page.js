// The page of the trees (trees.html): draws trees.js, finds words in them, and opens and closes them.

import { setTree, skillTree, frameTree } from './trees.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const label = (n) => `<b>${esc(n.name)}</b>${n.children.length ? ` <span class="count">${n.children.length}</span>` : ''}${n.note ? ` <span class="note">${esc(n.note)}</span>` : ''}`;
const branch = (n, open = false) => (n.children.length
  ? `<li><details${open ? ' open' : ''}><summary>${label(n)}</summary><ul>${n.children.map((c) => branch(c)).join('')}</ul></details></li>`
  : `<li class="leaf">${label(n)}</li>`);

const skills = skillTree();
const frame = frameTree();
$('sets').innerHTML = setTree().map((n) => branch(n)).join('');
$('skills').innerHTML = skills.map((n) => branch(n)).join('');
$('frame').innerHTML = branch(frame, true);
$('skills-count').textContent = `${skills.length} categories, ${skills.reduce((sum, c) => sum + c.children.length, 0)} skills`;
$('frame-count').textContent = `${frame.children.length} sockets`;

for (const tree of document.querySelectorAll('.tree')) {
  const list = tree.querySelector('ul');
  const all = () => [...list.querySelectorAll('details')];
  const root = tree.dataset.root === 'open' ? list.querySelector('details') : null;
  tree.querySelector('[data-do=open]').addEventListener('click', () => all().forEach((d) => { d.open = true; }));
  tree.querySelector('[data-do=close]').addEventListener('click', () => all().forEach((d) => { d.open = d === root; }));
  // A word shows the lines with it, and those above and below them.
  tree.querySelector('input').addEventListener('input', (e) => {
    const word = e.target.value.trim().toLowerCase();
    const sift = (li, shown) => {
      const line = li.querySelector(':scope > details > summary') ?? li;
      const own = shown || line.textContent.toLowerCase().includes(word);
      const below = [...li.querySelectorAll(':scope > details > ul > li')].map((c) => sift(c, own)).some(Boolean);
      li.hidden = !(own || below);
      const d = li.querySelector(':scope > details');
      if (d) d.open = d === root || (Boolean(word) && below);
      return own || below;
    };
    const found = [...list.children].map((li) => sift(li, !word)).some(Boolean);
    tree.querySelector('.none').hidden = found;
  });
}
