// Public surface of the shell folder. main.tsx imports from here.
export { Shell, type ShellProps } from './Shell';
export { formatDeepLink, parseDeepLink, type DeepLink } from './deeplink';
// For apps that need a window or theme command the OsApi does not carry (the terminal).
export { COMMAND_EVENT, sendShellCommand, type CommandEventDetail } from './commands';
