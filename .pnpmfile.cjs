module.exports = {
  hooks: {
    readPackage(pkg) {
      const usesTypeScriptEslint = pkg.name === 'eslint-config-next'
        || pkg.name === 'typescript-eslint'
        || pkg.name.startsWith('@typescript-eslint/');
      if (usesTypeScriptEslint && pkg.peerDependencies?.typescript) {
        // Keep the lint compiler API separate from Next.js's TypeScript 7.
        // See typescript-eslint-needs-typescript-6.adr.md.
        pkg.dependencies = { ...pkg.dependencies, typescript: '6.0.3' };
        delete pkg.peerDependencies.typescript;
      }
      // Stryker rewrites the sandbox tsconfig with the TypeScript 6 API.
      // See stryker-needs-typescript-6.adr.md.
      if (pkg.name === '@stryker-mutator/core') {
        pkg.dependencies = { ...pkg.dependencies, typescript: '6.0.3' };
      }
      return pkg;
    },
  },
};
