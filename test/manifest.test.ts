// 0.6.0 owner decisions in the extension manifest (#rgui, 2026-10-31).

import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as fs from 'fs';
import * as path from 'path';
import { R_TERMINAL_NAME, VSCODE_R_NAMES } from '../src/rTarget';

const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));

test("the Companion leaves vscode-R's Always Use Active Terminal at its default, so Run Cell never types R into a shell (0.7.7)", () => {
  // With the setting on, vscode-R sends to the active terminal of any kind. Off, it looks for a
  // terminal named "R" or "R Interactive", which is what the Companion's terminal is named. Ctrl+Enter
  // still lands in that terminal (q-20261031-0016), through auraR.runInR.
  assert.equal(manifest.contributes.configurationDefaults?.['r.alwaysUseActiveTerminal'], undefined);
  assert.ok(VSCODE_R_NAMES.includes(R_TERMINAL_NAME));
  assert.equal(R_TERMINAL_NAME, 'R');
});

test("vscode-R's own languageserver prompt is off; Install what is missing is the one path (q-20261031-0017)", () => {
  assert.equal(manifest.contributes.configurationDefaults?.['r.lsp.promptToInstall'], false);
});

test('one product name on the Activity Bar icon and the panel (q-20261031-0019)', () => {
  const [container] = manifest.contributes.viewsContainers.activitybar;
  const [view] = manifest.contributes.views[container.id];
  assert.equal(manifest.displayName, 'AURA Lab R Companion');
  assert.equal(container.title, 'AURA Lab R Companion');
  assert.equal(view.name, 'AURA Lab R Companion');
});

// Ctrl+Enter must land in R on every path (Iolaus 2026-10-31, after #mc427rightsize read vscode-R
// 3.2.2): with r.alwaysUseActiveTerminal on, vscode-R sends to the active terminal of ANY kind (a
// PowerShell one included), and with no terminal it says "There are no open terminals." and runs
// nothing. So the Companion owns vscode-R's run keys in R files: it makes an R terminal active
// (opening one if none) and then runs vscode-R's own command.
const VSCODE_R_RUN_KEYS: Array<[string, string, string]> = [
  ['ctrl+enter', 'r.runSelection', "editorTextFocus && editorLangId == 'r'"],
  ['ctrl+enter', 'r.runSelection', "editorTextFocus && editorLangId == 'rmd'"],
  ['alt+enter', 'r.runSelectionRetainCursor', "editorTextFocus && editorLangId == 'r'"],
  ['ctrl+shift+enter', 'r.runCurrentChunk', "editorTextFocus && editorLangId == 'rmd'"],
  ['ctrl+alt+p', 'r.runAboveChunks', "editorTextFocus && (editorLangId == 'rmd' || editorLangId == 'r')"],
  ['shift+ctrl+s', 'r.runSource', "editorTextFocus && editorLangId == 'r'"],
  ['shift+ctrl+enter', 'r.runSourcewithEcho', "editorTextFocus && editorLangId == 'r'"],
  ['ctrl+alt+b', 'r.runFromBeginningToLine', "editorTextFocus && editorLangId == 'r'"],
  ['ctrl+alt+e', 'r.runFromLineToEnd', "editorTextFocus && editorLangId == 'r'"],
];

test("every vscode-R run key in an R file goes through the Companion's R-terminal step", () => {
  const kb: Array<{ key: string; command: string; args?: string; when?: string }> = manifest.contributes.keybindings ?? [];
  for (const [key, cmd, when] of VSCODE_R_RUN_KEYS) {
    const hit = kb.find((k) => k.key.toLowerCase() === key && k.command === 'auraR.runInR' && k.args === cmd && k.when === when);
    assert.ok(hit, `${key} ${cmd} [${when}]`);
  }
});

test('auraR.runInR is declared and kept out of the Command Palette', () => {
  assert.ok(manifest.contributes.commands.some((c: { command: string }) => c.command === 'auraR.runInR'));
  assert.ok(manifest.contributes.menus.commandPalette.some((m: { command: string; when: string }) => m.command === 'auraR.runInR' && m.when === 'false'));
});

test("the Run button above an R script goes through the Companion's R-terminal step", () => {
  // vscode-R's own button (r.runSource) sent source(...) into a PowerShell terminal on testbench
  // (2026-10-31, toggle run s9b), so the Companion adds its own, sorted first.
  const run = manifest.contributes.menus['editor/title/run'] ?? [];
  const item = run.find((m: { command: string }) => m.command === 'auraR.runFileInR');
  assert.ok(item, 'editor/title/run has auraR.runFileInR');
  assert.equal(item.when, 'editorLangId == r');
  assert.equal(item.group, 'navigation@0');
  const cmd = manifest.contributes.commands.find((c: { command: string }) => c.command === 'auraR.runFileInR');
  assert.equal(cmd?.title, 'Run this script in R');
  assert.ok(cmd?.icon, 'has an icon for the title bar');
});

test("vscode-R's own run keys are removed in R files, so the Companion's win", () => {
  // rc2 on testbench (2026-10-31, s11b): with both bindings on Ctrl+Enter, vscode-R's ran and sent
  // the line into PowerShell. A "-command" rule removes a keybinding that matches its key and when.
  const VSCODE_R: Array<[string, string, string]> = [
    ['ctrl+enter', 'r.runSelection', "editorTextFocus && editorLangId == 'r'"],
    ['ctrl+enter', 'r.runSelection', "editorTextFocus && editorLangId == 'rmd'"],
    ['alt+enter', 'r.runSelectionRetainCursor', "editorTextFocus && editorLangId == 'r'"],
    ['ctrl+shift+enter', 'r.runCurrentChunk', "editorTextFocus && (editorLangId == 'rmd' || editorLangId == 'r')"],
    ['ctrl+alt+p', 'r.runAboveChunks', "editorTextFocus && (editorLangId == 'rmd' || editorLangId == 'r')"],
    ['shift+ctrl+s', 'r.runSource', "editorTextFocus && editorLangId == 'r'"],
    ['shift+ctrl+enter', 'r.runSourcewithEcho', "editorTextFocus && editorLangId == 'r'"],
    ['ctrl+alt+b', 'r.runFromBeginningToLine', "editorTextFocus && editorLangId == 'r'"],
    ['ctrl+alt+e', 'r.runFromLineToEnd', "editorTextFocus && editorLangId == 'r'"],
  ];
  const kb: Array<{ key: string; command: string; when?: string }> = manifest.contributes.keybindings ?? [];
  for (const [key, cmd, when] of VSCODE_R) {
    assert.ok(kb.some((k) => k.key.toLowerCase() === key && k.command === `-${cmd}` && k.when === when), `remove ${key} ${cmd} [${when}]`);
  }
});

test("macOS: the run keys use vscode-R 3.2.2's mac keys, removed and replaced (Copilot review of #5)", () => {
  // VS Code reads `mac` in place of `key` on macOS. vscode-R 3.2.2 binds Cmd+Enter and the rest
  // there, so a rule with only `key` neither removes nor replaces its binding on a Mac.
  const UPSTREAM: Array<[string, string, string]> = [
    ['r.runSelection', 'cmd+enter', "editorTextFocus && editorLangId == 'r'"],
    ['r.runSelection', 'cmd+enter', "editorTextFocus && editorLangId == 'rmd'"],
    ['r.runSelectionRetainCursor', 'option+enter', "editorTextFocus && editorLangId == 'r'"],
    ['r.runCurrentChunk', 'cmd+shift+enter', "editorTextFocus && (editorLangId == 'rmd' || editorLangId == 'r')"],
    ['r.runAboveChunks', 'cmd+alt+p', "editorTextFocus && (editorLangId == 'rmd' || editorLangId == 'r')"],
    ['r.runSource', 'shift+cmd+s', "editorTextFocus && editorLangId == 'r'"],
    ['r.runSourcewithEcho', 'shift+cmd+enter', "editorTextFocus && editorLangId == 'r'"],
    ['r.runFromBeginningToLine', 'cmd+alt+b', "editorTextFocus && editorLangId == 'r'"],
    ['r.runFromLineToEnd', 'cmd+alt+e', "editorTextFocus && editorLangId == 'r'"],
  ];
  const kb: Array<{ key: string; mac?: string; command: string; args?: unknown; when?: string }> = manifest.contributes.keybindings ?? [];
  const macKey = (k: { key: string; mac?: string }) => (k.mac ?? k.key).toLowerCase();
  for (const [cmd, mac, when] of UPSTREAM) {
    assert.ok(kb.some((k) => k.command === `-${cmd}` && k.when === when && macKey(k) === mac), `mac removal ${mac} ${cmd} [${when}]`);
    assert.ok(kb.some((k) => k.command === 'auraR.runInR' && k.args === cmd && macKey(k) === mac), `mac replacement ${mac} -> ${cmd}`);
  }
  for (const k of kb.filter((x) => (x.command === 'auraR.runInR' && String(x.args).startsWith('r.')) || x.command.startsWith('-r.'))) {
    const cmd = k.command === 'auraR.runInR' ? k.args : k.command.slice(1);
    assert.ok(UPSTREAM.some(([c, mac]) => c === cmd && mac === macKey(k)), `${k.command} ${String(k.args ?? '')}: mac key ${macKey(k)} is not vscode-R's`);
  }
});

// 0.6.1, the run-key front door for Quarto documents (owner decision q-20261103-0003). Quarto 1.139.0
// binds these keys in the source editor and in its visual editor; in both the first run asked where
// to run, and its highlighted choice needed a console program students do not have (testbench probe,
// 2026-11-03). The Companion removes each binding and puts its R-terminal step in front of the same
// Quarto command. Keys, mac keys, and when clauses copied from Quarto 1.139.0's package.json.
const QUARTO_SOURCE = 'editorTextFocus && editorLangId == quarto && !findInputFocussed && !replaceInputFocussed';
const QUARTO_VISUAL = "activeCustomEditorId == 'quarto.visualEditor'";
const QUARTO_RUN_KEYS: Array<[string, string | undefined, string]> = [
  ['alt+enter', undefined, 'quarto.runSelection'],
  ['ctrl+enter', 'cmd+enter', 'quarto.runCurrent'],
  ['shift+enter', undefined, 'quarto.runCurrentAdvance'],
  ['ctrl+shift+enter', 'cmd+shift+enter', 'quarto.runCurrentCell'],
  ['ctrl+alt+p', 'cmd+alt+p', 'quarto.runPreviousCell'],
  ['ctrl+alt+n', 'cmd+alt+n', 'quarto.runNextCell'],
  ['ctrl+shift+alt+n', 'cmd+shift+alt+n', 'quarto.runCellsBelow'],
  ['ctrl+shift+alt+p', 'cmd+shift+alt+p', 'quarto.runCellsAbove'],
  ['ctrl+alt+r', 'cmd+alt+r', 'quarto.runAllCells'],
];

test("every Quarto run key, in the source and the visual editor, goes through the Companion's R-terminal step", () => {
  const kb: Array<{ key: string; mac?: string; command: string; args?: string; when?: string }> = manifest.contributes.keybindings ?? [];
  for (const [key, mac, cmd] of QUARTO_RUN_KEYS) {
    for (const when of [QUARTO_SOURCE, QUARTO_VISUAL]) {
      const same = (k: { key: string; mac?: string; when?: string }) => k.key === key && k.mac === mac && k.when === when;
      assert.ok(kb.some((k) => same(k) && k.command === `-${cmd}`), `remove ${key} ${cmd} [${when}]`);
      assert.ok(kb.some((k) => same(k) && k.command === 'auraR.runInR' && k.args === cmd), `replace ${key} -> ${cmd} [${when}]`);
    }
  }
  const ours = kb.filter((k) => k.command === 'auraR.runInR' && String(k.args).startsWith('quarto.'));
  assert.equal(ours.length, QUARTO_RUN_KEYS.length * 2, 'no Quarto key beyond these');
});

test('R starts when a Quarto document opens, and the setting can turn it off', () => {
  const props = manifest.contributes.configuration.properties;
  assert.equal(props['auraR.startRForQuarto']?.type, 'boolean');
  assert.equal(props['auraR.startRForQuarto']?.default, true);
});
