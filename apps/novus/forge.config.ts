import type { ForgeConfig } from '@electron-forge/shared-types';
import { MakerSquirrel } from '@electron-forge/maker-squirrel';
import { MakerZIP } from '@electron-forge/maker-zip';
import { MakerDMG } from '@electron-forge/maker-dmg';
import { MakerDeb } from '@electron-forge/maker-deb';
import { MakerRpm } from '@electron-forge/maker-rpm';
import { MakerAppImage } from '@reforged/maker-appimage';
import { VitePlugin } from '@electron-forge/plugin-vite';
import { FusesPlugin } from '@electron-forge/plugin-fuses';
import { FuseV1Options, FuseVersion } from '@electron/fuses';
import os from 'node:os';
import path from 'node:path';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';

// The Codex CLI is a native binary that cannot be executed from inside
// app.asar, so it is copied into the app's Resources directory instead.
// At runtime the main process points codex-protocol at the copied target
// directory via LIGHTCODE_CODEX_PATH (see src/server-env.ts).
const CODEX_VENDOR_DIRS: Record<string, string> = {
  'darwin-arm64': 'aarch64-apple-darwin',
  'darwin-x64': 'x86_64-apple-darwin',
  'linux-x64': 'x86_64-unknown-linux-musl',
  'linux-arm64': 'aarch64-unknown-linux-musl',
  'win32-x64': 'x86_64-pc-windows-msvc',
  'win32-arm64': 'aarch64-pc-windows-msvc',
};

function resolveCodexVendorDir(): string | undefined {
  const vendorSubdir = CODEX_VENDOR_DIRS[`${process.platform}-${process.arch}`];
  if (!vendorSubdir) return undefined;

  const candidates = [
    path.resolve(__dirname, `node_modules/@openai/codex-${process.platform}-${process.arch}/vendor/${vendorSubdir}`),
    path.resolve(__dirname, `../../node_modules/@openai/codex-${process.platform}-${process.arch}/vendor/${vendorSubdir}`),
  ];

  return candidates.find((candidate) => existsSync(candidate));
}

const codexVendorDir = resolveCodexVendorDir();
if (!codexVendorDir) {
  throw new Error(
    `Codex CLI binary not found for ${process.platform}-${process.arch}. Run 'npm install' first.`,
  );
}

const icon = path.resolve(__dirname, 'assets/novus');
const linuxOptions = { options: { name: 'novus', bin: 'novus', icon: icon + '.png' } };

// Vite leaves native/FFI modules external in main.cjs, and plugin-vite strips
// node_modules from app.asar. Stage these packages so Forge copies them into
// Contents/Resources/node_modules (next to app.asar, where Node's require()
// finds them and dlopen can load the unpacked .node/.dylib binaries).
const stagedNodeModulesDir = path.join(os.tmpdir(), 'novus-external-resources', 'node_modules');

function findNodeModuleDir(pkgName: string): string | undefined {
  const candidates = [
    path.resolve(__dirname, 'node_modules', pkgName),
    path.resolve(__dirname, '../../node_modules', pkgName),
  ];
  return candidates.find((candidate) => existsSync(candidate));
}

function findScopedPackages(scope: string, prefix: string): string[] {
  const scopeDirs = [
    path.resolve(__dirname, 'node_modules', scope),
    path.resolve(__dirname, '../../node_modules', scope),
  ];
  const found = new Set<string>();
  for (const dir of scopeDirs) {
    if (!existsSync(dir)) continue;
    for (const entry of readdirSync(dir)) {
      if (entry.startsWith(prefix)) {
        found.add(`${scope}/${entry}`);
      }
    }
  }
  return [...found];
}

function stageExternalNodeModules() {
  rmSync(stagedNodeModulesDir, { recursive: true, force: true });
  mkdirSync(stagedNodeModulesDir, { recursive: true });

  const packagesToStage = [
    '@ff-labs/fff-node',
    'ffi-rs',
    ...findScopedPackages('@ff-labs', 'fff-bin-'),
    ...findScopedPackages('@yuuang', 'ffi-rs-'),
  ];

  for (const pkgName of packagesToStage) {
    const src = findNodeModuleDir(pkgName);
    if (!src) {
      throw new Error(
        `External native package '${pkgName}' not found in node_modules. Run 'npm install' first.`,
      );
    }
    const dest = path.join(stagedNodeModulesDir, pkgName);
    mkdirSync(path.dirname(dest), { recursive: true });
    cpSync(src, dest, { recursive: true, dereference: true });
  }
}

const config: ForgeConfig = {
  packagerConfig: {
    asar: true,
    icon,
    extraResource: [codexVendorDir, icon + '.png', stagedNodeModulesDir],
  },
  hooks: {
    prePackage: async () => {
      stageExternalNodeModules();
    },
  },
  rebuildConfig: {},
  makers: [
    new MakerSquirrel({ name: 'novus', setupIcon: icon + '.ico' }),
    new MakerZIP({}, ['darwin']),
    new MakerDMG({ icon: icon + '.icns' }, ['darwin']),
    new MakerAppImage(linuxOptions),
    new MakerRpm(linuxOptions),
    new MakerDeb(linuxOptions),
  ],
  plugins: [
    new VitePlugin({
      // `build` can specify multiple entry builds, which can be Main process, Preload scripts, Worker process, etc.
      // If you are familiar with Vite configuration, it will look really familiar.
      build: [
        {
          // `entry` is just an alias for `build.lib.entry` in the corresponding file of `config`.
          entry: 'src/main.ts',
          config: 'vite.main.config.ts',
          target: 'main',
        },
        {
          entry: 'src/preload.ts',
          config: 'vite.preload.config.ts',
          target: 'preload',
        },
      ],
      renderer: [
        {
          name: 'main_window',
          config: 'vite.renderer.config.mts',
        },
      ],
    }),
    // Fuses are used to enable/disable various Electron functionality
    // at package time, before code signing the application
    new FusesPlugin({
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableCookieEncryption]: true,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
      [FuseV1Options.OnlyLoadAppFromAsar]: true,
    }),
  ],
};

export default config;
