import type { CommandArgs } from '../util';
import { util } from '../util';
import * as path from 'path';
import { InstallCommand } from './InstallCommand';
import { computeInputHash, writeLockFile, LOCK_FILE_NAME } from '../lockfile';
import type { RopmLockFile, LockedModule } from '../lockfile';

export class LockCommand {
    constructor(
        public args: LockCommandArgs
    ) {

    }

    public logger = util.createLogger();

    private get cwd() {
        if (this.args?.cwd) {
            return path.resolve(process.cwd(), this.args?.cwd);
        } else {
            return process.cwd();
        }
    }

    public async run(): Promise<void> {
        const packageJson = await util.getPackageJson(this.cwd);

        //set the logLevel
        this.logger.logLevel = this.args.logLevel ?? packageJson?.ropm?.logLevel ?? 'log';

        this.logger.log('Generating lock file...');

        // Use InstallCommand to run the resolution pipeline
        const installCommand = new InstallCommand({
            cwd: this.args.cwd,
            rootDir: this.args.rootDir,
            logLevel: this.args.logLevel,
            packages: []
        });

        // Load host package.json through InstallCommand
        await installCommand['loadHostPackageJson']();
        installCommand['updateLogLevel']();

        // Run dependency resolution (without npm install, without cleaning, without copy/transform)
        const modulePaths = installCommand.getProdDependencies();

        // Remove the host module (always first entry)
        const hostModulePath = modulePaths.splice(0, 1)[0];
        const hostDependencies = await util.getModuleDependencies(hostModulePath, this.logger);

        const moduleManager = installCommand.moduleManager;
        moduleManager.hostDependencies = hostDependencies;
        moduleManager.hostRootDir = installCommand['hostRootDir'];
        moduleManager.noprefixNpmAliases = packageJson?.ropm?.noprefix ?? [];

        for (const modulePath of modulePaths) {
            moduleManager.addModule(modulePath);
        }

        // Init and reduce (but don't copy or transform)
        await Promise.all(
            moduleManager.modules.map(x => x.init())
        );
        await moduleManager.reduceModulesAndCreatePrefixMaps();

        // Compute input hash
        const inputHash = computeInputHash(this.cwd);

        // Build the lock file data
        const lockedModules: LockedModule[] = moduleManager.modules.map(mod => ({
            npmAliasName: mod.npmAliasName,
            npmModuleName: mod.npmModuleName,
            ropmModuleName: mod.ropmModuleName,
            version: mod.version,
            dominantVersion: mod.dominantVersion,
            moduleDirRelative: path.relative(this.cwd, mod.moduleDir),
            packageRootDirRelative: path.relative(this.cwd, mod.packageRootDir),
            isRopmModule: mod.isRopmModule,
            isValid: mod.isValid,
            prefixMap: { ...mod.prefixMap }
        }));

        const lockData: RopmLockFile = {
            lockVersion: 1,
            inputHash: inputHash,
            hostDependencies: hostDependencies,
            modulePaths: modulePaths.map(p => path.relative(this.cwd, p)),
            modules: lockedModules,
            reducedDependencies: moduleManager.getReducedDependencies(),
            noprefixRopmAliases: moduleManager.noprefixRopmAliases
        };

        writeLockFile(this.cwd, lockData);

        this.logger.log(`Wrote ${LOCK_FILE_NAME} (${lockedModules.length} modules locked)`);
    }
}

export interface LockCommandArgs extends CommandArgs {
    /**
     * Override the rootDir from package.json
     */
    rootDir?: string;
}
