import * as vscode from 'vscode';
import path from 'path';
import { spawn } from 'child_process';
import { existsSync, writeFileSync } from 'fs';

/** Where the translated statement is written for a given statement file. */
export const getTranslatedStatementPath = (
    statementPath: string,
    extension: string,
): string => {
    const base = statementPath.replace(/\.html$/, '');
    const ext = extension.replace(/^\./, '') || 'md';
    return `${base}.translated.${ext}`;
};

const quote = (value: string): string => `"${value.replace(/"/g, '\\"')}"`;

/**
 * Fill the placeholders of the user's translate command. Paths are inserted
 * already quoted, so the command must not quote them again.
 */
export const buildTranslateCommand = (
    template: string,
    vars: { statement: string; output: string; src: string; url: string },
): string =>
    template
        .split('${statement}')
        .join(quote(vars.statement))
        .split('${output}')
        .join(quote(vars.output))
        .split('${src}')
        .join(quote(vars.src))
        .split('${url}')
        .join(quote(vars.url));

/**
 * Run the user's translate command in the background. If the command does not
 * create the output file itself, its stdout is written there.
 */
export const runStatementTranslation = (
    command: string,
    cwd: string,
    outputPath: string,
) => {
    globalThis.logger.log('Running statement translate command', command);
    vscode.window.withProgress(
        {
            location: vscode.ProgressLocation.Notification,
            title: 'CPH: translating problem statement',
            cancellable: true,
        },
        (_progress, token) =>
            new Promise<void>((resolve) => {
                const child = spawn(command, { cwd, shell: true });
                let stdout = '';
                let stderr = '';
                child.stdout.on('data', (chunk) => (stdout += chunk));
                child.stderr.on('data', (chunk) => (stderr += chunk));
                token.onCancellationRequested(() => child.kill());
                child.on('error', (err) => {
                    vscode.window.showErrorMessage(
                        `CPH: translate command failed: ${err.message}`,
                    );
                    resolve();
                });
                child.on('close', (code) => {
                    if (code !== 0) {
                        if (!token.isCancellationRequested) {
                            globalThis.logger.error(
                                'Translate command failed',
                                code,
                                stderr,
                            );
                            vscode.window.showErrorMessage(
                                `CPH: translate command exited with code ${code}. ${stderr.slice(
                                    0,
                                    300,
                                )}`,
                            );
                        }
                        resolve();
                        return;
                    }
                    if (!existsSync(outputPath) && stdout.trim() !== '') {
                        writeFileSync(outputPath, stdout);
                    }
                    if (existsSync(outputPath)) {
                        vscode.window
                            .showInformationMessage(
                                `CPH: translated statement saved to ${path.basename(
                                    outputPath,
                                )}`,
                                'Open',
                            )
                            .then((choice) => {
                                if (choice === 'Open') {
                                    vscode.window.showTextDocument(
                                        vscode.Uri.file(outputPath),
                                        {
                                            viewColumn:
                                                vscode.ViewColumn.Beside,
                                            preview: true,
                                        },
                                    );
                                }
                            });
                    } else {
                        vscode.window.showWarningMessage(
                            'CPH: translate command finished but produced no output.',
                        );
                    }
                    resolve();
                });
            }),
    );
};
