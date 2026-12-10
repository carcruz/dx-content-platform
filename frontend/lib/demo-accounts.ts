/**
 * Sign-in hint for the public demo (decision D33). DEMO_ACCOUNTS lists accounts that are
 * public on purpose, as `username:password` pairs separated by commas. Unset (the default,
 * and every local stack) means no hint. Only known role accounts are shown, each with what
 * it can do, so the hint can't be used to print arbitrary text on the page.
 */
export interface DemoAccount {
  username: 'reader' | 'editor';
  password: string;
  canDo: string;
}

const CAN_DO: Record<DemoAccount['username'], string> = {
  reader: 'Reads public and signed-in only content',
  editor: 'Also creates, edits and publishes content',
};

export function parseDemoAccounts(raw: string | undefined): DemoAccount[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((pair) => pair.trim().split(':'))
    .filter(
      (parts): parts is [DemoAccount['username'], string] =>
        parts.length === 2 && parts[0]! in CAN_DO && parts[1]!.length > 0,
    )
    .map(([username, password]) => ({ username, password, canDo: CAN_DO[username] }));
}

export const demoAccounts = (): DemoAccount[] => parseDemoAccounts(process.env.DEMO_ACCOUNTS);

/**
 * True on the public demo only: it is the one place that sets DEMO_ACCOUNTS. The visitor
 * welcome strip then also says what the site is and links to its documentation and code.
 */
export const isPublicDemo = (): boolean => demoAccounts().length > 0;

export const DEMO_LINKS = {
  docs: 'https://carcruz.github.io/dx-content-platform/',
  repo: 'https://github.com/carcruz/dx-content-platform',
} as const;
