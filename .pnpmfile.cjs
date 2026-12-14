module.exports = {
  hooks: {
    readPackage(pkg) {
      if (pkg.name === "better-auth" && pkg.dependencies) {
        delete pkg.dependencies["@better-auth/prisma-adapter"];
      }
      return pkg;
    },
  },
};
