import * as vscode from 'vscode';
import { generatePalette } from './colorGenerator';

const OWNED_KEYS_STATE = 'codeColors.ownedKeys';

export interface Targets {
	titleBar: boolean;
	statusBar: boolean;
	activityBar: boolean;
}

function buildColorMap(targets: Targets, palette: ReturnType<typeof generatePalette>): Record<string, string> {
	const map: Record<string, string> = {};
	if (targets.titleBar) {
		map['titleBar.activeBackground'] = palette.titleBarActiveBackground;
		map['titleBar.activeForeground'] = palette.titleBarActiveForeground;
		map['titleBar.inactiveBackground'] = palette.titleBarInactiveBackground;
	}
	if (targets.statusBar) {
		map['statusBar.background'] = palette.statusBarBackground;
		map['statusBar.foreground'] = palette.statusBarForeground;
		map['statusBar.noFolderBackground'] = palette.statusBarBackground;
	}
	if (targets.activityBar) {
		map['activityBar.background'] = palette.activityBarBackground;
		map['activityBar.foreground'] = palette.activityBarForeground;
		map['activityBar.inactiveForeground'] = palette.activityBarInactiveForeground;
		map['activityBar.activeBorder'] = palette.activityBarActiveBorder;
		map['activityBarBadge.background'] = palette.activityBarBadgeBackground;
		map['activityBarBadge.foreground'] = palette.activityBarBadgeForeground;
	}
	return map;
}

/**
 * Determines the identifier to hash: either the folder's absolute path or its basename,
 * optionally mixed with a user-provided seed.
 */
export function resolveSeed(folder: vscode.WorkspaceFolder, hashSource: 'path' | 'name', extraSeed: string): string {
	const base = hashSource === 'name' ? folder.name : folder.uri.fsPath;
	return extraSeed ? `${base}::${extraSeed}` : base;
}

export function isExcluded(folder: vscode.WorkspaceFolder, excludeList: string[]): boolean {
	return excludeList.some((entry) => entry === folder.name || entry === folder.uri.fsPath);
}

/**
 * Applies (or refreshes) the generated color palette to workbench.colorCustomizations,
 * only ever writing/removing keys this extension previously wrote itself.
 */
export async function applyColors(context: vscode.ExtensionContext, folder: vscode.WorkspaceFolder): Promise<string> {
	const config = vscode.workspace.getConfiguration('codeColors', folder.uri);
	const hashSource = config.get<'path' | 'name'>('hashSource', 'path');
	const seed = config.get<string>('seed', '');
	const saturation = config.get<number>('saturation', 55);
	const lightness = config.get<number>('lightness', 38);
	const targets = config.get<Targets>('targets', { titleBar: true, statusBar: true, activityBar: true });

	const seedInput = resolveSeed(folder, hashSource, seed);
	const palette = generatePalette(seedInput, saturation, lightness);
	const newColors = buildColorMap(targets, palette);

	const workbenchConfig = vscode.workspace.getConfiguration('workbench');
	const inspected = workbenchConfig.inspect<Record<string, string>>('colorCustomizations');
	const existing = { ...(inspected?.workspaceValue ?? {}) };

	const previouslyOwned = context.workspaceState.get<string[]>(OWNED_KEYS_STATE, []);
	for (const key of previouslyOwned) {
		delete existing[key];
	}

	const merged = { ...existing, ...newColors };
	await workbenchConfig.update('colorCustomizations', merged, vscode.ConfigurationTarget.Workspace);
	await context.workspaceState.update(OWNED_KEYS_STATE, Object.keys(newColors));

	return palette.hex;
}

/**
 * Removes only the keys this extension previously added, leaving any user customizations intact.
 */
export async function resetColors(context: vscode.ExtensionContext): Promise<void> {
	const workbenchConfig = vscode.workspace.getConfiguration('workbench');
	const inspected = workbenchConfig.inspect<Record<string, string>>('colorCustomizations');
	const existing = { ...(inspected?.workspaceValue ?? {}) };

	const previouslyOwned = context.workspaceState.get<string[]>(OWNED_KEYS_STATE, []);
	for (const key of previouslyOwned) {
		delete existing[key];
	}

	const hasRemaining = Object.keys(existing).length > 0;
	await workbenchConfig.update(
		'colorCustomizations',
		hasRemaining ? existing : undefined,
		vscode.ConfigurationTarget.Workspace
	);
	await context.workspaceState.update(OWNED_KEYS_STATE, []);
}
