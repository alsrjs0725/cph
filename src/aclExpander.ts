import { existsSync, readFileSync } from 'fs';
import path from 'path';

/** Matches `#include <atcoder/...>` and `#include "atcoder/..."`. */
const ACL_INCLUDE = /^\s*#\s*include\s*[<"](atcoder\/[a-z_]+(?:\.hpp)?)[>"]/;

/** True if the source includes any AtCoder Library header. */
export const usesAcl = (source: string): boolean =>
    source.split(/\r?\n/).some((line) => ACL_INCLUDE.test(line));

/**
 * Expands `#include <atcoder/...>` lines into the header contents, like
 * ac-library's expander.py, so the code compiles on judges without ACL.
 * `aclPath` is the directory that contains the `atcoder` folder.
 * Each header is inlined once; `#pragma once` lines are dropped.
 */
export const expandAcl = (source: string, aclPath: string): string => {
    const included = new Set<string>();

    const findHeader = (name: string): string => {
        for (const candidate of [`${name}.hpp`, name]) {
            const p = path.join(aclPath, candidate);
            if (existsSync(p)) return p;
        }
        throw new Error(
            `AtCoder Library header not found: ${name} (aclPath: ${aclPath})`,
        );
    };

    const expand = (code: string): string[] => {
        const out: string[] = [];
        for (const line of code.split(/\r?\n/)) {
            const m = line.match(ACL_INCLUDE);
            if (!m) {
                if (!/^\s*#\s*pragma\s+once\b/.test(line)) out.push(line);
                continue;
            }
            const name = m[1].replace(/\.hpp$/, '');
            if (included.has(name)) continue;
            included.add(name);
            out.push(...expand(readFileSync(findHeader(name)).toString()));
        }
        return out;
    };

    return expand(source).join('\n');
};
