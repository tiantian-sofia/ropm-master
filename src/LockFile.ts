import * as crypto from 'crypto';
import * as path from 'path';
import * as fsExtra from 'fs-extra';
import type { ModuleDependency, RopmPackageJson } from './util';

/**
 * The current version of the lock file format.
 * Increment this whenever the lock file schema changes.
 */
const LOCK_FILE_VERSION = 1;

/**
 * Represents a single module's cached state in the lock file
 */
export interface LockModuleEntry {
    /** The absolute path to the module directory in node_modules */
    moduleDir: string;
    /** The npm alias name (folder name in node_modules) */
    npmAliasName: string;
    /** The real package name from the module's package.json */
    npmModuleName: string;
    /** The ropm-sanitized module name */
    ropmModuleName: string;
    /** The package version */
    version: string;
    /** The dominant version (major for normal, full string for prerelease) */
    dominantVersion: string;
    /** The root directory containing the module's source files */
    packageRootDir: string;
    /** The prefix map: old ropm name -> new ropm name */
    prefixMap: Record<string, string>;
}

/**
 * The full lock file data structure
 */
export interface LockFileData {
    /** Lock file format version */
    version: number;
    /** SHA-256 fingerprint of the inputs that determine the dependency tree */
    fingerprint: string;
    /** The host application's direct ropm module dependencies */
    hostDependencies: ModuleDependency[];
    /** npm aliases of modules that should not be prefixed */
    noprefixNpmAliases: string[];
    /** Cached module metadata (one entry per resolved module) */
    modules: LockModuleEntry[];
}

export class LockFile {

    /**
     * Compute a SHA-256 fingerprint from the inputs that determine the dependency tree.
     * If any of these change, the lock file is stale.
     */
    public async computeFingerprint(cwd: string, hostPackageJson: RopmPackageJson): Promise<string> {
        const hash = crypto.createHash('sha256');

        // 1. Hash the dependencies from package.json (sort keys for determinism)
        const deps = hostPackageJson.dependencies ?? {};
        const sortedDeps = Object.keys(deps).sort().reduce((acc, key) => {
            acc[key] = deps[key];
            return acc;
        }, {} as Record<string, string>);
        hash.update(JSON.stringify(sortedDeps));

        // 2. Hash ropm config fields that affect resolution
        const ropmConfig = {
            rootDir: hostPackageJson.ropm?.rootDir,
            noprefix: hostPackageJson.ropm?.noprefix
        };
        hash.update(JSON.stringify(ropmConfig));

        // 3. Hash the full package-lock.json content (if it exists)
        const lockFilePath = path.join(cwd, 'package-lock.json');
        if (await fsExtra.pathExists(lockFilePath)) {
            const lockContent = await fsExtra.readFile(lockFilePath, 'utf-8');
            hash.update(lockContent);
        }

        return hash.digest('hex');
    }

    /**
     * Read and parse a lock file from disk. Returns undefined if the file
     * doesn't exist or can't be parsed.
     */
    public async read(lockFilePath: string): Promise<LockFileData | undefined> {
        try {
            if (!(await fsExtra.pathExists(lockFilePath))) {
                return undefined;
            }
            const content = await fsExtra.readFile(lockFilePath, 'utf-8');
            const data = JSON.parse(content) as LockFileData;
            return data;
        } catch {
            return undefined;
        }
    }

    /**
     * Check whether a lock file is valid and up-to-date
     */
    public isValid(lockData: LockFileData | undefined, currentFingerprint: string): boolean {
        if (!lockData) {
            return false;
        }
        // Check format version
        if (lockData.version !== LOCK_FILE_VERSION) {
            return false;
        }
        // Check fingerprint
        if (lockData.fingerprint !== currentFingerprint) {
            return false;
        }
        // Basic sanity checks
        if (!Array.isArray(lockData.modules) || !Array.isArray(lockData.hostDependencies)) {
            return false;
        }
        return true;
    }

    /**
     * Write a lock file to disk
     */
    public async write(lockFilePath: string, data: LockFileData): Promise<void> {
        const content = JSON.stringify(data, null, 2) + '\n';
        await fsExtra.writeFile(lockFilePath, content, 'utf-8');
    }

    /**
     * Get the standard lock file path for a given cwd
     */
    public getLockFilePath(cwd: string): string {
        return path.join(cwd, 'ropm-lock.json');
    }
}

export const lockFile = new LockFile();
