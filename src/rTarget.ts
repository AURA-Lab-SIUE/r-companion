// Which terminal an R run key (Ctrl+Enter and the rest of vscode-R's run keys) should use.
//
// vscode-R sends code to a terminal named "R" or "R Interactive": the active one, else the last one
// opened, and never a shell (3.2.2 and 3.6.0, findTerminal). The Companion's own terminal is named R
// for that reason, so Quarto's Run Cell button, which no key binding can catch, finds it too. Until
// 0.7.6 it was named R (AURA), which vscode-R does not look for, and the Companion turned on
// r.alwaysUseActiveTerminal instead: code then went to the active terminal of ANY kind, a shell
// included. The run keys still make an R terminal the active one first, and start R when there is none.

/** The Companion's own R terminal. It has to be a name vscode-R sends code to. */
export const R_TERMINAL_NAME = 'R';
/** Terminal names vscode-R sends code to. */
export const VSCODE_R_NAMES = ['R Interactive', R_TERMINAL_NAME];
/**
 * The Companion's terminal through 0.7.6. VS Code can bring one back when a window reloads after the
 * update. vscode-R sends nothing to it, so it is not an R terminal to run in; a restart closes it.
 */
const OLD_NAME = /^R \(AURA\)$/;

export type RTarget = { kind: 'existing'; index: number } | { kind: 'open' };

export function isRTerminalName(name: string): boolean {
  return VSCODE_R_NAMES.includes(name);
}

/** The terminals a restart of R closes: every one code can go to, and one left from before 0.7.7. */
export function closesOnRestart(name: string): boolean {
  return isRTerminalName(name) || OLD_NAME.test(name);
}

/**
 * @param names the names of the live terminals, in the window's order
 * @param active the index of the active terminal in `names`, or -1
 * @returns the R terminal to make active, or `open` to start the Companion's
 */
export function pickRTarget(names: string[], active: number): RTarget {
  if (active >= 0 && active < names.length && isRTerminalName(names[active])) return { kind: 'existing', index: active };
  // The same choice vscode-R makes: the last one opened of the names it knows
  for (let i = names.length - 1; i >= 0; i--) if (isRTerminalName(names[i])) return { kind: 'existing', index: i };
  return { kind: 'open' };
}

/** vscode-R's commands that send code to a terminal and have a key in R or R Markdown files. */
export const R_RUN_COMMANDS = [
  'r.runSelection',
  'r.runSelectionRetainCursor',
  'r.runCurrentChunk',
  'r.runAboveChunks',
  'r.runSource',
  'r.runSourcewithEcho',
  'r.runFromBeginningToLine',
  'r.runFromLineToEnd',
];

// ---- Quarto documents (0.6.1, owner decision q-20261103-0003) ----
//
// Quarto's run commands send R code to vscode-R's r.runSelection with the code as its argument
// (quarto apps/vscode/src/host/executors.ts), which asked where to run when no R terminal was open
// (testbench probe, 2026-11-03). The
// Companion takes the same R-terminal step before Quarto's commands that it takes before vscode-R's.

/** The custom editor id of Quarto's visual editor, as its keybindings' `activeCustomEditorId` names it. */
export const QUARTO_VISUAL_EDITOR = 'quarto.visualEditor';

/** Quarto 1.139.0's commands that run code and have a key in the source and visual editors. */
export const QUARTO_RUN_COMMANDS = [
  'quarto.runSelection',
  'quarto.runCurrent',
  'quarto.runCurrentAdvance',
  'quarto.runCurrentCell',
  'quarto.runPreviousCell',
  'quarto.runNextCell',
  'quarto.runCellsBelow',
  'quarto.runCellsAbove',
  'quarto.runAllCells',
];

/** The run command a key binding asked for, or undefined when it is neither vscode-R's nor Quarto's. */
export function runCommandOf(arg: unknown): string | undefined {
  if (typeof arg !== 'string') return undefined;
  return R_RUN_COMMANDS.includes(arg) || QUARTO_RUN_COMMANDS.includes(arg) ? arg : undefined;
}

/** True for a path or URI whose file is a Quarto document. */
export function isQuartoPath(p: string): boolean {
  return /\.qmd$/i.test(p);
}

export interface QuartoStartState {
  /** auraR.startRForQuarto */
  enabled: boolean;
  /** Inside Positron, Quarto runs code in Positron's own console. */
  positron: boolean;
  /** Starting R runs the folder's .Rprofile, so never in Restricted Mode, and never by asking on open. */
  trusted: boolean;
  /** A live R terminal is open: R or R Interactive. */
  rOpen: boolean;
  /** R was found on this machine. */
  rFound: boolean;
}

/**
 * Whether opening a Quarto document should start R. The cell's Run button calls Quarto's
 * command directly, so no key binding can put the R-terminal step in front of it: R has to be
 * running already.
 */
export function shouldStartRForQuarto(s: QuartoStartState): boolean {
  return s.enabled && !s.positron && s.trusted && !s.rOpen && s.rFound;
}

// ---- Activating R before a run (Copilot review of #5) ----

/**
 * The editor a run key acted on: its document, the document's version, and each selection as
 * [anchor line, anchor character, active line, active character]. In Quarto's visual editor, a
 * webview with no text editor, the selections are empty: an edit still stops the run, but the cursor
 * cannot be read there.
 */
export type EditorSnapshot = { uri: string; version: number; selections: number[][] };

/** True when `b` is the same document, at the same version, with the same selections, as `a`. */
export function sameEditor(a: EditorSnapshot | undefined, b: EditorSnapshot | undefined): boolean {
  if (!a || !b) return a === b;
  return a.uri === b.uri && a.version === b.version && JSON.stringify(a.selections) === JSON.stringify(b.selections);
}

/** One start at a time: a call while a start is in flight gets that same promise. */
export class InFlight<V> {
  private p: Promise<V> | undefined;
  get running(): boolean {
    return this.p !== undefined;
  }
  get current(): Promise<V> | undefined {
    return this.p;
  }
  run(f: () => Promise<V>): Promise<V> {
    if (this.p) return this.p;
    const p = f().finally(() => {
      if (this.p === p) this.p = undefined;
    });
    this.p = p;
    return p;
  }
}

/** R was not the live, active terminal when the code was about to be sent, so nothing was run. */
export class RNotActiveError extends Error {
  constructor() {
    super('R was not the active terminal when the code was ready to run, so nothing was run. Select the R terminal and try again.');
    this.name = 'RNotActiveError';
  }
}

export interface ActivateDeps<T> {
  /** The live terminals, in the window's order. */
  live(): T[];
  active(): T | undefined;
  name(t: T): string;
  /** True for the Companion's own terminal while R is still starting in it. */
  isStarting(t: T): boolean;
  /** Opens the Companion's R terminal, or joins the start already in flight, and resolves once R is ready; undefined when R is not found. */
  start(): Promise<T | undefined>;
  show(t: T): void;
  /** Resolves true once `t` is the active terminal, false after `ms`. */
  waitActive(t: T, ms: number): Promise<boolean>;
  isLive(t: T): boolean;
}

/**
 * Makes an R terminal the active one, never a shell, starting R when none is open. Throws
 * RNotActiveError unless that terminal is live and active once it is ready, so the caller sends
 * nothing; undefined when R is not found.
 */
export async function activateR<T>(d: ActivateDeps<T>): Promise<T | undefined> {
  const live = d.live();
  const a = d.active();
  const target = pickRTarget(live.map((t) => d.name(t)), a === undefined ? -1 : live.indexOf(a));
  let t: T | undefined;
  if (target.kind === 'existing') {
    t = live[target.index];
    // Opened by an earlier key press and R is still starting in it: wait for that same start
    if (d.isStarting(t)) t = await d.start();
  } else {
    t = await d.start();
  }
  if (t === undefined) return undefined;
  d.show(t);
  const ok = await d.waitActive(t, 2000);
  if (!ok || d.active() !== t || !d.isLive(t)) throw new RNotActiveError();
  return t;
}

// ---- R closing while it starts, and the trust wait (Copilot review of #6) ----

/** R closed while it was starting, so nothing was sent to it. Every caller that stops on RNotActiveError stops on this too. */
export class RClosedError extends RNotActiveError {
  constructor() {
    super();
    this.message = 'R closed while it was starting, so nothing was run. Try again to start R.';
    this.name = 'RClosedError';
  }
}

/** No R was found, so nothing was run. */
export class RNotFoundError extends Error {
  constructor() {
    super('R was not found. Run AURA: Check my setup to see why.');
    this.name = 'RNotFoundError';
  }
}

/** The parts of a starting terminal that waitForR reads. */
export interface StartingTerminal {
  readonly processId: PromiseLike<number | undefined>;
  exited(): boolean;
  /** Calls back when this terminal closes; dispose to stop listening. */
  onClose(cb: () => void): { dispose(): void };
}

/**
 * Waits for R to start in `t`: its process, then `ms` for R's banner and prompt. Rejects with
 * RClosedError as soon as `t` closes (or if it never got a process), so neither the caller that
 * started R nor one that joined the same start sends code to a closed terminal.
 */
export function waitForR(
  t: StartingTerminal,
  ms: number,
  delay: (n: number) => Promise<void> = (n) => new Promise((r) => setTimeout(r, n)),
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    let settled = false;
    let sub: { dispose(): void } | undefined;
    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      sub?.dispose();
      if (err) reject(err);
      else resolve();
    };
    if (t.exited()) return finish(new RClosedError());
    sub = t.onClose(() => finish(new RClosedError()));
    Promise.resolve(t.processId).then(
      async (pid) => {
        if (pid === undefined || t.exited()) return finish(new RClosedError());
        await delay(ms);
        finish(t.exited() ? new RClosedError() : undefined);
      },
      () => finish(new RClosedError()),
    );
  });
}

export const CHANGED_MESSAGE = 'The script or the selection changed before R was ready, so nothing was run. Press the key again.';

export type RunKeyResult = 'ran' | 'waiting-for-trust' | 'changed' | 'not-active' | 'no-r';

export interface RunKeyDeps {
  /** The active editor's document, version, and selections. */
  snapshot(): EditorSnapshot | undefined;
  /** True when the folder is trusted; otherwise asks, and calls `rerun` once trust is granted. */
  requireTrust(rerun: () => unknown): Promise<boolean>;
  /** Makes R the active terminal: undefined when R is not found; throws RNotActiveError (or RClosedError). */
  activate(): Promise<unknown>;
  /** Runs vscode-R's own command, which reads the editor itself. */
  execute(): PromiseLike<unknown>;
  warn(message: string): void;
}

/**
 * One press of a run key. The editor is read at the key press, and the trust resume carries that
 * same reading, so a change while trust is asked for or while R starts stops the run with a message
 * instead of running different code.
 */
export async function runKey(d: RunKeyDeps, atKeyPress?: { before: EditorSnapshot | undefined }): Promise<RunKeyResult> {
  const before = atKeyPress ? atKeyPress.before : d.snapshot();
  if (!(await d.requireTrust(() => runKey(d, { before })))) return 'waiting-for-trust';
  let r: unknown;
  try {
    r = await d.activate();
  } catch (e) {
    if (e instanceof RNotActiveError) {
      d.warn(e.message);
      return 'not-active';
    }
    throw e;
  }
  if (r === undefined) return 'no-r';
  if (!sameEditor(before, d.snapshot())) {
    d.warn(CHANGED_MESSAGE);
    return 'changed';
  }
  await d.execute();
  return 'ran';
}

/**
 * True for an error the Companion has already explained in its own message. A menu action ends
 * quietly on one: rethrowing it to the command made VS Code show the same text a second time
 * (testbench, 2026-10-31).
 */
export function alreadyShown(e: unknown): boolean {
  return e instanceof RNotActiveError || e instanceof RNotFoundError;
}
