import * as path from 'path';
import * as fsExtra from 'fs-extra';
import { expect } from 'chai';
import { tempDir } from './TestHelpers.spec';
import {
    computeInputHash,
    readLockFile,
    writeLockFile,
    validateLockFile,
    LOCK_FILE_NAME,
    LOCK_VERSION
} from './lockfile';
import type { RopmLockFile } from './lockfile';

describe('lockfile', () => {
    const testDir = path.join(tempDir, 'lockfile-test');

    beforeEach(() => {
        fsExtra.ensureDirSync(testDir);
    });

    function makeLockData(overrides?: Partial<RopmLockFile>): RopmLockFile {
        return {
            lockVersion: LOCK_VERSION,
            inputHash: 'abc123',
            hostDependencies: [],
            modulePaths: [],
            modules: [],
            reducedDependencies: [],
            noprefixRopmAliases: [],
            ...overrides
        };
    }

    describe('computeInputHash', () => {
        it('returns the same hash for identical inputs', () => {
            fsExtra.writeJsonSync(path.join(testDir, 'package.json'), {
                name: 'test',
                dependencies: { 'logger': '1.0.0' }
            });
            const hash1 = computeInputHash(testDir);
            const hash2 = computeInputHash(testDir);
            expect(hash1).to.equal(hash2);
        });

        it('returns different hash when dependencies change', () => {
            fsExtra.writeJsonSync(path.join(testDir, 'package.json'), {
                name: 'test',
                dependencies: { 'logger': '1.0.0' }
            });
            const hash1 = computeInputHash(testDir);

            fsExtra.writeJsonSync(path.join(testDir, 'package.json'), {
                name: 'test',
                dependencies: { 'logger': '2.0.0' }
            });
            const hash2 = computeInputHash(testDir);
            expect(hash1).to.not.equal(hash2);
        });

        it('returns different hash when ropm config changes', () => {
            fsExtra.writeJsonSync(path.join(testDir, 'package.json'), {
                name: 'test',
                dependencies: { 'logger': '1.0.0' },
                ropm: { rootDir: 'src' }
            });
            const hash1 = computeInputHash(testDir);

            fsExtra.writeJsonSync(path.join(testDir, 'package.json'), {
                name: 'test',
                dependencies: { 'logger': '1.0.0' },
                ropm: { rootDir: 'lib' }
            });
            const hash2 = computeInputHash(testDir);
            expect(hash1).to.not.equal(hash2);
        });

        it('returns different hash when package-lock.json changes', () => {
            fsExtra.writeJsonSync(path.join(testDir, 'package.json'), {
                name: 'test',
                dependencies: { 'logger': '1.0.0' }
            });
            fsExtra.writeFileSync(path.join(testDir, 'package-lock.json'), '{"lockfileVersion":2,"a":"1"}');
            const hash1 = computeInputHash(testDir);

            fsExtra.writeFileSync(path.join(testDir, 'package-lock.json'), '{"lockfileVersion":2,"a":"2"}');
            const hash2 = computeInputHash(testDir);
            expect(hash1).to.not.equal(hash2);
        });

        it('handles missing package-lock.json', () => {
            fsExtra.writeJsonSync(path.join(testDir, 'package.json'), {
                name: 'test',
                dependencies: {}
            });
            const hash = computeInputHash(testDir);
            expect(hash).to.be.a('string').and.to.have.length.greaterThan(0);
        });

        it('handles missing dependencies and ropm fields', () => {
            fsExtra.writeJsonSync(path.join(testDir, 'package.json'), {
                name: 'test'
            });
            const hash = computeInputHash(testDir);
            expect(hash).to.be.a('string').and.to.have.length.greaterThan(0);
        });
    });

    describe('readLockFile', () => {
        it('returns parsed lock data when file exists', () => {
            const lockData = makeLockData();
            fsExtra.writeFileSync(
                path.join(testDir, LOCK_FILE_NAME),
                JSON.stringify(lockData)
            );
            const result = readLockFile(testDir);
            expect(result).to.deep.equal(lockData);
        });

        it('returns undefined when file does not exist', () => {
            const result = readLockFile(testDir);
            expect(result).to.be.undefined;
        });

        it('returns undefined for malformed JSON', () => {
            fsExtra.writeFileSync(
                path.join(testDir, LOCK_FILE_NAME),
                'not valid json{'
            );
            const result = readLockFile(testDir);
            expect(result).to.be.undefined;
        });

        it('returns undefined when required fields are missing', () => {
            fsExtra.writeFileSync(
                path.join(testDir, LOCK_FILE_NAME),
                JSON.stringify({ lockVersion: 1 })
            );
            const result = readLockFile(testDir);
            expect(result).to.be.undefined;
        });
    });

    describe('writeLockFile', () => {
        it('writes valid JSON to ropm-lock.json', () => {
            const lockData = makeLockData({ inputHash: 'test-hash-123' });
            writeLockFile(testDir, lockData);

            const content = fsExtra.readFileSync(
                path.join(testDir, LOCK_FILE_NAME), 'utf8'
            );
            const parsed = JSON.parse(content);
            expect(parsed.inputHash).to.equal('test-hash-123');
            expect(parsed.lockVersion).to.equal(LOCK_VERSION);
        });

        it('overwrites existing lock file', () => {
            writeLockFile(testDir, makeLockData({ inputHash: 'first' }));
            writeLockFile(testDir, makeLockData({ inputHash: 'second' }));

            const result = readLockFile(testDir);
            expect(result?.inputHash).to.equal('second');
        });
    });

    describe('validateLockFile', () => {
        it('returns true when version and hash match', () => {
            const lockData = makeLockData({ inputHash: 'match-me' });
            expect(validateLockFile(lockData, 'match-me')).to.be.true;
        });

        it('returns false when version mismatches', () => {
            const lockData = makeLockData({ lockVersion: 999, inputHash: 'match-me' });
            expect(validateLockFile(lockData, 'match-me')).to.be.false;
        });

        it('returns false when hash mismatches', () => {
            const lockData = makeLockData({ inputHash: 'old-hash' });
            expect(validateLockFile(lockData, 'new-hash')).to.be.false;
        });

        it('returns false for undefined input', () => {
            expect(validateLockFile(undefined, 'any-hash')).to.be.false;
        });
    });
});
