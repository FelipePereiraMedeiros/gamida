/*! Gamida — Copyright (c) 2026 Felipe Pereira Medeiros. Todos os direitos reservados. Software proprietário: uso, cópia, modificação e distribuição sujeitos ao arquivo LICENSE. */
/**
 * ==========================================================================
 * Gamida - Data Bundle Builder
 * Compila os dados das gramáticas embutidas (js/modules/grammars.js)
 * no bundle offline data/data-bundle.js
 * ==========================================================================
 */

const fs = require('fs');
const path = require('path');

const { BUILT_IN, scope } = require('../js/modules/grammars.js');

const dataDir = path.resolve(__dirname, '..', 'data');
const bundlePath = path.join(dataDir, 'data-bundle.js');

try {
  console.log('Lendo dados dos capítulos...');
  // Uma entrada por gramática embutida, com a mesma chave que o DataLoader procura
  const entries = BUILT_IN.map((grammar) => {
    const data = JSON.parse(fs.readFileSync(path.join(dataDir, grammar.file), 'utf8'));
    if (!Array.isArray(data) || data.length === 0) {
      throw new Error(`${grammar.file} não é um array válido ou está vazio`);
    }
    return { grammar, data, key: scope(grammar.language, grammar) };
  });

  const bundleContent = `/*! Gamida — Copyright (c) 2026 Felipe Pereira Medeiros. Todos os direitos reservados. Software proprietário: uso, cópia, modificação e distribuição sujeitos ao arquivo LICENSE. */
/**
 * Gamida Data Bundle - Offline & Standalone Fallback
 * Gerado automaticamente via scripts/build-bundle.js
 * Data: ${new Date().toISOString()}
 */
window.GAMIDA_DEFAULT_DATA = {
${entries.map(({ key, data }) => `  ${/^\w+$/.test(key) ? key : JSON.stringify(key)}: ${JSON.stringify(data, null, 2)}`).join(',\n')}
};
`;

  fs.writeFileSync(bundlePath, bundleContent, 'utf8');
  console.log(`✔ Bundle offline gerado com sucesso em: ${bundlePath}`);
  entries.forEach(({ grammar, data }) => console.log(`  - ${grammar.title}: ${data.length} capítulos`));
} catch (err) {
  console.error('✖ Erro ao gerar bundle de dados:', err.message);
  process.exit(1);
}
