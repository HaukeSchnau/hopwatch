{ pkgs, inputs, ... }:
{
  imports = [
    (inputs.projectSdk + "/modules/devenv/project.nix")
    ./project.nix
  ];

  # Bun installs; real Node runs Expo CLI and Metro, the checks and Alchemy. Native builds need a Mac (iOS) or the Android SDK.
  packages = builtins.attrValues (
    import (inputs.projectSdk + "/lib/toolchain.nix") {
      inherit pkgs;
      root = ./.;
      realNode = true;
    }
  );

  project = {
    enable = true;
    development.environment = {
      HOST = {
        endpoint = "web";
        field = "listen.host";
      };
      PORT = {
        endpoint = "web";
        field = "listen.port";
      };
    };
  };

  tasks."hopwatch:dependencies" = {
    before = [ "devenv:enterShell" ];
    # Bun keeps a pnpm install's node_modules/.pnpm layout and symlinks, so a checkout that pnpm installed starts over.
    exec = ''
      if [ -d node_modules/.pnpm ]; then rm -rf node_modules; fi
      bun install --frozen-lockfile
    '';
    # Bun writes no install marker, so a bin it links stands in: deleting node_modules invalidates setup.
    execIfModified = [
      "package.json"
      "bun.lock"
      "bunfig.toml"
      "patches/*.patch"
      "node_modules/.bin/expo"
    ];
  };

  # The website under site/, from workerd with production's headers; edits show up on reload.
  processes.web = {
    project.endpoints.web.port = 3000;
    after = [ "hopwatch:dependencies" ];
    exec = "exec bun run alchemy dev --no-input";
  };
}
