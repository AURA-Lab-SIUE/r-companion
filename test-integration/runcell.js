// The Run Cell button with a shell selected (0.7.7), run inside a real VS Code by
// scripts/integration.mjs with AURA_IT_SUITE=test-integration/runcell.js, and vscode-R and
// quarto.quarto preinstalled (AURA_IT_PREINSTALL_VSIX).
//
// Quarto's Run Cell button calls quarto.runCurrentCell itself, past every key binding, and vscode-R
// picks the terminal. Each cell writes a marker file with writeLines(), which only R can do. With a
// shell terminal selected, the marker must still appear, and the shell must stay unused.
const vscode = require('vscode');
const fs = require('fs');
const path = require('path');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(250)) if (f()) return true;
  return !!f();
};
const names = () => vscode.window.terminals.map((t) => t.name);
const isR = (t) => /^R( \(AURA\)| Interactive)?$/.test(t.name);

async function run() {
  const out = { env: {}, checks: [] };
  const flush = () => fs.writeFileSync(process.env.AURA_IT_OUT, JSON.stringify(out, null, 2));
  const check = (name, ok, detail) => { out.checks.push({ name, ok: !!ok, detail }); flush(); };
  const ws = vscode.workspace.workspaceFolders[0].uri.fsPath;
  const marker = (n) => path.join(ws, `marker-${n}.txt`);
  const ran = (n, ms = 12000) => until(() => fs.existsSync(marker(n)), ms);
  const version = (id) => vscode.extensions.getExtension(id)?.packageJSON.version;
  out.env = {
    vscode: vscode.version,
    companion: version('aura-lab-siue.r-companion'),
    vscodeR: version('REditorSupport.r'),
    quarto: version('quarto.quarto'),
  };
  try {
    const cell = (n) => ['```{r}', `writeLines("ran", "${marker(n).replace(/\\/g, '/')}")`, '```', ''];
    const tags = ['r-selected', 'shell-selected', 'second-shell', 'no-terminal'];
    const lines = ['---', 'title: "Run Cell"', '---', ''].concat(...tags.map(cell));
    const qmd = path.join(ws, 'runcell.qmd');
    fs.writeFileSync(qmd, lines.join('\n'));
    const editor = await vscode.window.showTextDocument(vscode.Uri.file(qmd));
    const runCell = async (n) => {
      const e = await vscode.window.showTextDocument(vscode.Uri.file(qmd));
      const line = lines.findIndex((l) => l.includes(`marker-${n}.txt`));
      e.selection = new vscode.Selection(line, 0, line, 0);
      await sleep(500);
      // Not awaited: with no terminal, vscode-R can wait on a question
      vscode.commands.executeCommand('quarto.runCurrentCell').then(undefined, (err) => { out.env.runError = String(err); });
    };

    check('opening a .qmd starts one R terminal', await until(() => vscode.window.terminals.some(isR), 30000), names());
    await sleep(6000);
    out.env.alwaysUseActiveTerminal = vscode.workspace.getConfiguration('r').get('alwaysUseActiveTerminal');

    await runCell('r-selected');
    check('Run Cell with R selected reaches R', await ran('r-selected'), names());

    const shell = vscode.window.createTerminal({ name: 'shell', shellPath: process.env.AURA_IT_SHELL || undefined });
    shell.show();
    await until(() => vscode.window.activeTerminal === shell, 5000);
    await sleep(2000);
    await runCell('shell-selected');
    check('Run Cell with a shell selected reaches R', await ran('shell-selected'), { names: names(), active: vscode.window.activeTerminal?.name });

    // An R script, through the Companion's own run key
    const r = path.join(ws, 'script.R');
    fs.writeFileSync(r, `writeLines("ran", "${marker('script-key').replace(/\\/g, '/')}")\n`);
    shell.show();
    await sleep(1000);
    const re = await vscode.window.showTextDocument(vscode.Uri.file(r));
    re.selection = new vscode.Selection(0, 0, 0, 0);
    vscode.commands.executeCommand('auraR.runInR', 'r.runSelection').then(undefined, () => {});
    check('Ctrl+Enter in an R script with a shell selected reaches R', await ran('script-key'), names());

    // The student picks the shell again: still R, and still the same one R terminal
    shell.show();
    await sleep(1500);
    await runCell('second-shell');
    check('Run Cell reaches R again after the shell is picked again', await ran('second-shell'), names());
    check('one R terminal the whole time', vscode.window.terminals.filter(isR).length === 1, names());

    // Every R terminal closed, only the shell left: the R extension asks where to run
    for (const t of vscode.window.terminals.filter(isR)) t.dispose();
    await until(() => !vscode.window.terminals.some(isR), 5000);
    shell.show();
    await sleep(1000);
    await runCell('no-terminal');
    await sleep(6000);
    await vscode.commands.executeCommand('workbench.action.closeQuickOpen');

    // The key for the same cell (Ctrl+Shift+Enter) opens R and runs it, as the guides say
    const e2 = await vscode.window.showTextDocument(vscode.Uri.file(qmd));
    const last = lines.findIndex((l) => l.includes('marker-no-terminal.txt'));
    e2.selection = new vscode.Selection(last, 0, last, 0);
    await sleep(500);
    vscode.commands.executeCommand('auraR.runInR', 'quarto.runCurrentCell').then(undefined, () => {});
    check('with R closed, the run key opens R and runs the cell', await ran('no-terminal', 20000), names());

    // What the shell shows after all of it. The echo proves the copy read this terminal
    shell.show();
    shell.sendText('echo shell-read-$((40+2))');
    await sleep(2000);
    await vscode.commands.executeCommand('workbench.action.terminal.selectAll');
    await vscode.commands.executeCommand('workbench.action.terminal.copySelection');
    await sleep(500);
    const seen = await vscode.env.clipboard.readText();
    check('the shell screen was read', seen.includes('shell-read-42'), seen.slice(-300));
    check('no R code was typed into the shell, with R open or closed', !seen.includes('writeLines'), seen.slice(-600));
  } catch (e) {
    check('suite ran to the end', false, String(e && e.stack));
  }
  flush();
}

module.exports = { run };
