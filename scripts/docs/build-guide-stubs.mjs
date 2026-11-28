// Writes the stub pages of the R Companion guide (docs/guide/) from the extension's own lists:
// the commands and settings in package.json, the Write R code menu in src/catalog.ts, and the
// error catalog in src/errors.ts. The table of contents follows the v2v rebuild blueprint,
// section 2.3. Run from the repo root:  node scripts/docs/build-guide-stubs.mjs
// then render with:                     quarto render docs/guide
// The pages are stubs: each lists what the menus offer, so the guide cannot drift from them.
// Nothing links to the guide yet, and nothing publishes it.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const out = join(root, 'docs', 'guide');
mkdirSync(out, { recursive: true });

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const catalogSrc = readFileSync(join(root, 'src', 'catalog.ts'), 'utf8');
const errorsSrc = readFileSync(join(root, 'src', 'errors.ts'), 'utf8');

// A single-quoted TS string, allowing \' inside.
const q = "'((?:[^'\\\\]|\\\\.)*)'";
const unq = (s) => s.replace(/\\'/g, "'");

const tasks = [...catalogSrc.matchAll(new RegExp(`\\{ task: ${q}, label: ${q}, category: ${q}([^}]*)\\}`, 'g'))]
  .map((m) => ({ task: m[1], label: unq(m[2]), category: m[3], alternative: /alternative: true/.test(m[4]) }));

const errors = [...errorsSrc.matchAll(/id: '([^']+)',[\s\S]*?title: (['"])((?:[^\\]|\\.)*?)\2,/g)]
  .map((m) => ({ id: m[1], title: m[3].replace(/\\(['"])/g, '$1') }));

// The regexes need one entry per line in a fixed shape; stop rather than drop an entry silently.
const expectTasks = (catalogSrc.match(/\{ task: '/g) || []).length;
const expectErrors = (errorsSrc.match(/\bid: '/g) || []).length;
if (tasks.length !== expectTasks) throw new Error(`catalog.ts has ${expectTasks} tasks but ${tasks.length} parsed`);
if (errors.length !== expectErrors) throw new Error(`errors.ts has ${expectErrors} entries but ${errors.length} parsed`);

const commands = new Map(pkg.contributes.commands.map((c) => [c.command, c.title]));
// Commands hidden from the Command Palette (when: "false") get no palette route on a page.
const hidden = new Set((pkg.contributes.menus?.commandPalette || []).filter((m) => m.when === 'false').map((m) => m.command));
const placed = new Set();
// Where a hidden command is reached instead (package.json editor/context menu and keybindings).
const HIDDEN_ROUTES = {
  'auraR.runInR': 'Not in the Command Palette. Right-click in an R script and pick it, or press Ctrl+Enter (Cmd+Enter on a Mac).',
};
const cfg = pkg.contributes.configuration;
const settings = Object.entries((Array.isArray(cfg) ? cfg[0] : cfg).properties);

const cmd = (id) => {
  const title = commands.get(id);
  if (!title) throw new Error(`package.json has no command ${id}`);
  placed.add(id);
  return title;
};

const stub = '*This page is a stub. Each section will carry the click path, what the menu writes, what you should see, and the errors it can raise.*';

// A task whose label is also a command title is described once, in the command's section.
function taskSections(category, skipLabels = []) {
  return tasks.filter((t) => t.category === category && !skipLabels.includes(t.label)).map((t) => {
    const alt = t.alternative && !/alternative/i.test(t.label) ? ' (an alternative route)' : '';
    return `## ${t.label}\n\nPanel group: ${category.replace(/^R\d /, '')}. Task id: \`${t.task}\`${alt}.\n`;
  }).join('\n');
}

function commandSections(ids) {
  return ids.map((id) => {
    const title = cmd(id);
    if (hidden.has(id) && !HIDDEN_ROUTES[id]) throw new Error(`${id} is hidden from the Command Palette; add its route to HIDDEN_ROUTES`);
    const route = hidden.has(id) ? HIDDEN_ROUTES[id] : `Command Palette: **AURA: ${title}**.`;
    return `## ${title}\n\n${route}\n`;
  }).join('\n');
}

const pages = [
  ['index.qmd', 'Start here', `${stub}

Install the AURA Lab R Companion from the Visual Studio Marketplace or Open VSX, pick your course, and open the AURA panel from its icon on VS Code's left edge. Most commands also appear in the Command Palette as **AURA: ...**; each section below says where to find its command.

This guide covers release ${pkg.version}.

${commandSections(['auraR.pickCourse', 'auraR.openWalkthrough', 'auraR.getHelp'])}`],
  ['setup.qmd', 'Setup', `${stub}

${commandSections(['auraR.checkSetup', 'auraR.installMissing', 'auraR.openCourseWorkspace', 'auraR.openRTerminal', 'auraR.fixNotAttached', 'auraR.runCourseSetupCheck', 'auraR.makeHelpReport'])}`],
  ['data.qmd', 'Data', `${stub}

${commandSections(['auraR.importDataFile'])}
${taskSections('R2 Data', [cmd('auraR.importDataFile')])}`],
  ['describe.qmd', 'Describe', `${stub}

${taskSections('R3 Describe')}`],
  ['test.qmd', 'Test', `${stub}

${commandSections(['auraR.checkTestChoice'])}
${taskSections('R4 Test', [cmd('auraR.checkTestChoice')])}`],
  ['your-steps.qmd', 'Your steps', `${stub}

${commandSections(['auraR.writeCode', 'auraR.openSteps', 'auraR.runSteps', 'auraR.restartAndRunSteps', 'auraR.runInR', 'auraR.runFileInR', 'auraR.newScript', 'auraR.openStarter', 'auraR.openWorkspaceView', 'auraR.functionHelp'])}`],
  ['white-paper.qmd', 'White Paper project', `${stub}

${commandSections(['auraR.newPortfolio', 'auraR.pointAtProject', 'auraR.installPdfTool', 'auraR.insertInlineR', 'auraR.renderDocument', 'auraR.previewDocument', 'auraR.deployPortfolio'])}`],
  ['webviews.qmd', 'Data viewer and reliability grid', `${stub}

${commandSections(['auraR.openDataViewer', 'auraR.openReliabilityGrid'])}`],
  ['errors.qmd', 'Explain an R error', `${stub}

${commandSections(['auraR.explainError'])}
The error catalog has ${errors.length} entries.

${errors.map((e) => `## ${e.title} {#${e.id}}\n`).join('\n')}`],
  ['copilot.qmd', 'Copilot tools', `${stub}

The Copilot tools are on for MC 451 and MC 501 and off for MC 427.

${commandSections(['auraR.addCourseFiles'])}`],
  ['settings.qmd', 'Settings', `${stub}

| Setting | Default |
|---|---|
${settings.map(([k, v]) => `| \`${k}\` | \`${JSON.stringify(v.default ?? '').replace(/\|/g, '\\|')}\` |`).join('\n')}
`],
  ['instructors.qmd', 'For instructors', `${stub}

The source for this page is [Adapting this for your course](https://github.com/AURA-Lab-SIUE/r-companion/blob/main/docs/details.md#adapting-this-for-your-course) in the extension's full guide.
`],
];

for (const [file, title, body] of pages) {
  writeFileSync(join(out, file), `---\ntitle: ${JSON.stringify(title)}\n---\n\n${body.trim()}\n`);
}

// Every contributed command is on some page, except the panel's own Refresh button.
const unplaced = [...commands.keys()].filter((id) => !placed.has(id) && id !== 'auraR.refreshPanel');
if (unplaced.length) throw new Error(`commands on no guide page: ${unplaced.join(', ')}`);

writeFileSync(join(out, '_quarto.yml'), `project:
  type: website
  output-dir: _site

website:
  title: "AURA Lab R Companion guide"
  navbar:
    left:
${pages.map(([file, title]) => `      - href: ${file}\n        text: "${title}"`).join('\n')}

format:
  html:
    theme: [cosmo, guide.scss]
    toc: true
    lang: en
`);

// The house contrast floor is 5:1; cosmo's blue navbar and links fall below it.
writeFileSync(join(out, 'guide.scss'), `/*-- scss:defaults --*/
$navbar-bg: #1f2d3d;
$navbar-fg: #ffffff;
$link-color: #922619;
`);

console.log(`Wrote ${pages.length} pages: ${tasks.length} menu tasks, ${commands.size} commands, ${errors.length} errors, ${settings.length} settings.`);
