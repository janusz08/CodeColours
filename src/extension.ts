import * as crypto from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as vscode from 'vscode';
import { applyColors, isExcluded, resetColors } from './configApplier';

/**
 * Picks the folder to color: the first non-excluded workspace folder.
 * (VS Code applies workbench.colorCustomizations at the window level, so a single
 * representative folder is used even for multi-root workspaces.)
 */
function pickFolder(): vscode.WorkspaceFolder | undefined {
	const folders = vscode.workspace.workspaceFolders;
	if (!folders || folders.length === 0) {
		return undefined;
	}
	const excludeList = vscode.workspace.getConfiguration('codeColors').get<string[]>('excludeFolders', []);
	return folders.find((f) => !isExcluded(f, excludeList));
}

async function openExternalWorkspace(context: vscode.ExtensionContext, folder: vscode.WorkspaceFolder): Promise<boolean> {
	if (vscode.workspace.workspaceFile || folder.uri.scheme !== 'file') {
		return false;
	}

	const workspaceDirectory = path.join(context.globalStorageUri.fsPath, 'workspaces');
	await fs.mkdir(workspaceDirectory, { recursive: true });

	// Named after the folder (not its hash) so the title bar/Explorer show a readable label;
	// a short hash suffix is only added when another folder already claimed the plain name.
	const folderName = path.basename(folder.uri.fsPath) || 'workspace';
	const folderHash = crypto.createHash('sha256').update(folder.uri.fsPath).digest('hex').slice(0, 8);
	const plainPath = path.join(workspaceDirectory, `${folderName}.code-workspace`);
	const workspacePath = (await ownsWorkspaceFile(plainPath, folder.uri.fsPath))
		? plainPath
		: path.join(workspaceDirectory, `${folderName}-${folderHash}.code-workspace`);

	const contents = JSON.stringify({ folders: [{ name: folderName, path: folder.uri.fsPath }] }, undefined, '\t');
	await fs.writeFile(workspacePath, `${contents}\n`, 'utf8');

	await resetColors(context);
	await vscode.commands.executeCommand('vscode.openFolder', vscode.Uri.file(workspacePath), false);
	return true;
}

/** True if `candidatePath` is free to use for `folderPath`: absent, or already belongs to it. */
async function ownsWorkspaceFile(candidatePath: string, folderPath: string): Promise<boolean> {
	try {
		const raw = await fs.readFile(candidatePath, 'utf8');
		const parsed = JSON.parse(raw) as { folders?: Array<{ path?: string }> };
		return parsed.folders?.[0]?.path === folderPath;
	} catch {
		return true;
	}
}


async function runAutoColor(context: vscode.ExtensionContext): Promise<void> {
	const enabled = vscode.workspace.getConfiguration('codeColors').get<boolean>('enable', true);
	if (!enabled) {
		return;
	}
	const folder = pickFolder();
	if (!folder) {
		return;
	}
	if (await openExternalWorkspace(context, folder)) {
		return;
	}
	await applyColors(context, folder);
}

export function activate(context: vscode.ExtensionContext): void {
	void runAutoColor(context);

	context.subscriptions.push(
		vscode.workspace.onDidChangeWorkspaceFolders(() => void runAutoColor(context)),
		vscode.workspace.onDidChangeConfiguration((e) => {
			if (e.affectsConfiguration('codeColors')) {
				void runAutoColor(context);
			}
		}),
		vscode.commands.registerCommand('codeColors.regenerate', () => runAutoColor(context)),
		vscode.commands.registerCommand('codeColors.reset', () => resetColors(context)),
		vscode.commands.registerCommand('codeColors.showInfo', async () => {
			const folder = pickFolder();
			if (!folder) {
				void vscode.window.showInformationMessage('CodeColors: no workspace folder is open.');
				return;
			}
			const hex = await applyColors(context, folder);
			void vscode.window.showInformationMessage(`CodeColors: "${folder.name}" is colored ${hex}.`);
		})
	);
}

export function deactivate(): void {
	// no-op: colors persist in workspace settings intentionally.
}
