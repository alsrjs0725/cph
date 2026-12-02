import { mkdtempSync, mkdirSync, writeFileSync } from 'fs';
import os from 'os';
import path from 'path';
import { expandAcl, usesAcl } from '../aclExpander';

const makeAcl = (): string => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'acl-'));
    mkdirSync(path.join(dir, 'atcoder', 'internal'), { recursive: true });
    writeFileSync(
        path.join(dir, 'atcoder', 'internal_x.hpp'),
        '#pragma once\nint x;',
    );
    writeFileSync(
        path.join(dir, 'atcoder', 'a.hpp'),
        '#include "atcoder/internal_x"\nint a;',
    );
    writeFileSync(path.join(dir, 'atcoder', 'b'), '#include "atcoder/b.hpp"');
    writeFileSync(
        path.join(dir, 'atcoder', 'all'),
        '#include <atcoder/a>\n#include <atcoder/b>',
    );
    writeFileSync(
        path.join(dir, 'atcoder', 'b.hpp'),
        '#include <atcoder/a>\nint b;',
    );
    return dir;
};

describe('aclExpander', () => {
    test('detects ACL includes', () => {
        expect(usesAcl('#include <bits/stdc++.h>\n')).toBe(false);
        expect(usesAcl('#include <atcoder/all>\n')).toBe(true);
    });

    test('expands each header once', () => {
        const acl = makeAcl();
        const src = '#include <atcoder/a>\n#include <atcoder/b>\nint main(){}';
        expect(expandAcl(src, acl)).toBe(
            'int x;\nint a;\nint b;\nint main(){}',
        );
    });

    test('expands extensionless umbrella headers', () => {
        expect(expandAcl('#include <atcoder/all>', makeAcl())).toBe(
            'int x;\nint a;\nint b;',
        );
    });

    test('throws on missing header', () => {
        expect(() => expandAcl('#include <atcoder/zzz>', makeAcl())).toThrow();
    });
});
