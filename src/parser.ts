import path from 'path';
import fs from 'fs';
import { Problem } from './types';
import { getSaveLocationPref } from './preferences';
import crypto from 'crypto';

/**
 *  Get the location (file path) to save the generated problem file in. If save
 *  location is available in preferences, returns that, otherwise returns the
 *  director of active file. The extension is `.prob`.
 *
 *  @param srcPath location of the source code
 */
export const getProbSaveLocation = (srcPath: string): string => {
    const savePreference = getSaveLocationPref();
    const srcFileName = path.basename(srcPath);
    const srcFolder = path.dirname(srcPath);
    const hash = crypto
        .createHash('md5')
        .update(srcPath)
        .digest('hex')
        .substr(0);
    const baseProbName = `.${srcFileName}_${hash}.prob`;
    const cphFolder = path.join(srcFolder, '.cph');
    if (savePreference && savePreference !== '') {
        return path.join(savePreference, baseProbName);
    }
    return path.join(cphFolder, baseProbName);
};

/**
 * Get the location to save the problem statement (HTML) for a source. It lives
 * next to the `.prob` file, named after the source file.
 */
export const getStatementSaveLocation = (srcPath: string): string => {
    const probFolder = path.dirname(getProbSaveLocation(srcPath));
    return path.join(probFolder, `${path.basename(srcPath)}.statement.html`);
};

/** Get the problem for a source, `null` if does not exist on the filesystem. */
export const getProblem = (srcPath: string): Problem | null => {
    const probPath = getProbSaveLocation(srcPath);
    let problem: string;
    try {
        problem = fs.readFileSync(probPath).toString();
        return JSON.parse(problem);
    } catch (err) {
        return null;
    }
};

/** Save the problem (metadata) */
const ensureCphFolder = (srcPath: string) => {
    const srcFolder = path.dirname(srcPath);
    const cphFolder = path.join(srcFolder, '.cph');

    if (getSaveLocationPref() === '' && !fs.existsSync(cphFolder)) {
        globalThis.logger.log('Making .cph folder');
        fs.mkdirSync(cphFolder);
    }
};

/** Save the problem statement HTML and return the path it was saved to. */
export const saveStatement = (srcPath: string, statement: string): string => {
    ensureCphFolder(srcPath);
    const statementPath = getStatementSaveLocation(srcPath);
    fs.writeFileSync(statementPath, statement);
    return statementPath;
};

export const saveProblem = (srcPath: string, problem: Problem) => {
    ensureCphFolder(srcPath);

    const probPath = getProbSaveLocation(srcPath);
    try {
        fs.writeFileSync(probPath, JSON.stringify(problem));
    } catch (err) {
        throw new Error(err as string);
    }
};
