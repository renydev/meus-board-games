const test = require('node:test');
const assert = require('node:assert');
require('../src/cards.js');
const ic = require('../src/icones.js');
const { DEFS } = globalThis.VPF.cards;

test('"Toma essa!" é só o tipo: nenhuma carta usa como nome', () => {
  Object.values(DEFS).forEach((d) => assert.notStrictEqual(d.nome, 'Toma essa!', d.id));
});

test('o texto das cartas vira ícones sem sobrar marcador nem número solto de torcida', () => {
  Object.values(DEFS).forEach((d) => {
    const html = ic.formatar(d.texto);
    assert.ok(!html.includes('\u0001'), d.id);
    assert.ok(!/[+−]\d+ torcida/.test(html.replace(/(aria-label|title)="[^"]*"/g, '')), d.id);
  });
});
