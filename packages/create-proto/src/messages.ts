export const messages = {
  header: 'Prototo',
  nodeTooOld: (found: string) =>
    `Prototo needs Node.js 22.13 or newer (found ${found}). Install the current LTS from nodejs.org, then run this again.`,
  settingUp: (name: string, percent?: number) =>
    percent !== undefined ? `Setting up ${name}... ${percent}%` : `Setting up ${name}...`,
  installed: (seconds: number) => `Installed in ${seconds}s`,
  folderExists: (name: string) =>
    `That folder already exists. Pick another name: npm create proto@latest <name> (currently: "${name}").`,
  installFailedHint: (name: string) =>
    `Couldn't install dependencies. Once your environment is ready: cd ${name} && pnpm install && proto start`,
  cancelled: 'Cancelled. Folder removed.',
  usingDefaultName: (name: string) =>
    `Using name: ${name} (pass a name as the first argument to override).`,
  bootingProto: 'Booting Prototo...',
  nextSteps: (name: string) =>
    `Keep this terminal running. It auto-refreshes your prototype.\n\nOpen a new terminal and start your coding agent:\n  cd ${name} && claude   (or: codex)\n\nIn Claude, press Shift+Tab to switch to Auto mode.`,
  nextStepsWeb: (name: string) =>
    `Keep this terminal running. It keeps your web preview live.\n\nOpen a new terminal and start your coding agent:\n  cd ${name} && claude   (or: codex)\n\nFor the full experience, open this folder in Prototo Desktop.`,
  protoCliNotFound: (name: string) =>
    `Couldn't find proto-cli. Run manually: cd ${name} && npx proto start`,
  howToRestart: (name: string) =>
    `Proto stopped.\nTo restart Proto: cd ${name} && npx proto start\nTo share a link: cd ${name} && npx proto share\nTo prompt your agent: cd ${name} && claude (or codex)`,
  noNetwork: "Couldn't reach the package registry. Check your internet and try again.",
  noPermission: "Don't have permission to write here. Try a different folder.",
  noSpace: 'Out of disk space. Free some up and try again.',
  installFailed: "Couldn't get things installed. Try again, or visit proto.run/help",
};

export type Messages = typeof messages;
