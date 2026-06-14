import * as crypto from 'crypto';
import * as path from 'path';
import * as fsExtra from 'fs-extra';
import type { ModuleDependency } from './util';
import type { Dependency } from './prefixer/ModuleManager';

export const LOCK_FILE_NAME = 'ropm-lock.json';
export const LOCK_VERSION = 1;

export interface LockedModule {
    npmAliasName: string;
    npmModuleName: string;
    ropmModuleName: string;
    version: string;
    dominantVersion: string;
    /**
     * Path to the module directory, relative to cwd
     */
    moduleDirRelative: string;
    /**
     * Path to the package root directory, relative to cwd
     */
    packageRootDirRelative: string;
    isRopmModule: boolean;
    isValid: boolean;
    prefixMap: Record<string, string>;
}

export interface RopmLockFile {
    lockVersion: number;
    inputHash: string;
    hostDependencies: ModuleDependency[];
    /**
     * Module paths relative to cwd (excludes the host module)
     */
    modulePaths: string[];
    modules: LockedModule[];
    reducedDependencies: Dependency[];
    noprefixRopmAliases: string[];
}

/**
 * Compute a SHA-256 hash of the inputs that affect dependency resolution.
 * If any of these change, the lock file is stale.
 */
export function computeInputHash(cwd: string): string {
    const hash = crypto.createHash('sha256');

    // 1. package.json dependencies (sorted keys for determinism)
    const packageJsonPath = path.join(cwd, 'package.json');
    if (fsExtra.pathExistsSync(packageJsonPath)) {
        const packageJson = fsExtra.readJsonSync(packageJsonPath);
        const deps = packageJson.dependencies ?? {};
        const sortedDepsKeys = Object.keys(deps).sort();
        hash.update('deps:' + JSON.stringify(deps, sortedDepsKeys));

        // 2. ropm config (sorted keys for determinism)
        const ropmConfig = packageJson.ropm ?? {};
        const sortedRopmKeys = Object.keys(ropmConfig).sort();
        hash.update('ropm:' + JSON.stringify(ropmConfig, sortedRopmKeys));
    }

    // 3. package-lock.json content (cheapest signal for installed versions)
    const packageLockPath = path.join(cwd, 'package-lock.json');
    if (fsExtra.pathExistsSync(packageLockPath)) {
        hash.update('lock:' + fsExtra.readFileSync(packageLockPath, 'utf8'));
    }

    return hash.digest('hex');
}

/**
 * Read and parse the lock file. Returns undefined if it doesn't exist or is malformed.
 */
export function readLockFile(cwd: string): RopmLockFile | undefined {
    const lockPath = path.join(cwd, LOCK_FILE_NAME);
    try {
        if (!fsExtra.pathExistsSync(lockPath)) {
            return undefined;
        }
        const content = fsExtra.readFileSync(lockPath, 'utf8');
        const data = JSON.parse(content) as RopmLockFile;

        // Basic structural validation
        if (
            typeof data.lockVersion !== 'number' ||
            typeof data.inputHash !== 'string' ||
            !Array.isArray(data.modules) ||
            !Array.isArray(data.reducedDependencies)
        ) {
            return undefined;
        }
        return data;
    } catch {
        return undefined;
    }
}

/**
 * Write the lock file to disk.
 */
export function writeLockFile(cwd: string, lockData: RopmLockFile): void {
    const lockPath = path.join(cwd, LOCK_FILE_NAME);
    fsExtra.writeFileSync(lockPath, JSON.stringify(lockData, null, 2));
}

/**
 * Validate a lock file against the current input hash.
 */
export function validateLockFile(lockData: RopmLockFile | undefined, currentHash: string): boolean {
    if (!lockData) {
        return false;
    }
    if (lockData.lockVersion !== LOCK_VERSION) {
        return false;
    }
    if (lockData.inputHash !== currentHash) {
        return false;
    }
    return true;
}
