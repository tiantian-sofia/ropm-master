import * as fsExtra from 'fs-extra';
import * as path from 'path';
import { InstallCommand } from './InstallCommand';
import { LockCommand } from './LockCommand';
import { expect } from 'chai';
import { tempDir } from '../TestHelpers.spec';
import { writeProject } from './InstallCommand.spec';
import { LOCK_FILE_NAME, readLockFile, computeInputHash, writeLockFile, LOCK_VERSION } from '../lockfile';
import type { RopmLockFile } from '../lockfile';

const projectName = 'lock-test-project';
const projectDir = path.join(tempDir, projectName);

describe('LockCommand', () => {
    beforeEach(() => {
        fsExtra.ensureDirSync(tempDir);
        fsExtra.emptyDirSync(tempDir);
        fsExtra.ensureDirSync(projectDir);
    });

    afterEach(() => {
        fsExtra.ensureDirSync(tempDir);
        fsExtra.emptyDirSync(tempDir);
    });

    describe('lock', () => {
        it('generates ropm-lock.json for a project with one dependency', async () => {
            writeProject(projectName, {
                'source/main.brs': ''
            }, {
                dependencies: {
                    'logger': 'file:../logger'
                }
            });

            writeProject('logger', {
                'source/logger.brs': 'sub log()\nend sub'
            });

            // First npm install to get node_modules
            const installCommand = new InstallCommand({
                packages: [],
                cwd: projectDir
            });
            await installCommand.run();

            // Now generate the lock file
            const lockCommand = new LockCommand({
                cwd: projectDir
            });
            await lockCommand.run();

            const lockFilePath = path.join(projectDir, LOCK_FILE_NAME);
            expect(fsExtra.pathExistsSync(lockFilePath)).to.be.true;

            const lockData = readLockFile(projectDir);
            expect(lockData).to.not.be.undefined;
            expect(lockData!.lockVersion).to.equal(LOCK_VERSION);
            expect(lockData!.modules).to.have.length.greaterThan(0);
            expect(lockData!.modules[0].npmModuleName).to.equal('logger');
            expect(lockData!.modules[0].ropmModuleName).to.equal('logger');
        });

        it('lock file contains correct input hash', async () => {
            writeProject(projectName, {
                'source/main.brs': ''
            }, {
                dependencies: {
                    'logger': 'file:../logger'
                }
            });

            writeProject('logger', {
                'source/logger.brs': 'sub log()\nend sub'
            });

            const installCommand = new InstallCommand({
                packages: [],
                cwd: projectDir
            });
            await installCommand.run();

            const lockCommand = new LockCommand({ cwd: projectDir });
            await lockCommand.run();

            const lockData = readLockFile(projectDir);
            const currentHash = computeInputHash(projectDir);
            expect(lockData!.inputHash).to.equal(currentHash);
        });

        it('handles projects with no ropm dependencies', async () => {
            writeProject(projectName, {
                'source/main.brs': ''
            });

            const installCommand = new InstallCommand({
                packages: [],
                cwd: projectDir
            });
            await installCommand.run();

            const lockCommand = new LockCommand({ cwd: projectDir });
            await lockCommand.run();

            const lockData = readLockFile(projectDir);
            expect(lockData).to.not.be.undefined;
            expect(lockData!.modules).to.have.lengthOf(0);
        });
    });

    describe('install with lock file', () => {
        it('produces identical output with and without lock file', async () => {
            writeProject(projectName, {
                'source/main.brs': ''
            }, {
                dependencies: {
                    'logger': 'file:../logger'
                }
            });

            writeProject('logger', {
                'source/logger.brs': 'sub log()\nend sub'
            });

            // First: full install (no lock file)
            const installCommand1 = new InstallCommand({
                packages: [],
                cwd: projectDir
            });
            await installCommand1.run();

            // Capture output
            const outputFile = path.join(projectDir, 'source', 'roku_modules', 'logger', 'logger.brs');
            const outputWithoutLock = fsExtra.readFileSync(outputFile, 'utf8');

            // Generate lock file
            const lockCommand = new LockCommand({ cwd: projectDir });
            await lockCommand.run();

            // Second: install with lock file present
            const installCommand2 = new InstallCommand({
                packages: [],
                cwd: projectDir
            });
            await installCommand2.run();

            const outputWithLock = fsExtra.readFileSync(outputFile, 'utf8');
            expect(outputWithLock).to.equal(outputWithoutLock);
        });

        it('falls through to full resolution when lock file is missing', async () => {
            writeProject(projectName, {
                'source/main.brs': ''
            }, {
                dependencies: {
                    'logger': 'file:../logger'
                }
            });

            writeProject('logger', {
                'source/logger.brs': 'sub log()\nend sub'
            });

            // Install without any lock file should work normally
            const installCommand = new InstallCommand({
                packages: [],
                cwd: projectDir
            });
            await installCommand.run();

            expect(fsExtra.pathExistsSync(
                path.join(projectDir, 'source', 'roku_modules', 'logger', 'logger.brs')
            )).to.be.true;
        });

        it('falls through to full resolution when hash mismatches', async () => {
            writeProject(projectName, {
                'source/main.brs': ''
            }, {
                dependencies: {
                    'logger': 'file:../logger'
                }
            });

            writeProject('logger', {
                'source/logger.brs': 'sub log()\nend sub'
            });

            // Install first to set up node_modules
            const installCommand1 = new InstallCommand({
                packages: [],
                cwd: projectDir
            });
            await installCommand1.run();

            // Write a lock file with a stale hash
            const staleLockData: RopmLockFile = {
                lockVersion: LOCK_VERSION,
                inputHash: 'stale-hash-that-does-not-match',
                hostDependencies: [],
                modulePaths: [],
                modules: [],
                reducedDependencies: [],
                noprefixRopmAliases: []
            };
            writeLockFile(projectDir, staleLockData);

            // Install should fall through to full resolution and still work
            const installCommand2 = new InstallCommand({
                packages: [],
                cwd: projectDir
            });
            await installCommand2.run();

            expect(fsExtra.pathExistsSync(
                path.join(projectDir, 'source', 'roku_modules', 'logger', 'logger.brs')
            )).to.be.true;
        });
    });
});
