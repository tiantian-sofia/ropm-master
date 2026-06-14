import type { CommandArgs } from '../util';
import { util } from '../util';
import { InstallCommand } from './InstallCommand';
import { lockFile } from '../LockFile';
import type { LockFileData, LockModuleEntry } from '../LockFile';

export class LockCommand {
    constructor(
        public args: LockCommandArgs
    ) {
    }

    public logger = util.createLogger();

    public async run(): Promise<void> {
        // Create an InstallCommand to reuse its resolution logic
        const installCommand = new InstallCommand({
            cwd: this.args.cwd,
            rootDir: this.args.rootDir,
            logLevel: this.args.logLevel
        });
        this.logger = installCommand.logger;

        // Run only the resolution phase (npm install + dependency analysis)
        await installCommand.resolveOnly(true);

        const cwd = installCommand.getCwd();
        const hostPackageJson = installCommand.getHostPackageJson();

        if (!hostPackageJson) {
            throw new Error('Could not load host package.json');
        }

        // Compute the fingerprint
        const fingerprint = await lockFile.computeFingerprint(cwd, hostPackageJson);

        // Serialize the resolved modules into lock file data
        const modules: LockModuleEntry[] = installCommand.moduleManager.modules
            .filter(m => m.isValid)
            .map(m => ({
                moduleDir: m.moduleDir,
                npmAliasName: m.npmAliasName,
                npmModuleName: m.npmModuleName,
                ropmModuleName: m.ropmModuleName,
                version: m.version,
                dominantVersion: m.dominantVersion,
                packageRootDir: m.packageRootDir,
                prefixMap: { ...m.prefixMap }
            }));

        const data: LockFileData = {
            version: 1,
            fingerprint: fingerprint,
            hostDependencies: installCommand.moduleManager.hostDependencies,
            noprefixNpmAliases: installCommand.moduleManager.noprefixNpmAliases,
            modules: modules
        };

        // Write the lock file
        const lockFilePath = lockFile.getLockFilePath(cwd);
        await lockFile.write(lockFilePath, data);

        this.logger.log(`Generated ${lockFilePath} with ${modules.length} module(s)`);
    }
}

export interface LockCommandArgs extends CommandArgs {
    /**
     * Dependencies installation location.
     */
    rootDir?: string;
}
