import { exec } from 'child_process';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'fs';
import os from 'os';
import path from 'path';
import * as vscode from 'vscode';
import { getAclPathPref, getPreSubmitCommandsPref } from './preferences';
import { expandAcl, usesAcl } from './aclExpander';
import localize from './i18n';

const PRE_SUBMIT_TIMEOUT_MS = 30000;

/** Language keys tried, in order, when looking up a pre-submit command. */
const languageKeys = (srcPath: string): string[] => {
    const ext = path.extname(srcPath).toLowerCase().replace('.', '');
    const aliases: Record<string, string[]> = {
        cpp: ['cpp'],
        cc: ['cpp'],
        cxx: ['cpp'],
        py: ['python'],
        rb: ['ruby'],
        rs: ['rust'],
        kt: ['kotlin'],
        cs: ['csharp'],
        hs: ['haskell'],
        cj: ['cangjie'],
    };
    return [...(aliases[ext] ?? []), ext];
};

/** Returns the configured pre-submit command for a source file, if any. */
export const getPreSubmitCommand = (srcPath: string): string | undefined => {
    const commands = getPreSubmitCommandsPref();
    for (const key of languageKeys(srcPath)) {
        const cmd = commands[key];
        if (typeof cmd === 'string' && cmd.trim() !== '') {
            return cmd;
        }
    }
    return undefined;
};

const quote = (s: string): string =>
    process.platform === 'win32'
        ? `"${s.replace(/"/g, '""')}"`
        : `'${s.replace(/'/g, `'\\''`)}'`;

/**
 * Returns the source code to submit. When a pre-submit command is configured
 * for the file's language, it is run in the file's directory and its stdout
 * (or the file written to ${output}, if that placeholder is used) is returned.
 * Otherwise the file content is returned unchanged.
 * Throws (after showing an error) if the command fails.
 */
export const getSubmissionCode = async (srcPath: string): Promise<string> => {
    const template = getPreSubmitCommand(srcPath);
    if (!template) {
        const source = readFileSync(srcPath).toString();
        const aclPath = getAclPathPref();
        const isCpp = languageKeys(srcPath)[0] === 'cpp';
        if (!isCpp || !aclPath || !usesAcl(source)) {
            return source;
        }
        try {
            return expandAcl(source, aclPath);
        } catch (e) {
            vscode.window.showErrorMessage(
                localize(
                    'cph.submit.preSubmitFailed',
                    'Pre-submit command failed: {0}',
                    String((e as Error).message ?? e),
                ),
            );
            throw e;
        }
    }

    const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'cph-submit-'));
    const outputPath = path.join(tmpDir, path.basename(srcPath));
    const usesOutputFile = template.includes('${output}');
    const command = template
        .replace(/\$\{file\}/g, quote(srcPath))
        .replace(/\$\{fileDirname\}/g, quote(path.dirname(srcPath)))
        .replace(/\$\{fileBasename\}/g, quote(path.basename(srcPath)))
        .replace(
            /\$\{fileBasenameNoExtension\}/g,
            quote(path.parse(srcPath).name),
        )
        .replace(/\$\{output\}/g, quote(outputPath));

    globalThis.logger.log('Running pre-submit command', command);

    try {
        const stdout = await new Promise<string>((resolve, reject) => {
            exec(
                command,
                {
                    cwd: path.dirname(srcPath),
                    timeout: PRE_SUBMIT_TIMEOUT_MS,
                    maxBuffer: 64 * 1024 * 1024,
                },
                (err, out, stderr) => {
                    if (err) {
                        reject(new Error(`${err.message}\n${stderr}`.trim()));
                    } else {
                        resolve(out);
                    }
                },
            );
        });

        if (usesOutputFile) {
            if (!existsSync(outputPath)) {
                throw new Error(`Output file was not created: ${outputPath}`);
            }
            return readFileSync(outputPath).toString();
        }
        if (stdout.trim() === '') {
            throw new Error('Command printed nothing to stdout.');
        }
        return stdout;
    } catch (e) {
        vscode.window.showErrorMessage(
            localize(
                'cph.submit.preSubmitFailed',
                'Pre-submit command failed: {0}',
                String((e as Error).message ?? e),
            ),
        );
        throw e;
    } finally {
        rmSync(tmpDir, { recursive: true, force: true });
    }
};
